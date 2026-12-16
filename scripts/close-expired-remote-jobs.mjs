// Closes jobs from scripts/import-remote-companies.mjs once the employer takes them down.
//  - ATS boards (Greenhouse, Ashby, Lever, SmartRecruiters, Workable): each public API
//    lists only open postings, so a posting missing from a board that answered is closed.
//  - Y Combinator: the company's Work at a Startup page lists its open roles.
//  - Remote job boards (Himalayas, Remotive, …): their feeds only show the latest
//    jobs, so a job is closed when its link answers 404/410 or it is older than
//    AGGREGATOR_MAX_AGE_DAYS.
// Safety: a board that fails, or answers with no jobs while we hold several of its
// postings, is skipped; timeouts and other answers never close anything.
//   NODE_USE_ENV_PROXY=1 node --env-file=.env.local scripts/close-expired-remote-jobs.mjs [--write] [--batch-prefix=remote-companies-]
import { createClient } from "@supabase/supabase-js";

const args = new Map(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, "").split("=");
  return [key, rest.join("=") || true];
}));
const write = args.has("write");
const batchPrefix = String(args.get("batch-prefix") || "remote-companies-");
const AGGREGATOR_MAX_AGE_DAYS = 45;
const MIN_AGE_HOURS = Number(args.get("min-age-hours") ?? 24); // never judge a job imported in the last day
const EMPTY_BOARD_GUARD = 5;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const USER_AGENT = "Mozilla/5.0 (compatible; LandeoJobsBot/1.0; +https://getlandeo.com)";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (message) => console.error(`[${new Date().toISOString().slice(11, 19)}] ${message}`);

async function get(target, { json = true } = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(target, {
        headers: { "User-Agent": USER_AGENT, Accept: json ? "application/json" : "text/html" },
        signal: AbortSignal.timeout(25000),
      });
      if (response.status === 404 || response.status === 410) return { gone: true };
      if (response.status === 429 || response.status >= 500) { await sleep(2000 * (attempt + 1)); continue; }
      if (!response.ok) return null;
      return { body: json ? await response.json() : await response.text() };
    } catch {
      await sleep(1000 * (attempt + 1));
    }
  }
  return null;
}

async function linkStatus(target) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(target, { redirect: "follow", headers: { "User-Agent": USER_AGENT, Accept: "text/html" }, signal: AbortSignal.timeout(15000) });
      await response.body?.cancel();
      return response.status;
    } catch { /* retry once */ }
  }
  return 0;
}

async function pool(items, size, worker) {
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (index < items.length) { const item = items[index++]; await worker(item); }
  }));
}

// Open posting IDs of one board, or null when the board could not be read.
const openIds = {
  async greenhouse(token) {
    const result = await get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs`);
    return result?.body ? new Set((result.body.jobs || []).map((job) => String(job.id))) : null;
  },
  async ashby(token) {
    const result = await get(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}`);
    return result?.body ? new Set((result.body.jobs || []).filter((job) => job.isListed !== false).map((job) => String(job.id))) : null;
  },
  async lever(token) {
    for (const host of ["api.lever.co", "api.eu.lever.co"]) {
      const result = await get(`https://${host}/v0/postings/${encodeURIComponent(token)}?mode=json`);
      if (Array.isArray(result?.body)) return new Set(result.body.map((job) => String(job.id)));
    }
    return null;
  },
  async smartrecruiters(token) {
    const ids = new Set();
    for (let offset = 0; offset < 10000; offset += 100) {
      const result = await get(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings?limit=100&offset=${offset}`);
      if (!result?.body) return null;
      for (const job of result.body.content || []) ids.add(String(job.id));
      if (!result.body.content?.length || offset + 100 >= result.body.totalFound) break;
    }
    return ids;
  },
  async workable(token) {
    const result = await get(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(token)}`);
    return result?.body ? new Set((result.body.jobs || []).map((job) => String(job.shortcode))) : null;
  },
  async yc(slug) {
    const result = await get(`https://www.ycombinator.com/companies/${encodeURIComponent(slug)}/jobs`, { json: false });
    if (result?.gone) return new Set();
    const match = result?.body?.match(/data-page="([^"]+)"/);
    if (!match) return null;
    try {
      const page = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
      return new Set((page.props?.jobPostings || []).map((job) => String(job.id)));
    } catch { return null; }
  },
};

// Which board a row belongs to, and its posting ID there.
function locate(row) {
  const id = row.external_id || "";
  if (row.source === "Greenhouse") { const [token, posting] = id.split(":"); return posting ? { provider: "greenhouse", token, posting } : null; }
  const prefixed = id.match(/^(ashby|lever|smartrecruiters|workable):([^:]+):(.+)$/);
  if (prefixed) return { provider: prefixed[1], token: prefixed[2], posting: prefixed[3] };
  if (row.source === "Y Combinator") {
    const slug = String(row.source_url || "").match(/ycombinator\.com\/companies\/([^/]+)/)?.[1];
    return slug ? { provider: "yc", token: slug, posting: id } : null;
  }
  return null;
}

log(`loading active jobs from import batches "${batchPrefix}*"`);
// Page by id (offset paging slows down as the table grows and hits statement timeouts).
const rows = [];
for (let last = null; ;) {
  let data, error;
  for (let attempt = 0; attempt < 4; attempt++) {
    let query = db.from("jobs")
      .select("id,source,external_id,company,published_at,created_at,source_url:metadata->>source_url,batch:metadata->>import_batch")
      .eq("status", "active").like("metadata->>import_batch", `${batchPrefix}%`)
      .order("id").limit(1000);
    if (last) query = query.gt("id", last);
    ({ data, error } = await query);
    if (!error) break;
    await sleep(3000 * (attempt + 1));
  }
  if (error) throw new Error(`Cannot load jobs: ${error.message}`);
  rows.push(...data);
  if (data.length < 1000) break;
  last = data.at(-1).id;
}
const settled = rows.filter((row) => Date.parse(row.created_at) < Date.now() - MIN_AGE_HOURS * 36e5);
log(`${rows.length} active, ${settled.length} older than ${MIN_AGE_HOURS}h`);

const report = { mode: write ? "write" : "dry-run", active: rows.length, checked: settled.length, boards: 0, boardsSkipped: [], closed: { board: 0, link: 0, age: 0 }, bySource: {}, linkAnswers: {} };
const close = [];
const mark = (row, reason) => { close.push(row.id); report.closed[reason]++; report.bySource[row.source] = (report.bySource[row.source] || 0) + 1; };

// 1. Board-backed rows: one request per board.
const boards = new Map(), loose = [];
for (const row of settled) {
  const place = locate(row);
  if (!place) { loose.push(row); continue; }
  const boardKey = `${place.provider}:${place.token}`;
  if (!boards.has(boardKey)) boards.set(boardKey, { ...place, rows: [] });
  boards.get(boardKey).rows.push({ row, posting: place.posting });
}
log(`${boards.size} boards to check, ${loose.length} jobs checked by link`);
// YC and Workable throttle bursts, so their pages are read slowly, one at a time.
const slow = new Set(["yc", "workable"]);
const checkBoard = async (board) => {
  const open = await openIds[board.provider](board.token);
  if (slow.has(board.provider)) await sleep(1200);
  report.boards++;
  if (!open) { report.boardsSkipped.push(`${board.provider}:${board.token} (unreachable)`); return; }
  if (!open.size && board.rows.length >= EMPTY_BOARD_GUARD) { report.boardsSkipped.push(`${board.provider}:${board.token} (empty, ${board.rows.length} held)`); return; }
  for (const { row, posting } of board.rows) if (!open.has(String(posting))) mark(row, "board");
};
const allBoards = [...boards.values()];
await Promise.all([
  pool(allBoards.filter((board) => !slow.has(board.provider)), 6, checkBoard),
  pool(allBoards.filter((board) => slow.has(board.provider)), 1, checkBoard),
]);

// 2. Remote job boards: too old, or the link is gone.
const maxAge = Date.now() - AGGREGATOR_MAX_AGE_DAYS * 864e5;
const toCheck = [];
for (const row of loose) {
  if (row.published_at && Date.parse(row.published_at) < maxAge) mark(row, "age");
  else if (/^https:\/\//.test(row.source_url || "")) toCheck.push(row);
}
await pool(toCheck, 8, async (row) => {
  const code = await linkStatus(row.source_url);
  report.linkAnswers[code] = (report.linkAnswers[code] || 0) + 1;
  if (code === 404 || code === 410) mark(row, "link");
});

report.toClose = close.length;
report.boardsSkipped = report.boardsSkipped.slice(0, 50);
if (write && close.length) {
  for (let start = 0; start < close.length; start += 200) {
    const { error } = await db.from("jobs").update({ status: "closed" }).in("id", close.slice(start, start + 200)).eq("status", "active");
    if (error) throw new Error(`Close failed: ${error.message}`);
  }
  report.closedNow = close.length;
}
console.log(JSON.stringify(report, null, 2));
