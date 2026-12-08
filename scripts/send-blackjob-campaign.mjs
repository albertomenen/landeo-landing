import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";

const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const resendKey = process.env.RESEND_API_KEY;
const templates = process.env.LANDEO_CAMPAIGN_TEMPLATES;
if (!serviceKey || !resendKey || !templates) throw new Error("Missing campaign configuration");
const secret = createHmac("sha256", serviceKey).update("landeo-promo-signing-v1").digest("hex");
const hmac = (value) => createHmac("sha256", secret).update(value).digest("hex");
const escape = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const query = (sql) => JSON.parse(execFileSync("supabase", ["db", "query", "--linked", "--output", "json", sql], {encoding:"utf8", maxBuffer:16*1024*1024})).rows;
const audience = query(`
  select distinct on (lower(trim(u.email))) lower(trim(u.email)) as email,
    p.universal_profile->>'firstName' as first_name,
    p.role,
    p.onboarding_answers->>'locale' as locale
  from auth.users u join public.profiles p on p.id=u.id
  where u.email_confirmed_at is not null and u.deleted_at is null
    and (u.banned_until is null or u.banned_until<=now())
    and trim(coalesce(u.email,''))<>''
    and not exists (
      select 1 from auth.users linked join public.stripe_subscriptions s on s.user_id=linked.id
      where lower(trim(linked.email))=lower(trim(u.email))
        and s.status in ('active','trialing','past_due','unpaid')
        and (s.current_period_end is null or s.current_period_end>now())
    )
  order by lower(trim(u.email)), u.last_sign_in_at desc nulls last, u.id
`);
const optedOut = new Set(query("select recipient_hash from public.marketing_opt_outs").map(row => row.recipient_hash));
const filtered = audience.filter(({email}) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !optedOut.has(hmac("email:" + email)));
const template = Object.fromEntries(await Promise.all(["es","en"].map(async language => [language, await readFile(`${templates}/blackjob-${language}.html`, "utf8")])));
function message(row) {
  const language = row.locale === "en" ? "en" : "es";
  const es = language === "es";
  const name = (row.first_name ?? "").trim().replace(/\s+/g," ").slice(0,60);
  const role = (row.role ?? "").trim().replace(/\s+/g," ").slice(0,125);
  const checkoutUrl = `https://getlandeo.com/black-friday?lang=${language}`;
  const hash = hmac("email:" + row.email);
  const unsubscribe = `https://getlandeo.com/unsubscribe?token=${hash}.${hmac(hash)}&lang=${language}`;
  const subject = es
    ? `${name ? name + ", consigue" : "Consigue"} un 60 % en tu primer mes de Landeo Pro`
    : `${name ? name + ", get" : "Get"} 60% off your first month of Landeo Pro`;
  let html = template[language].replace(/<title>.*<\/title>/, () => `<title>${escape(subject)}</title>`)
    .replace(/<h1([^>]*)>.*<\/h1>/, (_match, attrs) => `<h1${attrs}>${escape(subject)}</h1>`);
  if (!name) html = html.replace("Hola, {{nombre}}.", "Hola.").replace("Hi {{first_name}},", "Hi,");
  if (!role) html = html.replace("En tu perfil nos contaste que te interesa {{puesto}}. ", "").replace("You told us you’re interested in {{role}} roles. ", "");
  html = html.replaceAll(/\{\{(?:nombre|first_name)\}\}/g, () => escape(name))
    .replaceAll(/\{\{(?:puesto|role)\}\}/g, () => escape(role))
    .replaceAll("{{checkout_url}}", checkoutUrl)
    .replaceAll("{{{RESEND_UNSUBSCRIBE_URL}}}", unsubscribe);
  return {from:"Landeo <marketing@getlandeo.com>",to:[row.email],subject,html,headers:{"List-Unsubscribe":`<${unsubscribe}>`,"List-Unsubscribe-Post":"List-Unsubscribe=One-Click"},tags:[{name:"campaign",value:"blackjob-2026"}]};
}

if (!process.argv.includes("--send")) {
  console.log(JSON.stringify({eligible:filtered.length, en:filtered.filter(row=>row.locale==="en").length, es:filtered.filter(row=>row.locale!=="en").length, excluded:audience.length-filtered.length}));
  process.exit(0);
}
if (!filtered.length || filtered.length > 5300) throw new Error("Unexpected audience size");
const cutoff = new Date("2026-11-30T22:59:00Z").getTime();
let accepted = 0;
for (let start=0; start<filtered.length; start+=50) {
  if (Date.now() >= cutoff) throw new Error("Promotion expired");
  const body = JSON.stringify(filtered.slice(start,start+50).map(message));
  const key = "landeo-blackjob-2026/" + createHash("sha256").update(body).digest("hex");
  let response;
  for(let attempt=0;attempt<4;attempt++){
    try {
      response = await fetch("https://api.resend.com/emails/batch", {method:"POST",headers:{Authorization:"Bearer "+resendKey,"Content-Type":"application/json","Idempotency-Key":key},body,signal:AbortSignal.timeout(15000)});
      if (response.status !== 429 && response.status < 500) break;
    } catch(error) {
      if (attempt===3) throw error;
    }
    await setTimeout(1500 * (attempt + 1));
  }
  const result=await response?.json();
  if (!response?.ok || result?.data?.length !== Math.min(50,filtered.length-start)) {
    throw new Error(`Batch ${start/50+1} failed with status ${response?.status}. Previously accepted: ${accepted}.`);
  }
  accepted += result.data.length;
  console.log(JSON.stringify({accepted,total:filtered.length,batch:start/50+1}));
  await setTimeout(550);
}
