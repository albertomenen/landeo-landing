// Remote jobs from verified employers, in three tiers:
//   famous — well-known AI labs and tech companies, read from their own ATS board
//   yc     — Y Combinator companies that are hiring (YC directory + Work at a Startup)
//   more   — Get on Board, Working Nomads, Landing.jobs, Hacker News "Who is hiring?",
//            Workable job search (run with --tiers=more)
//   discover — employers already in the database (from Adzuna or job boards):
//            find their own ATS board and read their remote openings (--discover=N)
//   other  — every ATS board already in the database, plus employers seen on
//            remote job boards (Remotive, Jobicy, We Work Remotely, Remote OK,
//            Himalayas, Arbeitnow) whose own ATS board can be found and verified.
// LinkedIn is deliberately not scraped (its terms forbid it and it needs a login);
// the same vacancies are read from the employer's own public board instead.
//
// Insert-only: existing jobs are never overwritten or reopened. Dry-run by default.
//   NODE_USE_ENV_PROXY=1 node --env-file=.env.local scripts/import-remote-companies.mjs [--write] [--tiers=famous,yc,other] [--report=path.json]
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const args = new Map(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, "").split("=");
  return [key, rest.join("=") || true];
}));
const write = args.has("write");
const tiers = new Set(String(args.get("tiers") || "famous,yc,other").split(","));
const reportPath = args.get("report");
const today = new Date().toISOString().slice(0, 10);
const batch = `remote-companies-${today}`;
const now = new Date().toISOString();
const ATS_MAX_AGE_DAYS = 90;
const AGGREGATOR_MAX_AGE_DAYS = 30;
const PER_COMPANY_CAP = Number(args.get("per-company") || 150);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const report = {
  batch, mode: write ? "write" : "dry-run", tiers: [...tiers],
  boards: { checked: 0, withJobs: 0, discovered: [], failed: [] },
  sources: {}, candidates: 0, unqualified: 0, existing: 0, duplicates: 0, capped: 0, selected: 0,
  added: 0, targets: 0, active: 0,
  byTier: {}, bySource: {}, byCompany: {}, byMarket: {}, bySector: {}, withAddress: 0, withCompanyHq: 0,
  examples: [],
};

// ---------------------------------------------------------------- helpers

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Reads the whole jobs table page by page, continuing from the last id seen
// (offset paging slows down as the table grows and hits statement timeouts).
async function scanJobs(columns, label, onRows, configure = (query) => query) {
  let last = null;
  for (;;) {
    let data, error;
    for (let attempt = 0; attempt < 4; attempt++) {
      let query = configure(db.from("jobs").select(`id,${columns}`)).order("id").limit(1000);
      if (last) query = query.gt("id", last);
      ({ data, error } = await query);
      if (!error) break;
      await sleep(3000 * (attempt + 1));
    }
    if (error) throw new Error(`Cannot load ${label}: ${error.message}`);
    onRows(data);
    if (data.length < 1000) return;
    last = data.at(-1).id;
  }
}
const USER_AGENT = "Mozilla/5.0 (compatible; LandeoJobsBot/1.0; +https://getlandeo.com)";

async function get(target, { json = true, retries = 2, timeout = 25000, init = {} } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(target, {
        ...init,
        headers: { "User-Agent": USER_AGENT, Accept: json ? "application/json" : "*/*", ...(init.headers || {}) },
        signal: AbortSignal.timeout(timeout),
      });
      if (response.status === 404 || response.status === 410) return null;
      if ((response.status === 429 || response.status >= 500) && attempt < retries) {
        await sleep(1500 * (attempt + 1) ** 2);
        continue;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return json ? await response.json() : await response.text();
    } catch (error) {
      if (attempt >= retries || /HTTP 4/.test(error.message)) throw error;
      await sleep(1000 * (attempt + 1));
    }
  }
}

async function pool(items, size, worker) {
  const results = [];
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      try { results[current] = await worker(items[current], current); } catch (error) { results[current] = { error }; }
    }
  }));
  return results;
}

const decode = (value) => String(value || "")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#x27;/g, "'")
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/&amp;/g, "&");
const clean = (value) => decode(decode(value)).replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ").trim();
const norm = (value) => String(value || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const companyKey = (value) => norm(value).replace(/\b(inc|llc|ltd|limited|gmbh|sl|sa|corp|corporation|co|technologies|technology|labs|hq|ai|io|app)\b/g, "").replace(/\s+/g, "");
const fingerprint = (company, title) => `${companyKey(company)}|${norm(title)}`;
const ageOk = (date, days) => {
  if (!date) return true;
  const time = typeof date === "number" ? (date < 1e12 ? date * 1000 : date) : Date.parse(date);
  return Number.isFinite(time) && time > Date.now() - days * 864e5 && time < Date.now() + 864e5;
};
const toIso = (date) => {
  if (!date) return null;
  const time = typeof date === "number" ? (date < 1e12 ? date * 1000 : date) : Date.parse(date);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};
const domainOf = (value) => { try { return new URL(value).hostname.replace(/^www\./, ""); } catch { return null; } };
// Low-skill or gig work that is not a qualified job: annotation/AI-training tasks,
// surveys, data entry, call centres, delivery and similar.
const UNQUALIFIED = /data annotat|annotator|\blabell?er\b|ai (trainer|training|tutor)|\b(response|search|ads|search quality) (evaluator|rater)\b|\brater\b|internet assessor|search engine evaluator|(ads|search|map) quality (rater|analyst|evaluator)|\btranscri(ber|ption)\b|record (first-person |everyday |)?videos?|first-person videos|micro-?tasks?|paid (surveys?|studies)|focus group|mystery shop|user testing participant|content moderat|chat (moderator|operator|support agent)|virtual assistant|data entry|call cent(er|re)|telemarket|appointment setter|cold call|commission[- ]only|\bdriver\b|delivery (rider|associate)|warehouse|cashier|retail associate|\bbabysit|nanny|caregiver|cleaner|freelance writers? wanted|onlyfans|chatter\b/i;
// Recruiting intermediaries and AI-training/gig platforms are not employers.
const NOT_EMPLOYER = /^(jobgether|mercor|appen|telus (digital|international)|toloka|peroptyx|outlier( ai)?|dataannotation(\.tech)?|remotasks|alignerr|clickworker|crossing hurdles|braintrust|turing|micro1|hire hangar)$/i;
const isQualified = (title, description = "") => !UNQUALIFIED.test(title) && !/\b(no experience (needed|required)|earn \$?\d+ (per|an) hour from home|work from your phone)\b/i.test(String(description).slice(0, 3000));

const JUNK_TITLE = /talent (community|pool|network)|future opportunit|general application|expression of interest|register.*interest|open application|spontaneous application|don.t see (a|the) (role|job)|join our (talent|community)/i;
const REMOTE_TEXT = /\b(remote|worldwide|anywhere|home[ -]?based|work from home|distributed|remoto|teletrabajo)\b/i;
const HYBRID_TEXT = /\bhybrid\b|h[ií]brido|on-?site|in-?office/i;

// Postings the database may already hold under another source name.
function postingIdentity(value) {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase();
    if (host.endsWith("ashbyhq.com")) {
      const id = parsed.pathname.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)?.[0];
      if (id) return `ashby:${id.toLowerCase()}`;
    }
    if (/greenhouse\.(io|com)$/.test(host) || parsed.searchParams.get("gh_jid")) {
      const id = parsed.pathname.match(/\/jobs\/(\d+)/)?.[1] || parsed.searchParams.get("gh_jid") || parsed.searchParams.get("token");
      if (id && /^\d+$/.test(id)) return `greenhouse:${id}`;
    }
    if (host.endsWith("lever.co")) {
      const id = parsed.pathname.match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i)?.[0];
      if (id) return `lever:${id.toLowerCase()}`;
    }
    if (host.endsWith("smartrecruiters.com")) {
      const id = parsed.pathname.match(/\/(\d{9,})/)?.[1];
      if (id) return `smartrecruiters:${id}`;
    }
    if (host.endsWith("workable.com")) {
      const id = parsed.pathname.match(/\/j\/([A-Z0-9]{6,})/i)?.[1];
      if (id) return `workable:${id.toUpperCase()}`;
    }
    if (host.endsWith("ycombinator.com") || host.endsWith("workatastartup.com")) {
      const id = parsed.pathname.match(/\/jobs\/([A-Za-z0-9]{6,})-/)?.[1] || parsed.searchParams.get("signup_job_id");
      if (id) return `yc:${id}`;
    }
  } catch { return null; }
  return null;
}

// ---------------------------------------------------------- classification

const countryAliases = [
  ["US", /united states|\bUSA?\b|\bu\.s\.?\b|san francisco|bay area|new york|\bnyc\b|boston|seattle|austin|chicago|los angeles|california|texas|florida|colorado|washington,? d\.?c/i],
  ["GB", /united kingdom|\bUK\b|england|london|scotland/i], ["ES", /spain|españa|madrid|barcelona|valencia/i],
  ["MX", /m[eé]xico/i], ["CO", /colombia|bogot/i], ["AR", /argentina|buenos aires/i], ["BR", /brazil|brasil|s[aã]o paulo/i],
  ["CA", /canada|toronto|vancouver|montreal/i], ["DE", /germany|deutschland|berlin|munich|m[uü]nchen/i], ["FR", /france|paris/i],
  ["PT", /portugal|lisbon|lisboa|porto/i], ["NL", /netherlands|amsterdam/i], ["IE", /ireland|dublin/i], ["PL", /poland|warsaw/i],
  ["IN", /india|bangalore|bengaluru/i], ["AU", /australia|sydney|melbourne/i], ["SG", /singapore/i], ["JP", /japan|tokyo/i],
  ["CH", /switzerland|zurich/i], ["SE", /sweden|stockholm/i], ["IT", /italy|milan/i], ["CL", /chile/i], ["PE", /peru|perú/i],
  ["PH", /philippines/i], ["NG", /nigeria/i], ["KE", /kenya/i], ["ZA", /south africa/i], ["IL", /israel|tel aviv/i],
  ["AE", /united arab emirates|dubai/i], ["RO", /romania/i], ["UA", /ukraine/i], ["EE", /estonia/i], ["NZ", /new zealand/i],
];
const REGIONAL = /\b(EMEA|APAC|LATAM|AMER|NAMER|EU|EEA|Europe|European|Americas|Asia|Africa|UTC|GMT|CET|EST|PST|time ?zones?|(?:North|South|Latin) America|Latinoam[eé]rica)\b/i;

function geography(location) {
  const countries = countryAliases.filter(([, pattern]) => pattern.test(location)).map(([code]) => code);
  const regional = REGIONAL.test(location);
  const worldwide = /\b(worldwide|global|anywhere|any location)\b/i.test(location) && !countries.length && !regional
    && !/\b(anywhere\s+(in|within|across)|except|excluding|only|based in)\b/i.test(location);
  return {
    market: countries.length === 1 && !regional ? countries[0] : "REMOTE",
    scope: worldwide ? "worldwide" : regional || countries.length > 1 ? "regional" : countries.length === 1 ? "country" : "unspecified",
    countries,
  };
}

function sector(title, department = "") {
  const text = `${title} ${department}`;
  if (/customer success|customer support|technical support|customer experience|support engineer/i.test(text)) return "Customer Success & Support";
  if (/marketing|growth|content|communications|demand generation|\bseo\b|brand/i.test(text)) return "Marketing";
  if (/sales|account executive|business development|partnership|\bSDR\b|\bBDR\b|account manager/i.test(text)) return "Sales";
  if (/design|designer|\bux\b|\bui\b/i.test(text)) return "Design";
  if (/finance|accounting|payroll|financial|accounts payable|controller|tax/i.test(text)) return "Finance";
  if (/people|talent|recruit|human resources|\bHR\b/i.test(text)) return "Human Resources";
  if (/legal|counsel|compliance|privacy/i.test(text)) return "Legal & Compliance";
  if (/product manager|product management|product owner/i.test(text)) return "Product";
  if (/data|analytics|machine learning|\bML\b|\bAI\b|research scientist|scientist/i.test(text)) return "Data & AI";
  if (/engineer|developer|software|security|infrastructure|devops|\bSRE\b|architect|programmer/i.test(text)) return "Engineering";
  return clean(department).slice(0, 80) || "Operations";
}

function seniority(title) {
  if (/\b(intern|internship|trainee|apprentice)\b|pr[aá]cticas/i.test(title)) return "Internship";
  if (/\b(junior|jr\.?|graduate|entry.level|new.grad|associate)\b/i.test(title)) return "Entry level";
  if (/\b(chief|director|head of|vice president|vp|cto|ceo|cfo)\b/i.test(title)) return "Leadership";
  if (/\b(senior|sr\.?|staff|principal|lead)\b/i.test(title)) return "Senior";
  return null;
}

// A job counts as remote when the source says so and nothing says hybrid/on-site.
function isRemote({ explicit, workplace = "", location = "", title = "" }) {
  if (HYBRID_TEXT.test(workplace) || /\bhybrid\b|h[ií]brido/i.test(`${location} ${title}`)) return false;
  return explicit === true || /remote/i.test(workplace) || REMOTE_TEXT.test(location);
}

// --------------------------------------------------------------- the row

function makeRow(job) {
  const location = job.location && REMOTE_TEXT.test(job.location) ? job.location : `Remote · ${job.location || "Location not specified"}`;
  const geo = geography(location);
  const description = clean(job.description).slice(0, 16000);
  const title = clean(job.title).slice(0, 300);
  const metadata = {
    source_url: job.sourceUrl,
    canonical_apply_url: job.applyUrl || job.sourceUrl,
    apply_provider: job.applyProvider || "external",
    easy_apply: false,
    requirements: [],
    nice_to_have: [],
    market_country: geo.market,
    remote_scope: geo.scope,
    listed_countries: geo.countries,
    source_locations: job.location || null,
    geographic_restrictions: job.location || null,
    verified_source: job.verifiedSource,
    verification_level: job.verification,
    company_tier: job.tier,
    official_company_board: ["official_ats", "yc_directory", "employer_posted"].includes(job.verification),
    top_company: job.tier === "famous" || job.tier === "yc" ? true : undefined,
    feed_priority: job.tier === "famous" ? 95 : job.tier === "yc" ? 92 : job.verification === "official_ats" ? 85 : job.verification === "employer_posted" ? 75 : 60,
    job_board: job.board || null,
    company_domain: job.companyDomain || null,
    company_website: job.companyWebsite || null,
    company_logo: job.companyLogo || null,
    company_linkedin_url: job.companyLinkedin || null,
    company_hq_location: job.companyHq || null,
    company_hq_country: job.companyHqCountry || null,
    company_offices: job.companyOffices?.length ? job.companyOffices.slice(0, 12) : undefined,
    job_address: job.address || undefined,
    job_latitude: job.latitude ?? undefined,
    job_longitude: job.longitude ?? undefined,
    yc_batch: job.ycBatch || undefined,
    salary_currency: job.salaryCurrency || null,
    salary_text: job.salaryText || undefined,
    department: job.department || undefined,
    import_batch: batch,
    imported_at: now,
    verified_at: now,
    publication_date_unknown: !job.publishedAt,
  };
  for (const [field, value] of Object.entries(metadata)) if (value === undefined) delete metadata[field];
  return {
    id: randomUUID(),
    source: job.source,
    external_id: job.externalId,
    company: clean(job.company).slice(0, 200),
    title,
    summary: (clean(job.summary) || description).slice(0, 520),
    description: description || clean(job.summary),
    location,
    work_mode: "Remoto",
    salary_min: Number.isFinite(job.salaryMin) ? Math.round(job.salaryMin) : null,
    salary_max: Number.isFinite(job.salaryMax) ? Math.round(job.salaryMax) : null,
    contract_type: seniority(title) === "Internship" ? "Internship" : job.contractType || null,
    seniority: seniority(title),
    industry: sector(title, job.department),
    apply_mode: "external",
    status: "closed", // activated once its application target exists
    published_at: toIso(job.publishedAt),
    application_capability: "external",
    application_provider: job.applyProvider || "external",
    metadata,
    _tier: job.tier,
  };
}

// ------------------------------------------------------- ATS board readers
// Each reader returns every remote, recent posting of one board.

async function readGreenhouse(board) {
  const payload = await get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.token)}/jobs?content=true`);
  if (!payload) return null;
  return (payload.jobs || []).flatMap((job) => {
    const location = job.location?.name || "";
    const remoteMeta = (job.metadata || []).find((m) => /remote|workplace|location type/i.test(m.name || ""));
    const workplace = Array.isArray(remoteMeta?.value) ? remoteMeta.value.join(" ") : String(remoteMeta?.value || "");
    if (!isRemote({ workplace, location, title: job.title })) return [];
    const published = job.first_published || job.updated_at;
    if (!ageOk(published, ATS_MAX_AGE_DAYS)) return [];
    const pay = job.pay_input_ranges?.[0];
    const offices = (job.offices || []).map((office) => office.location || office.name).filter(Boolean);
    return [{
      source: "Greenhouse", externalId: `${board.token}:${job.id}`, board: board.token,
      verifiedSource: "greenhouse_public_job_board", title: job.title, location,
      description: job.content, publishedAt: published, sourceUrl: job.absolute_url, applyUrl: job.absolute_url,
      department: job.departments?.[0]?.name, companyOffices: [...new Set(offices)],
      salaryMin: pay ? pay.min_cents / 100 : null, salaryMax: pay ? pay.max_cents / 100 : null, salaryCurrency: pay?.currency_type,
    }];
  });
}

async function readAshby(board) {
  const payload = await get(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.token)}?includeCompensation=true`);
  if (!payload) return null;
  return (payload.jobs || []).flatMap((job) => {
    if (job.isListed === false) return [];
    const location = [job.location, ...(job.secondaryLocations || []).map((x) => x.location)].filter(Boolean).join(" · ");
    if (!isRemote({ explicit: job.workplaceType ? /remote/i.test(job.workplaceType) : job.isRemote, workplace: job.workplaceType || "", location, title: job.title })) return [];
    if (!ageOk(job.publishedAt, ATS_MAX_AGE_DAYS)) return [];
    const postal = job.address?.postalAddress;
    const tier = job.compensation?.summaryComponents?.find((c) => c.compensationType === "Salary");
    return [{
      source: "Empresa", externalId: `ashby:${board.token}:${job.id}`, board: board.token,
      verifiedSource: "ashby_public_posting_api", title: job.title, location,
      description: job.descriptionPlain || job.descriptionHtml, publishedAt: job.publishedAt,
      sourceUrl: job.jobUrl, applyUrl: job.applyUrl || job.jobUrl, department: job.department || job.team,
      contractType: job.employmentType, salaryText: job.compensation?.compensationTierSummary || undefined,
      salaryMin: tier?.minValue, salaryMax: tier?.maxValue, salaryCurrency: tier?.currencyCode,
      address: postal ? {
        street: postal.streetAddress || null, city: postal.addressLocality || null, region: postal.addressRegion || null,
        postal_code: postal.postalCode || null, country: postal.addressCountry || null, source: "ashby",
      } : undefined,
    }];
  });
}

async function readLever(board) {
  const host = board.eu ? "api.eu.lever.co" : "api.lever.co";
  const payload = await get(`https://${host}/v0/postings/${encodeURIComponent(board.token)}?mode=json`);
  if (!payload || !Array.isArray(payload)) return null;
  return payload.flatMap((job) => {
    const location = (job.categories?.allLocations || [job.categories?.location]).filter(Boolean).join(" · ");
    if (!isRemote({ explicit: job.workplaceType === "remote", workplace: job.workplaceType || "", location, title: job.text })) return [];
    if (!ageOk(job.createdAt, ATS_MAX_AGE_DAYS)) return [];
    const lists = (job.lists || []).map((list) => `${list.text}: ${clean(list.content)}`).join(" ");
    return [{
      source: "Empresa", externalId: `lever:${board.token}:${job.id}`, board: board.token,
      verifiedSource: "lever_public_postings_api", title: job.text, location,
      description: `${job.descriptionPlain || clean(job.description)} ${lists} ${job.additionalPlain || ""}`,
      publishedAt: job.createdAt, sourceUrl: job.hostedUrl, applyUrl: job.applyUrl || job.hostedUrl,
      department: job.categories?.team || job.categories?.department, contractType: job.categories?.commitment,
      salaryMin: job.salaryRange?.min, salaryMax: job.salaryRange?.max, salaryCurrency: job.salaryRange?.currency,
      address: job.country ? { country: job.country, source: "lever" } : undefined,
    }];
  });
}

async function readSmartRecruiters(board) {
  const listed = [];
  for (let offset = 0; offset < 2000; offset += 100) {
    const page = await get(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.token)}/postings?limit=100&offset=${offset}`);
    if (!page) return offset ? listed : null;
    listed.push(...(page.content || []));
    if (!page.content?.length || offset + 100 >= page.totalFound) break;
  }
  const remote = listed.filter((job) => job.location?.remote === true && !job.location?.hybrid && ageOk(job.releasedDate, ATS_MAX_AGE_DAYS));
  const details = await pool(remote, 3, (job) => get(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.token)}/postings/${job.id}`));
  return remote.map((job, index) => {
    const detail = details[index] && !details[index].error ? details[index] : {};
    const sections = detail.jobAd?.sections || {};
    const loc = job.location || {};
    const publicUrl = `https://jobs.smartrecruiters.com/${encodeURIComponent(board.token)}/${job.id}`;
    return {
      source: "Empresa", externalId: `smartrecruiters:${board.token.toLowerCase()}:${job.id}`, board: board.token,
      verifiedSource: "smartrecruiters_public_posting_api", title: job.name,
      location: loc.fullLocation || [loc.city, loc.region, loc.country?.toUpperCase()].filter(Boolean).join(", "),
      description: ["companyDescription", "jobDescription", "qualifications", "additionalInformation"].map((s) => sections[s]?.text || "").join(" "),
      publishedAt: job.releasedDate, sourceUrl: publicUrl, applyUrl: detail.applyUrl || publicUrl,
      department: job.function?.label || job.department?.label, contractType: job.typeOfEmployment?.label,
      address: {
        street: loc.address || null, city: loc.city || null, region: loc.region || null,
        postal_code: loc.postalCode || null, country: loc.country?.toUpperCase() || null, source: "smartrecruiters",
      },
      latitude: loc.latitude ? Number(loc.latitude) : null, longitude: loc.longitude ? Number(loc.longitude) : null,
    };
  });
}

async function readWorkable(board) {
  const payload = await get(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(board.token)}?details=true`);
  if (!payload) return null;
  const seen = new Map();
  for (const job of payload.jobs || []) {
    const location = [job.city, job.state, job.country].filter(Boolean).join(", ");
    if (!isRemote({ explicit: job.telecommuting === true, workplace: job.workplace || "", location, title: job.title })) continue;
    if (!ageOk(job.published_on || job.created_at, ATS_MAX_AGE_DAYS)) continue;
    const current = seen.get(job.shortcode);
    if (current) { current.location = [current.location, location].filter(Boolean).join(" · "); continue; }
    const publicUrl = `https://apply.workable.com/j/${encodeURIComponent(job.shortcode)}`;
    seen.set(job.shortcode, {
      source: "Empresa", externalId: `workable:${board.token.toLowerCase()}:${job.shortcode}`, board: board.token,
      verifiedSource: "workable_public_account_feed", title: job.title, location,
      description: job.description, publishedAt: job.published_on || job.created_at,
      sourceUrl: job.shortlink || publicUrl, applyUrl: job.application_url || publicUrl,
      department: job.department, contractType: job.employment_type,
      address: { city: job.city || null, region: job.state || null, country: job.country || null, source: "workable" },
    });
  }
  return [...seen.values()];
}

const readers = { greenhouse: readGreenhouse, ashby: readAshby, lever: readLever, smartrecruiters: readSmartRecruiters, workable: readWorkable };

// ------------------------------------------------------ board discovery
// A guessed board is only kept if it really belongs to the company: Greenhouse
// boards must carry the company's name, and Ashby/Lever boards must name the
// company in their postings.

function slugCandidates(name, website) {
  const base = norm(name);
  const stem = domainOf(website)?.split(".")[0];
  const values = [base.replace(/\s+/g, ""), base.replace(/\s+/g, "-"), companyKey(name), stem];
  return [...new Set(values.filter((value) => value && value.length >= 3))].slice(0, 3);
}

// The full name (or the company's own domain) must appear: "Notable Labs" is not
// verified by a board that only says "Notable".
function mentionsCompany(text, name, website) {
  const haystack = ` ${norm(text)} `;
  const full = norm(String(name || "").replace(/,?\s*(inc|llc|ltd)\.?$/i, ""));
  const domain = domainOf(website);
  return (full.length >= 4 && haystack.includes(` ${full} `)) || Boolean(domain && String(text).toLowerCase().includes(domain));
}

async function discoverBoard(company) {
  // Short one-word names ("Icon", "Pearl") are shared by many companies: those
  // need the company's own domain as evidence, not just the name.
  const ambiguous = !/\s/.test(norm(company.name)) && norm(company.name).length <= 6;
  const domain = domainOf(company.website);
  if (ambiguous && !domain) return null;
  const nameForMention = ambiguous ? "" : company.name;
  for (const token of slugCandidates(company.name, company.website)) {
    const gh = await get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}`).catch(() => null);
    if (gh?.name && norm(gh.name).replace(/\s+/g, "") === norm(company.name).replace(/\s+/g, "")
      && (!ambiguous || domain.split(".")[0] === token.toLowerCase())) return { provider: "greenhouse", token };
    const ashby = await get(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}`).catch(() => null);
    if (ashby?.jobs?.length && ashby.jobs.slice(0, 5).filter((job) => mentionsCompany(job.descriptionPlain || "", nameForMention, company.website)).length >= Math.min(2, ashby.jobs.length)) return { provider: "ashby", token };
    const lever = await get(`https://api.lever.co/v0/postings/${encodeURIComponent(token)}?mode=json&limit=5`).catch(() => null);
    if (Array.isArray(lever) && lever.length && lever.filter((job) => mentionsCompany(`${job.descriptionPlain} ${job.additionalPlain}`, nameForMention, company.website)).length >= Math.min(2, lever.length)) return { provider: "lever", token };
  }
  return null;
}

// ------------------------------------------------------------ tier: famous
// Well-known employers and the ATS board each one publishes on.

const famous = [
  // AI labs and AI-first companies
  ["OpenAI", "ashby", "openai", "openai.com"], ["Anthropic", "greenhouse", "anthropic", "anthropic.com"],
  ["Cohere", "ashby", "cohere", "cohere.com"],
  ["Perplexity", "ashby", "perplexity", "perplexity.ai"], ["Scale AI", "greenhouse", "scaleai", "scale.com"],
  ["Databricks", "greenhouse", "databricks", "databricks.com"], ["Hugging Face", "workable", "huggingface", "huggingface.co"],
  ["ElevenLabs", "ashby", "elevenlabs", "elevenlabs.io"], ["Replit", "ashby", "replit", "replit.com"], ["Runway", "ashby", "runway", "runwayml.com"],
  ["Harvey", "ashby", "harvey", "harvey.ai"], ["Glean", "greenhouse", "gleanwork", "glean.com"],
  ["Together AI", "greenhouse", "togetherai", "together.ai"], ["Modal", "ashby", "modal", "modal.com"],
  ["Pinecone", "ashby", "pinecone", "pinecone.io"], ["LangChain", "ashby", "langchain", "langchain.com"], ["Anyscale", "ashby", "anyscale", "anyscale.com"],
  ["Lovable", "ashby", "lovable", "lovable.dev"], ["Synthesia", "ashby", "synthesia", "synthesia.io"],
  ["Deepgram", "ashby", "deepgram", "deepgram.com"], ["Writer", "ashby", "writer", "writer.com"],
  ["Sierra", "ashby", "sierra", "sierra.ai"], ["Decagon", "ashby", "decagon", "decagon.ai"],
  ["Character.AI", "ashby", "character", "character.ai"], ,
  // Developer tools and infrastructure
  ["Vercel", "greenhouse", "vercel", "vercel.com"], ["Supabase", "ashby", "supabase", "supabase.com"],
  ["Linear", "ashby", "linear", "linear.app"], ["Notion", "ashby", "notion", "notion.so"],
  ["PostHog", "ashby", "posthog", "posthog.com"], ["Sentry", "ashby", "sentry", "sentry.io"],
  ["GitLab", "greenhouse", "gitlab", "gitlab.com"], ["Grafana Labs", "greenhouse", "grafanalabs", "grafana.com"],
  ["Cloudflare", "greenhouse", "cloudflare", "cloudflare.com"], ["Datadog", "greenhouse", "datadog", "datadoghq.com"],
  ["MongoDB", "greenhouse", "mongodb", "mongodb.com"], ["Elastic", "greenhouse", "elastic", "elastic.co"],
  ["Twilio", "greenhouse", "twilio", "twilio.com"], ["Docker", "ashby", "docker", "docker.com"],
  ["Netlify", "greenhouse", "netlify", "netlify.com"],
  ["Webflow", "greenhouse", "webflow", "webflow.com"],
  ["Airtable", "greenhouse", "airtable", "airtable.com"], ["Figma", "greenhouse", "figma", "figma.com"],
  ["Canonical", "greenhouse", "canonical", "canonical.com"], ["Zapier", "ashby", "zapier", "zapier.com"],
  ["n8n", "ashby", "n8n", "n8n.io"], ["Clerk", "ashby", "clerk", "clerk.com"], ["Neon", "ashby", "neon", "neon.tech"],
  ["Snyk", "ashby", "snyk", "snyk.io"], ["1Password", "ashby", "1password", "1password.com"],
  ["Miro", "greenhouse", "realtimeboardglobal", "miro.com"],
  // Fintech, marketplaces and consumer
  ["Stripe", "greenhouse", "stripe", "stripe.com"], ["Ramp", "ashby", "ramp", "ramp.com"],
  ["Brex", "greenhouse", "brex", "brex.com"], ["Plaid", "ashby", "plaid", "plaid.com"],
  ["Mercury", "greenhouse", "mercury", "mercury.com"], ["Deel", "ashby", "deel", "deel.com"],
  ["Remote", "greenhouse", "remotecom", "remote.com"], ["Gusto", "greenhouse", "gusto", "gusto.com"], ["Coinbase", "greenhouse", "coinbase", "coinbase.com"],
  ["Kraken", "ashby", "kraken.com", "kraken.com"], ["Wise", "greenhouse", "wise", "wise.com"], ["Spotify", "lever", "spotify", "spotify.com"], ["Palantir", "lever", "palantir", "palantir.com"],
  ["Discord", "greenhouse", "discord", "discord.com"], ["Reddit", "greenhouse", "reddit", "redditinc.com"],
  ["Pinterest", "greenhouse", "pinterest", "pinterest.com"], ["Dropbox", "greenhouse", "dropbox", "dropbox.com"],
  ["Duolingo", "greenhouse", "duolingo", "duolingo.com"], ["Robinhood", "greenhouse", "robinhood", "robinhood.com"],
  ["Instacart", "greenhouse", "instacart", "instacart.com"], ["Airbnb", "greenhouse", "airbnb", "airbnb.com"],
  ["Lyft", "greenhouse", "lyft", "lyft.com"], ["Asana", "greenhouse", "asana", "asana.com"],
  ["HubSpot", "greenhouse", "hubspotjobs", "hubspot.com"], ["Toast", "greenhouse", "toast", "toasttab.com"],
  ["Anduril", "greenhouse", "andurilindustries", "anduril.com"], ["Canva", "smartrecruiters", "Canva", "canva.com"], ["Buffer", "ashby", "buffer", "buffer.com"],
  ["CoreWeave", "greenhouse", "coreweave", "coreweave.com"], ["Stability AI", "greenhouse", "stabilityai", "stability.ai"],
  ["Figure AI", "ashby", "figure", "figure.ai"], ["Temporal", "ashby", "temporal", "temporal.io"],
  ["Confluent", "ashby", "confluent", "confluent.io"], ["Snowflake", "ashby", "snowflake", "snowflake.com"],
  ["Vanta", "ashby", "vanta", "vanta.com"], ["Intercom", "greenhouse", "intercom", "intercom.com"],
  ["Okta", "greenhouse", "okta", "okta.com"], ["Samsara", "greenhouse", "samsara", "samsara.com"],
  ["Affirm", "greenhouse", "affirm", "affirm.com"], ["Squarespace", "greenhouse", "squarespace", "squarespace.com"],
  ["N26", "greenhouse", "n26", "n26.com"], ["Contentsquare", "lever", "contentsquare", "contentsquare.com"],
  ["Mozilla", "greenhouse", "mozilla", "mozilla.org"], ["Wikimedia Foundation", "greenhouse", "wikimedia", "wikimediafoundation.org"],
];

// ---------------------------------------------------------------- tier: yc

async function ycCompanies() {
  const list = await get("https://yc-oss.github.io/api/companies/hiring.json");
  return (list || []).filter((c) => c.isHiring !== false && c.status !== "Inactive").map((c) => ({
    name: c.name, slug: c.slug, website: c.website, batch: c.batch, hq: c.all_locations || null,
    remoteFriendly: (c.regions || []).some((region) => /remote/i.test(region)), top: c.top_company === true,
    logo: c.small_logo_thumb_url || null, oneLiner: c.one_liner || "",
  }));
}

function extractPage(html) {
  const match = html.match(/data-page="([^"]+)"/);
  return match ? JSON.parse(decode(match[1])) : null;
}

function ycSalary(range = "") {
  const values = (String(range).match(/[\d.,]+\s*[Kk]?/g) || []).map((value) => {
    const compact = value.replace(/,/g, "").trim();
    return /k$/i.test(compact) ? parseFloat(compact) * 1000 : parseFloat(compact);
  }).filter(Number.isFinite);
  const currency = /£/.test(range) ? "GBP" : /€/.test(range) ? "EUR" : /₹/.test(range) ? "INR" : range ? "USD" : null;
  return { min: values[0] ?? null, max: values[1] ?? values[0] ?? null, currency };
}

async function readYcCompanyJobs(company) {
  const html = await get(`https://www.ycombinator.com/companies/${encodeURIComponent(company.slug)}/jobs`, { json: false });
  if (!html) return { jobs: [], profile: null };
  const page = extractPage(html)?.props;
  if (!page) return { jobs: [], profile: null };
  const profile = page.company || {};
  const jobs = (page.jobPostings || []).flatMap((job) => {
    if (!isRemote({ location: job.location || "", title: job.title })) return [];
    const pay = ycSalary(job.salaryRange);
    const sourceUrl = `https://www.ycombinator.com${job.url}`;
    return [{
      source: "Y Combinator", externalId: String(job.id), verifiedSource: "yc_work_at_a_startup",
      title: job.title, location: job.location,
      summary: [profile.one_liner || company.oneLiner, job.prettyRole, job.roleSpecificType, job.minExperience && `Experience: ${job.minExperience}`, job.visa].filter(Boolean).join(" · "),
      description: [profile.one_liner || company.oneLiner, job.prettyRole, job.roleSpecificType, job.minExperience && `Experience: ${job.minExperience}`, job.visa, (job.skills || []).join(", "), clean(profile.hiring_description || "")].filter(Boolean).join(" · "),
      publishedAt: null, sourceUrl, applyUrl: sourceUrl, applyProvider: "y_combinator",
      department: job.prettyRole, contractType: job.type, salaryMin: pay.min, salaryMax: pay.max, salaryCurrency: pay.currency,
      salaryText: job.salaryRange || undefined,
    }];
  });
  return { jobs, profile };
}

// ------------------------------------------------------- aggregators (other)

async function remotiveJobs() {
  const payload = await get("https://remotive.com/api/remote-jobs");
  return (payload?.jobs || []).filter((job) => ageOk(job.publication_date, AGGREGATOR_MAX_AGE_DAYS)).map((job) => ({
    source: "Remotive", externalId: `remotive:${job.id}`, verifiedSource: "remotive_public_api",
    company: job.company_name, title: job.title, location: job.candidate_required_location || "Worldwide",
    description: job.description, publishedAt: job.publication_date, sourceUrl: job.url, applyUrl: job.url,
    department: job.category, contractType: job.job_type, salaryText: job.salary || undefined, companyLogo: job.company_logo,
  }));
}

async function jobicyJobs() {
  const payload = await get("https://jobicy.com/api/v2/remote-jobs?count=100");
  return (payload?.jobs || []).filter((job) => ageOk(job.pubDate, AGGREGATOR_MAX_AGE_DAYS)).map((job) => ({
    source: "Jobicy", externalId: `jobicy:${job.id}`, verifiedSource: "jobicy_public_api",
    company: job.companyName, title: job.jobTitle, location: `Remote, ${job.jobGeo || "Anywhere"}`,
    description: job.jobDescription || job.jobExcerpt, publishedAt: job.pubDate, sourceUrl: job.url, applyUrl: job.url,
    department: (job.jobIndustry || []).join(" "), contractType: (job.jobType || []).join(" "), companyLogo: job.companyLogo,
    salaryMin: job.salaryMin ?? job.annualSalaryMin, salaryMax: job.salaryMax ?? job.annualSalaryMax, salaryCurrency: job.salaryCurrency,
  }));
}

async function remoteOkJobs() {
  const payload = await get("https://remoteok.com/api");
  return (payload || []).filter((job) => job.id && job.company && job.position && ageOk(job.date, AGGREGATOR_MAX_AGE_DAYS)).map((job) => ({
    source: "RemoteOK", externalId: `remoteok:${job.id}`, verifiedSource: "remoteok_public_api",
    company: job.company, title: job.position, location: job.location || "Worldwide",
    description: job.description, publishedAt: job.date, sourceUrl: job.url, applyUrl: job.apply_url || job.url,
    department: (job.tags || []).slice(0, 4).join(" "), companyLogo: job.company_logo || job.logo || null,
    salaryMin: job.salary_min || null, salaryMax: job.salary_max || null, salaryCurrency: job.salary_min ? "USD" : null,
  }));
}

async function himalayasJobs() {
  const jobs = [];
  for (let offset = 0; offset < 6000; offset += 20) {
    const page = await get(`https://himalayas.app/jobs/api?limit=20&offset=${offset}`).catch(() => null);
    const items = page?.jobs || [];
    if (!items.length) break;
    jobs.push(...items);
    if (!ageOk(items.at(-1).pubDate, AGGREGATOR_MAX_AGE_DAYS)) break;
    await sleep(250);
  }
  return jobs.filter((job) => ageOk(job.pubDate, AGGREGATOR_MAX_AGE_DAYS)).map((job) => ({
    source: "Himalayas", externalId: `himalayas:${job.guid.split("/").pop()}`, verifiedSource: "himalayas_public_api",
    company: job.companyName, title: job.title,
    location: (job.locationRestrictions || []).length ? `Remote · ${job.locationRestrictions.join(", ")}` : "Remote · Worldwide",
    description: job.description || job.excerpt, summary: job.excerpt, publishedAt: job.pubDate,
    sourceUrl: job.guid, applyUrl: job.applicationLink || job.guid, department: (job.categories || []).join(" "),
    contractType: job.employmentType, companyLogo: job.companyLogo,
    salaryMin: job.minSalary, salaryMax: job.maxSalary, salaryCurrency: job.currency,
  }));
}

async function arbeitnowJobs() {
  const jobs = [];
  for (let page = 1; page <= 15; page++) {
    const payload = await get(`https://www.arbeitnow.com/api/job-board-api?page=${page}`).catch(() => null);
    if (!payload?.data?.length) break;
    jobs.push(...payload.data);
    if (!ageOk(payload.data.at(-1).created_at, AGGREGATOR_MAX_AGE_DAYS)) break;
  }
  return jobs.filter((job) => job.remote && ageOk(job.created_at, AGGREGATOR_MAX_AGE_DAYS) && !HYBRID_TEXT.test(`${job.title} ${job.location}`)).map((job) => ({
    source: "Arbeitnow", externalId: `arbeitnow:${job.slug}`, verifiedSource: "arbeitnow_public_api",
    company: job.company_name, title: job.title, location: `Remote · ${job.location || "Germany"}`,
    description: job.description, publishedAt: job.created_at, sourceUrl: job.url, applyUrl: job.url,
    department: (job.tags || []).join(" "), contractType: (job.job_types || []).join(" "),
  }));
}

async function weWorkRemotelyJobs() {
  const xml = await get("https://weworkremotely.com/remote-jobs.rss", { json: false });
  const tag = (item, name) => clean(item.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`))?.[1] || "");
  return [...String(xml || "").matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const rawTitle = tag(item, "title");
    const [company, ...titleParts] = rawTitle.split(": ");
    const link = decode(tag(item, "link")).split("?")[0];
    const published = tag(item, "pubDate");
    if (!titleParts.length || !link || !ageOk(published, AGGREGATOR_MAX_AGE_DAYS)) return [];
    return [{
      source: "WeWorkRemotely", externalId: `wwr:${link.split("/").pop()}`, verifiedSource: "weworkremotely_rss",
      company, title: titleParts.join(": "), location: `Remote · ${tag(item, "region") || "Anywhere"}`,
      description: item.match(/<description>([\s\S]*?)<\/description>/)?.[1] || "", publishedAt: published,
      sourceUrl: link, applyUrl: link, department: tag(item, "category"), contractType: tag(item, "type"),
    }];
  });
}

// ----------------------------------------------- more qualified sources

// Get on Board: tech jobs in Latin America and Spain, posted by the employers.
async function getOnBoardJobs() {
  const jobs = [];
  for (let page = 1; page <= 10; page++) {
    const result = await get(`https://www.getonbrd.com/api/v0/search/jobs?query=&remote=true&per_page=100&page=${page}&expand=%5B%22company%22%5D`).catch(() => null);
    jobs.push(...(result?.data || []));
    if (!result?.meta || page >= result.meta.total_pages) break;
    await sleep(500);
  }
  return jobs.flatMap(({ id, attributes: job }) => {
    if (!job || job.remote !== true || job.remote_modality === "hybrid" || !ageOk(job.published_at, 45)) return [];
    const company = job.company?.data?.attributes || {};
    const zone = (job.countries || []).filter((country) => !/^remote$/i.test(country)).join(", ") || "Anywhere";
    const link = `https://www.getonbrd.com/jobs/${id}`;
    return [{
      source: "Empresa", externalId: `getonboard:${id}`, verifiedSource: "getonboard_public_api",
      company: company.name, title: job.title, location: `Remote · ${zone}`,
      description: [job.description, job.functions, job.desirable, job.benefits].filter(Boolean).join(" "),
      publishedAt: job.published_at, sourceUrl: link, applyUrl: link, department: job.category_name,
      salaryMin: job.min_salary, salaryMax: job.max_salary, salaryCurrency: job.min_salary ? "USD" : null,
      companyWebsite: company.web || null, companyDomain: domainOf(company.web), companyLogo: company.logo || null,
      companyHq: [company.city, company.country].filter(Boolean).join(", ") || null, companyHqCountry: company.country || null,
    }];
  });
}

// Working Nomads: curated remote jobs.
async function workingNomadsJobs() {
  const payload = await get("https://www.workingnomads.com/api/exposed_jobs/");
  return (payload || []).filter((job) => job.title && job.company_name && ageOk(job.pub_date, AGGREGATOR_MAX_AGE_DAYS)).map((job) => ({
    source: "WorkingNomads", externalId: `workingnomads:${job.url.match(/\/(\d+)\/?$/)?.[1] || job.url}`, verifiedSource: "workingnomads_public_api",
    company: job.company_name, title: job.title, location: `Remote · ${job.location || "Anywhere"}`,
    description: job.description, publishedAt: job.pub_date, sourceUrl: job.url, applyUrl: job.url,
    department: `${job.category_name || ""} ${job.tags || ""}`,
  }));
}

// Landing.jobs: tech jobs in Europe, mostly Portugal and Spain.
async function landingJobs() {
  const jobs = [];
  for (let offset = 0; offset < 2000; offset += 50) {
    const page = await get(`https://landing.jobs/api/v1/jobs?limit=50&offset=${offset}`).catch(() => null);
    if (!Array.isArray(page) || !page.length) break;
    jobs.push(...page);
    await sleep(300);
  }
  return jobs.filter((job) => job.remote === true && job.url && (!job.expires_at || Date.parse(job.expires_at) > Date.now()) && ageOk(job.published_at, 60)).map((job) => {
    const slug = job.url.match(/\/at\/([^/]+)\//)?.[1] || "";
    return {
      source: "LandingJobs", externalId: `landingjobs:${job.id}`, verifiedSource: "landingjobs_public_api",
      company: slug.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" "),
      title: job.title, location: "Remote · Europe",
      description: [job.role_description, job.main_requirements, job.nice_to_have, job.perks].filter(Boolean).join(" "),
      publishedAt: job.published_at, sourceUrl: job.url, applyUrl: job.url, department: (job.tags || []).join(" "),
      contractType: job.type, salaryMin: job.gross_salary_low, salaryMax: job.gross_salary_high, salaryCurrency: job.currency_code,
    };
  });
}

// Hacker News "Who is hiring?": companies post their own openings each month.
const HN_ROLE = /engineer|developer|\bdev\b|\bswe\b|programmer|architect|devops|\bsre\b|data (?:scientist|analyst|engineer)|machine learning|\bml\b|researcher|scientist|designer|product manager|\bpm\b|manager|\blead\b|\bhead of\b|\bcto\b|analyst|security|\bqa\b|writer|marketing|sales|growth|recruiter|founding/i;
async function hackerNewsJobs() {
  const threads = await get("https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&query=who%20is%20hiring&hitsPerPage=6");
  const recent = (threads?.hits || []).filter((hit) => /who is hiring/i.test(hit.title)).slice(0, 2);
  const jobs = [];
  for (const thread of recent) {
    const item = await get(`https://hn.algolia.com/api/v1/items/${thread.objectID}`);
    for (const comment of item?.children || []) {
      const html = comment.text || "";
      if (!html || /\[dead\]|\[flagged\]/i.test(html) || !ageOk(comment.created_at, 45)) continue;
      const header = clean(html.split(/<p>/i)[0]).split("|").map((part) => part.trim()).filter(Boolean);
      if (header.length < 3) continue;
      const headerText = header.join(" | ");
      if (!/\bremote\b/i.test(headerText) || /\bhybrid\b|\bonsite only\b|\bno remote\b/i.test(headerText)) continue;
      const company = header[0].replace(/\s*\(.*?\)\s*$/, "").slice(0, 80);
      const title = header.slice(1).find((part) => HN_ROLE.test(part) && part.length <= 120 && !/^https?:/i.test(part) && !/multiple|various|several|many roles/i.test(part));
      if (!company || !title) continue;
      const location = header.slice(1).filter((part) => /remote|onsite|[A-Z][a-z]+,|\b(US|USA|UK|EU|Europe|Canada|worldwide)\b/.test(part) && part !== title && part.length <= 90).join(" · ") || "Remote";
      const link = decode(html.match(/href="(https:\/\/[^"]+)"/)?.[1] || "");
      const hnUrl = `https://news.ycombinator.com/item?id=${comment.id}`;
      jobs.push({
        source: "HackerNews", externalId: `hackernews:${comment.id}`, verifiedSource: "hackernews_who_is_hiring",
        company, title, location, description: html, publishedAt: comment.created_at,
        sourceUrl: hnUrl, applyUrl: link && !/news\.ycombinator\.com/.test(link) ? link : hnUrl,
        contractType: /intern/i.test(headerText) ? "Internship" : /contract/i.test(headerText) ? "Contract" : /part[- ]?time/i.test(headerText) ? "Part-time" : "Full-time",
        companyWebsite: link ? `https://${domainOf(link)}` : null, companyDomain: domainOf(link),
      });
    }
  }
  return jobs;
}

// Workable's job search across every employer on Workable. It throttles hard,
// so pages are read slowly and the reader stops at the first refusal.
async function workableSearchJobs() {
  const jobs = [];
  let token = "";
  for (let page = 0; page < Number(args.get("workable-pages") || 40); page++) {
    let result;
    try {
      const response = await fetch(`https://jobs.workable.com/api/v1/jobs?query=&workplace=remote${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(25000) });
      if (!response.ok) { report.sources.workable_stopped = `HTTP ${response.status} at page ${page}`; break; }
      result = await response.json();
    } catch (error) { report.sources.workable_stopped = error.message; break; }
    jobs.push(...(result.jobs || []));
    token = result.nextPageToken;
    if (!token) break;
    await sleep(8000);
  }
  return jobs.filter((job) => job.state === "published" && ageOk(job.created || job.updated, 45)).flatMap((job) => {
    const loc = job.location || {};
    const location = [loc.city, loc.subregion || loc.region, loc.countryName].filter(Boolean).join(", ");
    if (job.workplace && !/remote/i.test(job.workplace)) return [];
    const link = job.url || `https://jobs.workable.com/view/${job.id}`;
    return [{
      source: "Empresa", externalId: `workable-search:${job.id}`, verifiedSource: "workable_job_search",
      company: job.company?.title, title: job.title, location: `Remote · ${location || "Anywhere"}`,
      description: [job.description, job.requirementsSection, job.benefitsSection].filter(Boolean).join(" "),
      publishedAt: job.created, sourceUrl: link, applyUrl: link, department: job.department, contractType: job.employmentType,
      companyWebsite: job.company?.website || null, companyDomain: domainOf(job.company?.website), companyLogo: job.company?.image || null,
      address: location ? { city: loc.city || null, region: loc.subregion || loc.region || null, country: loc.countryName || null, source: "workable" } : undefined,
    }];
  });
}

// -------------------------------------------------------------- collect

const collected = [];
const boardsDone = new Set();

async function readBoard(board, extra) {
  const boardKey = `${board.provider}:${board.token.toLowerCase()}`;
  if (boardsDone.has(boardKey)) return 0;
  boardsDone.add(boardKey);
  report.boards.checked++;
  try {
    const jobs = await readers[board.provider](board);
    if (jobs === null) { report.boards.failed.push(`${boardKey} (not found)`); return 0; }
    if (jobs.length) report.boards.withJobs++;
    for (const job of jobs) collected.push({ company: board.company, companyDomain: board.domain || null, verification: "official_ats", tier: board.tier, ...extra, ...job });
    return jobs.length;
  } catch (error) {
    report.boards.failed.push(`${boardKey} (${error.message})`);
    return 0;
  }
}

function log(message) { console.error(`[${new Date().toISOString().slice(11, 19)}] ${message}`); }

if (tiers.has("famous")) {
  log(`famous: ${famous.length} companies`);
  await pool(famous, 6, async ([company, provider, token, domain]) => {
    const count = await readBoard({ provider, token, company, domain, tier: "famous" }, { companyWebsite: `https://${domain}` });
    report.sources[`famous:${company}`] = count;
  });
}

if (tiers.has("yc")) {
  const companies = await ycCompanies();
  log(`yc: ${companies.length} hiring companies`);
  // Remote-friendly and top companies first.
  companies.sort((a, b) => Number(b.top) - Number(a.top) || Number(b.remoteFriendly) - Number(a.remoteFriendly));
  let ycJobs = 0, ycBoards = 0;
  await pool(companies, 4, async (company, index) => {
    if (index % 200 === 0) log(`yc: ${index}/${companies.length}`);
    const { jobs, profile } = await readYcCompanyJobs(company).catch(() => ({ jobs: [], profile: null }));
    const hq = profile?.location || company.hq;
    const extra = {
      company: company.name, companyWebsite: profile?.website || company.website, companyDomain: domainOf(profile?.website || company.website),
      companyLogo: profile?.small_logo_url || company.logo, companyLinkedin: profile?.linkedin_url || null,
      companyHq: hq, companyHqCountry: profile?.country || null, ycBatch: profile?.batch_name || company.batch,
      tier: "yc",
    };
    for (const job of jobs) collected.push({ verification: "yc_directory", ...extra, ...job });
    ycJobs += jobs.length;
    // Many YC companies also run their own ATS board with more roles.
    const board = await discoverBoard(company).catch(() => null);
    if (board) {
      ycBoards++;
      report.boards.discovered.push(`${board.provider}:${board.token} (${company.name}, YC)`);
      await readBoard({ ...board, company: company.name, domain: extra.companyDomain, tier: "yc" }, extra);
    }
  });
  report.sources.yc_work_at_a_startup = ycJobs;
  report.sources.yc_ats_boards_found = ycBoards;
}

if (tiers.has("discover")) {
  // Employers already in the database whose jobs came through job boards or
  // Adzuna: find their own ATS board and read their remote openings there.
  const counts = new Map(), linked = new Set();
  await scanJobs("source,company,website:metadata->>company_website,domain:metadata->>company_domain", "companies", (data) => {
    for (const row of data) {
      const name = clean(row.company);
      const keyName = companyKey(name);
      if (!keyName || keyName.length < 3) continue;
      if (["Greenhouse", "Lever", "Ashby", "Empresa", "Y Combinator"].includes(row.source)) { linked.add(keyName); continue; }
      const entry = counts.get(keyName) || { name, count: 0, website: null };
      entry.count++;
      entry.website ||= row.website || (row.domain ? `https://${row.domain}` : null);
      counts.set(keyName, entry);
    }
  });
  const limit = Number(args.get("discover") || 1500);
  const candidates = [...counts.entries()].filter(([keyName]) => !linked.has(keyName))
    .map(([, entry]) => entry).filter((entry) => !/recruit|staffing|talent|jobs|hiring|personal|empleo|confidential|confidencial|anonymous|an[oó]nim/i.test(entry.name))
    .sort((a, b) => b.count - a.count).slice(0, limit);
  log(`discover: probing ${candidates.length} employers already in the database`);
  let probed = 0;
  await pool(candidates, 6, async (candidate) => {
    if (++probed % 250 === 0) log(`discover: ${probed}/${candidates.length}`);
    const board = await discoverBoard(candidate).catch(() => null);
    if (!board) return;
    report.boards.discovered.push(`${board.provider}:${board.token} (${candidate.name})`);
    await readBoard({ ...board, company: candidate.name, tier: "other" }, { companyWebsite: candidate.website, companyDomain: domainOf(candidate.website) });
  });
}

if (tiers.has("more")) {
  for (const [name, reader] of [["GetOnBoard", getOnBoardJobs], ["WorkingNomads", workingNomadsJobs], ["LandingJobs", landingJobs], ["HackerNews", hackerNewsJobs], ["Workable", workableSearchJobs]]) {
    try {
      const jobs = await reader();
      report.sources[name] = jobs.length;
      log(`more: ${name} ${jobs.length}`);
      // Employer-posted sources count as official; Working Nomads is a curated aggregator.
      const verification = name === "WorkingNomads" ? "aggregator" : "employer_posted";
      for (const job of jobs) collected.push({ verification, tier: "other", applyProvider: "external", ...job });
    } catch (error) {
      report.sources[name] = `error: ${error.message}`;
    }
  }
}

if (tiers.has("other")) {
  // 1. Every ATS board the database already knows about.
  const { readFileSync, existsSync } = await import("node:fs");
  const knownPath = args.get("boards");
  const known = knownPath && existsSync(knownPath) ? JSON.parse(readFileSync(knownPath, "utf8")) : await knownBoardsFromDb();
  log(`other: ${known.length} known boards`);
  await pool(known, 6, (board) => readBoard({ ...board, tier: "other" }));

  // 2. Remote job boards.
  for (const [name, reader] of [["Remotive", remotiveJobs], ["Jobicy", jobicyJobs], ["WeWorkRemotely", weWorkRemotelyJobs], ["RemoteOK", remoteOkJobs], ["Himalayas", himalayasJobs], ["Arbeitnow", arbeitnowJobs]]) {
    try {
      const jobs = await reader();
      report.sources[name] = jobs.length;
      log(`other: ${name} ${jobs.length}`);
      for (const job of jobs) collected.push({ verification: "aggregator", tier: "other", applyProvider: "external", ...job });
    } catch (error) {
      report.sources[name] = `error: ${error.message}`;
    }
  }

  // 3. Employers seen on those boards with several openings: find and read their own board.
  const counts = new Map();
  for (const job of collected.filter((row) => row.verification === "aggregator")) {
    const keyName = companyKey(job.company);
    if (!keyName) continue;
    const entry = counts.get(keyName) || { name: clean(job.company), count: 0 };
    entry.count++;
    counts.set(keyName, entry);
  }
  const knownCompanies = new Set(collected.filter((row) => row.verification !== "aggregator").map((row) => companyKey(row.company)));
  const candidates = [...counts.values()].filter((c) => c.count >= 2 && !knownCompanies.has(companyKey(c.name)))
    .sort((a, b) => b.count - a.count).slice(0, Number(args.get("discover") || 600));
  log(`other: probing ${candidates.length} employers for an ATS board`);
  await pool(candidates, 6, async (candidate) => {
    const board = await discoverBoard({ name: candidate.name }).catch(() => null);
    if (!board) return;
    report.boards.discovered.push(`${board.provider}:${board.token} (${candidate.name})`);
    await readBoard({ ...board, company: candidate.name, tier: "other" });
  });
}

async function knownBoardsFromDb() {
  const boards = new Map();
  const add = (provider, token, company) => {
    if (!token) return;
    const keyName = `${provider}:${decodeURIComponent(token).toLowerCase()}`;
    if (!boards.has(keyName)) boards.set(keyName, { provider, token: decodeURIComponent(token), company });
  };
  await scanJobs("source,company,external_id,u:metadata->>source_url,c:metadata->>canonical_apply_url", "known boards", (data) => {
    for (const row of data) {
      for (const link of [row.u, row.c]) {
        if (!link) continue;
        let match;
        if ((match = link.match(/(?:boards|job-boards)(?:\.eu)?\.greenhouse\.io\/(?!v1)([^/?#]+)/i))) add("greenhouse", match[1], row.company);
        else if ((match = link.match(/jobs\.lever\.co\/([^/?#]+)/i))) add("lever", match[1], row.company);
        else if ((match = link.match(/jobs\.ashbyhq\.com\/([^/?#]+)/i))) add("ashby", match[1], row.company);
        else if ((match = link.match(/jobs\.smartrecruiters\.com\/([^/?#]+)/i))) add("smartrecruiters", match[1], row.company);
        else if ((match = link.match(/apply\.workable\.com\/([^/?#]+)/i)) && match[1] !== "j") add("workable", match[1], row.company);
      }
      const prefixed = row.external_id.match(/^(ashby|lever|smartrecruiters|workable):([^:]+):/);
      if (prefixed) add(prefixed[1], prefixed[2], row.company);
      if (row.source === "Greenhouse") add("greenhouse", row.external_id.split(":")[0], row.company);
    }
  }, (query) => query.in("source", ["Greenhouse", "Lever", "Ashby", "Empresa"]));
  return [...boards.values()];
}

report.candidates = collected.length;
log(`collected ${collected.length} candidate jobs`);

// ------------------------------------------------------------ deduplicate

log("loading existing jobs for duplicate checks");
const existingIds = new Set(), existingPostings = new Set(), existingFingerprints = new Set();
await scanJobs("source,external_id,company,title,u:metadata->>source_url,c:metadata->>canonical_apply_url", "existing jobs", (data) => {
  for (const row of data) {
    existingIds.add(`${row.source}:${row.external_id}`.toLowerCase());
    for (const link of [row.u, row.c]) { const id = link && postingIdentity(link); if (id) existingPostings.add(id); }
    existingFingerprints.add(fingerprint(row.company, row.title));
  }
});
log(`existing: ${existingIds.size} jobs`);

// Official boards win over YC pages, which win over aggregators.
const rank = { official_ats: 0, yc_directory: 1, employer_posted: 2, aggregator: 3 };
const tierRank = { famous: 0, yc: 1, other: 2 };
collected.sort((a, b) => tierRank[a.tier] - tierRank[b.tier] || rank[a.verification] - rank[b.verification]);

const selected = [], seen = new Set(), perCompany = new Map();
for (const job of collected) {
  if (!job.company || !job.title || !job.externalId || !job.sourceUrl || JUNK_TITLE.test(job.title)) continue;
  if (!isQualified(job.title, job.description) || NOT_EMPLOYER.test(norm(job.company))) { report.unqualified++; continue; }
  if (!/^https:\/\//.test(job.applyUrl || job.sourceUrl)) continue;
  const posting = postingIdentity(job.applyUrl) || postingIdentity(job.sourceUrl);
  const fp = fingerprint(job.company, job.title);
  if (existingIds.has(`${job.source}:${job.externalId}`.toLowerCase()) || (posting && existingPostings.has(posting))) { report.existing++; continue; }
  if (existingFingerprints.has(fp)) { report.existing++; continue; }
  if (seen.has(fp) || (posting && seen.has(posting)) || seen.has(`${job.source}:${job.externalId}`)) { report.duplicates++; continue; }
  const companyName = companyKey(job.company);
  const cap = job.verification === "aggregator" ? 25 : PER_COMPANY_CAP;
  if ((perCompany.get(companyName) || 0) >= cap) { report.capped++; continue; }
  seen.add(fp); seen.add(`${job.source}:${job.externalId}`); if (posting) seen.add(posting);
  perCompany.set(companyName, (perCompany.get(companyName) || 0) + 1);
  selected.push(makeRow(job));
}
report.selected = selected.length;

const bump = (field, value) => { report[field][value] = (report[field][value] || 0) + 1; };
for (const row of selected) {
  bump("byTier", row._tier); bump("bySource", row.source); bump("byCompany", row.company);
  bump("byMarket", row.metadata.market_country); bump("bySector", row.industry);
  if (row.metadata.job_address) report.withAddress++;
  if (row.metadata.company_hq_location || row.metadata.company_offices) report.withCompanyHq++;
}
report.byCompany = Object.fromEntries(Object.entries(report.byCompany).sort((a, b) => b[1] - a[1]).slice(0, 60));
report.byMarket = Object.fromEntries(Object.entries(report.byMarket).sort((a, b) => b[1] - a[1]).slice(0, 25));
report.examples = ["famous", "yc", "other"].flatMap((tier) => selected.filter((row) => row._tier === tier).slice(0, 6))
  .map((row) => ({ tier: row._tier, company: row.company, title: row.title, location: row.location, hq: row.metadata.company_hq_location || null, url: row.metadata.source_url }));

// ------------------------------------------------------------------ write

if (write) {
  log(`writing ${selected.length} jobs`);
  for (let start = 0; start < selected.length; start += 50) {
    const rows = selected.slice(start, start + 50).map(({ _tier, ...row }) => row);
    const { data: inserted, error } = await db.from("jobs").upsert(rows, { onConflict: "source,external_id", ignoreDuplicates: true }).select("id");
    if (error) throw new Error(`Insert failed at row ${start}: ${error.message}`);
    const ids = new Set(inserted.map((row) => row.id));
    const created = rows.filter((row) => ids.has(row.id));
    report.added += created.length;
    if (!created.length) continue;
    const targets = created.map((row) => ({
      job_id: row.id, mode: "external", apply_url: row.metadata.canonical_apply_url,
      metadata: { board_token: row.metadata.job_board || null, verified_at: now, import_batch: batch },
    }));
    const { error: targetError } = await db.from("job_application_targets").insert(targets);
    if (targetError) throw new Error(`Targets failed at row ${start}: ${targetError.message}`);
    report.targets += targets.length;
    const { data: activated, error: activeError } = await db.from("jobs").update({ status: "active" }).in("id", created.map((row) => row.id)).select("id");
    if (activeError) throw new Error(`Activation failed at row ${start}: ${activeError.message}`);
    report.active += activated.length;
    if (start % 500 === 0) log(`written ${start + rows.length}/${selected.length}`);
  }
}

report.boards.failed = report.boards.failed.slice(0, 80);
if (reportPath) writeFileSync(reportPath, JSON.stringify({ ...report, rows: write ? undefined : selected.map(({ _tier, description, ...row }) => ({ tier: _tier, ...row })) }, null, 2));
const { boards, ...summary } = report;
console.log(JSON.stringify({ ...summary, boards: { checked: boards.checked, withJobs: boards.withJobs, discovered: boards.discovered.length, failed: boards.failed.length } }, null, 2));
