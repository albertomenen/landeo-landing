import { createClient } from "npm:@supabase/supabase-js@2";
import { applicationEmailFromInstructions, domainFromUrl, emailApplicationRules, EMAIL_IN_TEXT_PATTERN, plainText, uniqueStrings } from "../_shared/application-email.ts";
import { hackerNewsJobs } from "../_shared/hackernews-jobs.ts";
import { json } from "../_shared/http.ts";
import {
  spainTopTechAshbyBoards,
  spainTopTechGreenhouseBoards,
  spainTopTechLeverBoards,
} from "../_shared/spain-top-tech-boards.ts";
import {
  spainTopTechSmartRecruitersBoards,
  spainTopTechWorkableBoards,
} from "../_shared/spain-top-tech-extra-boards.ts";

type NormalizedJob = {
  source:
    | "InfoJobs"
    | "Adzuna"
    | "ReliefWeb"
    | "Remotive"
    | "Jobicy"
    | "Greenhouse"
    | "Empresa";
  external_id: string;
  company: string;
  title: string;
  summary: string;
  description: string;
  location: string;
  work_mode: "Remoto" | "Híbrido" | "Presencial";
  salary_min: number | null;
  salary_max: number | null;
  contract_type: string | null;
  seniority: string | null;
  industry: string | null;
  apply_mode: "direct" | "questions" | "external";
  status: "active";
  published_at: string | null;
  metadata: Record<string, unknown>;
  target: {
    mode: "email" | "infojobs" | "browser" | "external";
    apply_email?: string | null;
    apply_url: string | null;
    provider: "infojobs" | "greenhouse" | "lever" | null;
    metadata: Record<string, unknown>;
    email_authorized?: boolean;
    email_authorized_at?: string | null;
    email_source_url?: string | null;
  };
};

const greenhouseBoards = [
  { token: "figma", company: "Figma", domain: "figma.com" },
  { token: "datadog", company: "Datadog", domain: "datadoghq.com", remote: true },
  { token: "cloudflare", company: "Cloudflare", domain: "cloudflare.com" },
  { token: "discord", company: "Discord", domain: "discord.com" },
  { token: "reddit", company: "Reddit", domain: "redditinc.com" },
  { token: "gitlab", company: "GitLab", domain: "gitlab.com", remote: true },
  { token: "coinbase", company: "Coinbase", domain: "coinbase.com", remote: true },
  { token: "pinterest", company: "Pinterest", domain: "pinterest.com" },
  { token: "mongodb", company: "MongoDB", domain: "mongodb.com" },
  { token: "asana", company: "Asana", domain: "asana.com" },
  { token: "twilio", company: "Twilio", domain: "twilio.com", remote: true },
  { token: "lyft", company: "Lyft", domain: "lyft.com" },
  { token: "elastic", company: "Elastic", domain: "elastic.co" },
  { token: "monzo", company: "Monzo", domain: "monzo.com", remote: true },
  { token: "canonical", company: "Canonical", domain: "canonical.com", remote: true },
  { token: "wise", company: "Wise", domain: "wise.com" },
  { token: "celonis", company: "Celonis", domain: "celonis.com" },
  { token: "cabify", company: "Cabify", domain: "cabify.com" },
  { token: "clara", company: "Clara", domain: "clara.com" },
  { token: "quintoandar", company: "QuintoAndar", domain: "quintoandar.com.br" },
  { token: "wizeline", company: "Wizeline", domain: "wizeline.com" },
  { token: "ebanx", company: "EBANX", domain: "ebanx.com" },
  { token: "gympass", company: "Wellhub", domain: "wellhub.com" },
  { token: "vtex", company: "VTEX", domain: "vtex.com" },
  { token: "customerio", company: "Customer.io", domain: "customer.io", remote: true, regional: true },
  { token: "jetbrains", company: "JetBrains", domain: "jetbrains.com", remote: true, regional: true },
  { token: "fivetran", company: "Fivetran", domain: "fivetran.com", remote: true, regional: true },
  { token: "planetscale", company: "PlanetScale", domain: "planetscale.com", remote: true, regional: true },
  { token: "databricks", company: "Databricks", domain: "databricks.com", remote: true, regional: true },
  { token: "aircallioinc", company: "Aircall", domain: "aircall.io" },
  { token: "neoris", company: "NEORIS", domain: "neoris.com" },
  { token: "soficonv", company: "Sofico", domain: "sofico.global" },
  { token: "speechify", company: "Speechify", domain: "speechify.com" },
  { token: "workato", company: "Workato", domain: "workato.com" },
  {
    token: "banyansoftware",
    company: "Banyan Software",
    domain: "banyansoftware.com",
  },
  { token: "vonage", company: "Vonage", domain: "vonage.com" },
  { token: "typeform", company: "Typeform", domain: "typeform.com", remote: true },
  { token: "wallapop", company: "Wallapop", domain: "wallapop.com" },
  { token: "remotecom", company: "Remote", domain: "remote.com" },
  { token: "clarityai", company: "Clarity AI", domain: "clarity.ai" },
  { token: "anthropic", company: "Anthropic", domain: "anthropic.com" },
  { token: "airbnb", company: "Airbnb", domain: "airbnb.com" },
  { token: "dropbox", company: "Dropbox", domain: "dropbox.com" },
  { token: "duolingo", company: "Duolingo", domain: "duolingo.com" },
  { token: "robinhood", company: "Robinhood", domain: "robinhood.com" },
  { token: "samsara", company: "Samsara", domain: "samsara.com" },
  { token: "scaleai", company: "Scale AI", domain: "scale.com" },
  { token: "stripe", company: "Stripe", domain: "stripe.com" },
  { token: "gusto", company: "Gusto", domain: "gusto.com" },
  { token: "waymo", company: "Waymo", domain: "waymo.com" },
  {
    token: "sigmacomputing",
    company: "Sigma Computing",
    domain: "sigmacomputing.com",
  },
  { token: "nuro", company: "Nuro", domain: "nuro.ai" },
  { token: "okta", company: "Okta", domain: "okta.com" },
  { token: "hubspotjobs", company: "HubSpot", domain: "hubspot.com", remote: true },
  { token: "alphasights", company: "AlphaSights", domain: "alphasights.com" },
  { token: "feverup", company: "Fever", domain: "feverup.com" },
  { token: "doordashusa", company: "DoorDash", domain: "doordash.com" },
] as const;

const leverBoards = [
  { token: "jobandtalent", company: "Job&Talent", domain: "jobandtalent.com" },
  { token: "aleph", company: "Aleph", domain: "alephholding.com" },
  { token: "adlook", company: "Adlook", domain: "adlook.com" },
  { token: "tsmg", company: "TSMG", domain: "tsmg.io" },
  { token: "palantir", company: "Palantir", domain: "palantir.com" },
  { token: "weloglobal", company: "Welocalize", domain: "welocalize.com" },
  { token: "doctrine", company: "Doctrine", domain: "doctrine.fr" },
  { token: "winamax", company: "Winamax", domain: "winamax.fr" },
  { token: "kpler", company: "Kpler", domain: "kpler.com" },
  { token: "Qover", company: "Qover", domain: "qover.com" },
  { token: "octoenergy", company: "Octopus Energy", domain: "octopus.energy" },
  { token: "contentsquare", company: "Contentsquare", domain: "contentsquare.com" },
  { token: "despegar", company: "Despegar", domain: "despegar.com" },
  { token: "dlocal", company: "dLocal", domain: "dlocal.com" },
  { token: "kavak", company: "Kavak", domain: "kavak.com" },
] as const;

// Ashby job boards (public posting API). Applications go to the employer's page.
const ashbyBoards = [
  { token: "addi", company: "Addi", domain: "addi.com" },
  { token: "nubank", company: "Nubank", domain: "nubank.com.br" },
  { token: "mural", company: "Mural", domain: "mural.co" },
  { token: "belvo", company: "Belvo", domain: "belvo.com" },
  { token: "alan", company: "Alan", domain: "alan.com", remote: true, regional: true },
  { token: "supabase", company: "Supabase", domain: "supabase.com", remote: true, regional: true },
  { token: "clickhouse", company: "ClickHouse", domain: "clickhouse.com", remote: true, regional: true },
  { token: "n8n", company: "n8n", domain: "n8n.io", remote: true, regional: true },
  { token: "cohere", company: "Cohere", domain: "cohere.com", remote: true, regional: true },
  { token: "pleo", company: "Pleo", domain: "pleo.io", remote: true, regional: true },
  { token: "linear", company: "Linear", domain: "linear.app", remote: true, regional: true },
  { token: "airwallex", company: "Airwallex", domain: "airwallex.com", remote: true, regional: true },
  { token: "snowflake", company: "Snowflake", domain: "snowflake.com", remote: true, regional: true },
  { token: "qonto", company: "Qonto", domain: "qonto.com", remote: true, regional: true },
  { token: "webflow", company: "Webflow", domain: "webflow.com", remote: true, regional: true },
  { token: "zapier", company: "Zapier", domain: "zapier.com", remote: true, regional: true },
  { token: "posthog", company: "PostHog", domain: "posthog.com", remote: true, regional: true },
  { token: "redis", company: "Redis", domain: "redis.io", remote: true, regional: true },
  { token: "snyk", company: "Snyk", domain: "snyk.io", remote: true, regional: true },
  { token: "amplitude", company: "Amplitude", domain: "amplitude.com", remote: true, regional: true },
  { token: "mollie", company: "Mollie", domain: "mollie.com", remote: true, regional: true },
  { token: "openai", company: "OpenAI", domain: "openai.com", remote: true, regional: true },
] as const;

const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

type Board = { token: string; company: string; domain?: string; country?: string; remote?: boolean; regional?: boolean; spainTopTech?: boolean };

// Without `boards` a source loads its original list, as before. With `boards`
// it loads the named ones, which may include the Spain top tech boards: those
// only ever run from their own cron shards, so no single call fetches them all.
function selectBoards(original: readonly Board[], extra: readonly Board[], requested: Set<string> | null): Board[] {
  if (!requested) return [...original];
  return [...original, ...extra].filter((board) => requested.has(board.token.toLowerCase()));
}

const boardFlag = (board: Board) => board.spainTopTech ? { spain_top_tech: true } : {};

const dictionaryValue = (value: unknown) => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "value" in value) {
    return String((value as { value: unknown }).value);
  }
  return null;
};

const numericValue = (value: unknown) => {
  const parsed = Number(
    String(dictionaryValue(value) ?? value ?? "").replace(/[^0-9]/g, ""),
  );
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const errorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
};

// Remote roles that explicitly welcome candidates from Europe, Latin America or
// anywhere. Used only for boards flagged `remote: true` (remote-first employers).
function isOpenRemote(value: string) {
  // "Anywhere in Belgium" is a country restriction, not an open role.
  if (/anywhere in (?!the world|europe|emea|latam|latin)/i.test(value)) return false;
  return /anywhere|worldwide|\bglobal\b|emea|europe|europa|latam|latin america|am[eé]ricas|\bamer\b|\beu\b|distributed/i.test(value) &&
    /remote|remoto|anywhere|worldwide|distributed|home/i.test(value);
}

// Boards flagged `regional` keep only Spain, Portugal, Latin America and open
// remote roles: global employers list many US/Canada/UK offices that do not help.
const REGIONAL_MARKETS = new Set<TargetMarket>([
  "ES", "PT", "MX", "AR", "CO", "CL", "PE", "EC", "UY", "CR", "PA", "GT", "DO", "BO", "PY", "HN", "SV", "NI", "BR", "REMOTE",
]);

function boardMarket(value: string, openRemote: boolean, regional = false): TargetMarket | null {
  const market = targetMarket(value);
  if (market && (!regional || REGIONAL_MARKETS.has(market))) return market;
  return openRemote && isOpenRemote(value) ? "REMOTE" : null;
}

function inferredSeniority(title: string, contractType = "") {
  const value = `${title} ${contractType}`.toLowerCase();
  if (/internship|\bintern\b|práctic|practicante|beca|trainee|apprentice|stage\b/.test(value)) return "Internship";
  if (/junior|jr\.?\b|entry.?level|graduate|new grad|associate|emerging talent/.test(value)) return "Entry level";
  if (/chief|vp|vice president|head|director/.test(value)) return "Leadership";
  if (/principal|staff|lead|senior|sr\.?\b/.test(value)) return "Senior";
  return null;
}

const inferMode = (value: unknown): NormalizedJob["work_mode"] => {
  const label = String(dictionaryValue(value) ?? value ?? "").toLowerCase();
  if (label.includes("solo") && label.includes("tele")) return "Remoto";
  if (label.includes("tele") || label.includes("híbr")) return "Híbrido";
  return "Presencial";
};

function requirementLines(value: string) {
  const candidates = value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(?:li|p|div)>/gi, "\n")
    .split(/\n+/)
    .map((line) => plainText(line).replace(/^[-*•–—\d.)\s]+/, "").trim())
    .filter((line) => line.length >= 12 && line.length <= 240)
    .filter((line) =>
      /required|requirement|qualification|experience|degree|education|skill|language|proficien|knowledge|ability|must|essential|requisito|experiencia|titulaci[oó]n|idioma|conocimiento|capacidad/i
        .test(
          line,
        )
    );
  return uniqueStrings(candidates).slice(0, 8);
}

type TargetMarket =
  | "AR"
  | "AT"
  | "AU"
  | "BO"
  | "BR"
  | "CA"
  | "CL"
  | "CO"
  | "CR"
  | "DE"
  | "DO"
  | "EC"
  | "GT"
  | "HN"
  | "NI"
  | "PA"
  | "PY"
  | "SV"
  | "UY"
  | "ES"
  | "FR"
  | "GB"
  | "IN"
  | "IT"
  | "MX"
  | "NL"
  | "NZ"
  | "PE"
  | "PL"
  | "PT"
  | "SG"
  | "TR"
  | "US"
  | "ZA"
  | "REMOTE";

function targetMarket(value: string): TargetMarket | null {
  if (/united states|\busa\b|\bu\.s\.\b|,\s*us\b/i.test(value)) return "US";
  if (/united kingdom|\buk\b|great britain|,\s*gb\b/i.test(value)) return "GB";
  if (/spain|españa|,\s*es\b/i.test(value)) return "ES";
  if (/turkey|türkiye|turkiye/i.test(value)) return "TR";
  if (/(?:^|[,;]\s*)mexico(?:$|[,;])|méxico|,\s*mx\b/i.test(value)) return "MX";
  if (/colombia/i.test(value)) return "CO";
  if (/argentina/i.test(value)) return "AR";
  if (/chile/i.test(value)) return "CL";
  if (/peru|perú/i.test(value)) return "PE";
  if (/ecuador|quito|guayaquil/i.test(value)) return "EC";
  if (/uruguay|montevideo/i.test(value)) return "UY";
  if (/costa rica/i.test(value)) return "CR";
  if (/panam[aá]/i.test(value)) return "PA";
  if (/guatemala/i.test(value)) return "GT";
  if (/dominican|dominicana/i.test(value)) return "DO";
  if (/bolivia/i.test(value)) return "BO";
  if (/paraguay/i.test(value)) return "PY";
  if (/honduras/i.test(value)) return "HN";
  if (/el salvador/i.test(value)) return "SV";
  if (/nicaragua/i.test(value)) return "NI";
  if (/brazil|brasil/i.test(value)) return "BR";
  if (/australia|,\s*au\b/i.test(value)) return "AU";
  if (/austria|österreich/i.test(value)) return "AT";
  if (/canada|canadá/i.test(value)) return "CA";
  if (/germany|deutschland|alemania/i.test(value)) return "DE";
  if (/france|francia/i.test(value)) return "FR";
  if (/india|,\s*in\b/i.test(value)) return "IN";
  if (/italy|italia/i.test(value)) return "IT";
  if (/netherlands|nederland|países bajos|paises bajos/i.test(value)) {
    return "NL";
  }
  if (/new zealand|aotearoa/i.test(value)) return "NZ";
  if (/poland|polska|polonia/i.test(value)) return "PL";
  if (/portugal/i.test(value)) return "PT";
  // Remote roles open to the whole region keep their text ("Latin America") for eligibility.
  if (/latam|latin america|latinoam[eé]rica|am[eé]rica latina/i.test(value)) return "REMOTE";
  if (/singapore|singapur/i.test(value)) return "SG";
  if (/south africa|sudáfrica|sudafrica/i.test(value)) return "ZA";
  if (
    /new york|california|texas|florida|washington|boston|chicago|seattle|san francisco|los angeles/i
      .test(
        value,
      )
  ) {
    return "US";
  }
  if (
    /england|scotland|wales|london|manchester|birmingham|edinburgh/i.test(value)
  ) {
    return "GB";
  }
  if (
    /madrid|barcelona|málaga|malaga|valencia|sevilla|bilbao|galicia/i.test(
      value,
    )
  ) {
    return "ES";
  }
  if (/istanbul|İstanbul|ankara|izmir/i.test(value)) return "TR";
  if (/mexico city|ciudad de méxico|cdmx|guadalajara|monterrey/i.test(value)) {
    return "MX";
  }
  if (/bogot[aá]|medell[ií]n|\bcali\b|barranquilla/i.test(value)) return "CO";
  if (/buenos aires|c[oó]rdoba|rosario|mendoza/i.test(value)) return "AR";
  if (/santiago de chile|valpara[ií]so|concepci[oó]n/i.test(value)) return "CL";
  if (/\blima\b|arequipa|trujillo/i.test(value)) return "PE";
  if (
    /s[aã]o paulo|rio de janeiro|belo horizonte|bras[ií]lia|curitiba/i.test(
      value,
    )
  ) {
    return "BR";
  }
  if (/sydney|melbourne|brisbane|perth|adelaide/i.test(value)) return "AU";
  if (/vienna|wien|salzburg|graz/i.test(value)) return "AT";
  if (/toronto|vancouver|montreal|montréal|ottawa|calgary/i.test(value)) {
    return "CA";
  }
  if (/berlin|munich|münchen|hamburg|frankfurt|cologne|köln/i.test(value)) {
    return "DE";
  }
  if (/paris|lyon|marseille|toulouse|lille/i.test(value)) return "FR";
  if (/bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai/i.test(value)) {
    return "IN";
  }
  if (/milan|milano|rome|roma|turin|torino|bologna/i.test(value)) return "IT";
  if (/amsterdam|rotterdam|utrecht|eindhoven|the hague|den haag/i.test(value)) {
    return "NL";
  }
  if (/auckland|wellington|christchurch/i.test(value)) return "NZ";
  if (/warsaw|warszawa|krak[oó]w|wroclaw|wrocław|gdansk|gdańsk/i.test(value)) {
    return "PL";
  }
  if (/lisbon|lisboa|porto|braga|coimbra/i.test(value)) return "PT";
  if (/johannesburg|cape town|pretoria|durban/i.test(value)) return "ZA";
  if (/remote|anywhere|worldwide|global|europe|emea/i.test(value)) {
    return "REMOTE";
  }
  return null;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T) => Promise<R>,
) {
  const result = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      for (;;) {
        const index = cursor++;
        if (index >= items.length) return;
        result[index] = await mapper(items[index]);
      }
    }),
  );
  return result;
}

// Boards whose listing loaded and contained jobs in the last greenhouseJobs()
// call. Only these may have missing jobs closed: a board that failed (429,
// 5xx, timeout) or came back empty must not close all of its live jobs.
let greenhouseLoadedBoards = new Set<string>();

async function greenhouseJobs(
  requestedBoards: Set<string> | null = null,
): Promise<NormalizedJob[]> {
  greenhouseLoadedBoards = new Set();
  const effectiveBoards = requestedBoards ? new Set(requestedBoards) : null;
  // The existing fourth cron shard includes the retired `neoris` board. Keep
  // that shard useful by attaching the early-career boards to it.
  if (effectiveBoards?.has("neoris")) {
    for (const token of [
      "gusto", "waymo", "sigmacomputing", "nuro", "okta",
      "hubspotjobs", "alphasights", "feverup", "doordashusa",
    ]) {
      effectiveBoards.add(token);
    }
  }
  // Latin American boards ride along with the first cron shard (it already
  // includes `cloudflare`), so no extra schedule is needed.
  if (effectiveBoards?.has("cloudflare")) {
    for (const token of ["clara", "quintoandar", "wizeline", "ebanx", "gympass", "vtex", "customerio", "jetbrains", "fivetran", "planetscale", "databricks"]) {
      effectiveBoards.add(token);
    }
  }
  const selectedBoards = selectBoards(greenhouseBoards, spainTopTechGreenhouseBoards, effectiveBoards);
  const results = await Promise.allSettled(
    selectedBoards.map(async (board) => {
      const response = await fetch(
        `https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs?content=true&pay_transparency=true`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) },
      );
      if (!response.ok) {
        throw new Error(
          `Greenhouse ${board.token} respondió ${response.status}`,
        );
      }
      const payload = (await response.json()) as {
        jobs?: Array<{
          id: number;
          title: string;
          updated_at?: string;
          absolute_url: string;
          content?: string;
          location?: { name?: string };
          departments?: Array<{ name?: string }>;
          pay_input_ranges?: Array<{
            min_cents?: number;
            max_cents?: number;
            currency_type?: string;
            title?: string;
          }>;
        }>;
      };
      if (payload.jobs?.length) greenhouseLoadedBoards.add(board.token);
      return (payload.jobs ?? [])
        .filter((job) => boardMarket(job.location?.name ?? "", (board as { remote?: boolean }).remote === true, (board as { regional?: boolean }).regional === true))
        .map((job): NormalizedJob => {
          const description = plainText(job.content ?? "");
          const location = job.location?.name || "España";
          const provider = browserProvider(job.absolute_url);
          const payRange = job.pay_input_ranges?.find(
            (range) => range.currency_type === "EUR",
          ) ?? job.pay_input_ranges?.[0];
          const workMode = /remote|remoto/i.test(
              `${job.title} ${location} ${description}`,
            )
            ? "Remoto"
            : /hybrid|híbrido|hibrido/i.test(
                `${job.title} ${location} ${description}`,
              )
            ? "Híbrido"
            : "Presencial";
          return {
            source: "Greenhouse",
            external_id: `${board.token}:${job.id}`,
            company: board.company,
            title: job.title,
            summary: description.slice(0, 500),
            description,
            location,
            work_mode: workMode,
            salary_min: typeof payRange?.min_cents === "number"
              ? Math.round(payRange.min_cents / 100)
              : null,
            salary_max: typeof payRange?.max_cents === "number"
              ? Math.round(payRange.max_cents / 100)
              : null,
            contract_type: "Jornada completa",
            seniority: inferredSeniority(job.title),
            industry: job.departments?.[0]?.name ?? null,
            apply_mode: provider ? "direct" : "external",
            status: "active",
            published_at: job.updated_at ?? null,
            metadata: {
              source_url: job.absolute_url,
              canonical_apply_url: job.absolute_url,
              requirements: [],
              nice_to_have: [],
              company_domain: board.domain,
              logo_color: "#245C40",
              easy_apply: Boolean(provider),
              apply_provider: provider ?? "external",
              verified_source: "greenhouse_public_job_board",
              official_company_board: true,
              top_company: true,
              feed_priority: 90,
              job_board: board.token,
              imported_at: new Date().toISOString(),
              salary_currency: payRange?.currency_type ?? null,
              salary_interval: "year",
              salary_source: payRange ? "employer" : null,
              salary_title: payRange?.title ?? null,
              market_country: boardMarket(location, (board as { remote?: boolean }).remote === true, (board as { regional?: boolean }).regional === true),
              // Remote-first employers rank higher in the feed (see featuredScore).
              ...((board as { remote?: boolean }).remote === true ? { top_company: true } : {}),
              ...boardFlag(board),
            },
            target: {
              mode: provider ? "browser" : "external",
              apply_url: job.absolute_url,
              provider,
              metadata: { board_token: board.token },
            },
          };
        });
    }),
  );
  const failures = results.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (failures.length) {
    console.warn(
      `${failures.length} boards de Greenhouse omitidos: ${
        failures.map((failure) => errorMessage(failure.reason)).join("; ")
      }`,
    );
  }
  return results.flatMap((result) =>
    result.status === "fulfilled" ? result.value : []
  );
}

// Boards that answered with offers in the last Lever / Ashby run. Only those may
// have missing offers closed, so an outage never closes a whole company.
let leverLoadedBoards = new Set<string>();
let ashbyLoadedBoards = new Set<string>();

async function closeMissingBoardJobs(
  supabase: any,
  prefix: "lever" | "ashby" | "smartrecruiters" | "workable",
  jobs: NormalizedJob[],
  loadedBoards: Set<string>,
): Promise<number> {
  const current = new Set(jobs.map((job) => job.external_id));
  const staleIds: string[] = [];
  const pageSize = 1000;
  for (let start = 0;; start += pageSize) {
    const { data, error } = await supabase.from("jobs").select("id,external_id")
      .eq("source", "Empresa").eq("status", "active").like("external_id", `${prefix}:%`)
      .range(start, start + pageSize - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      const board = String(row.external_id).split(":")[1];
      if (loadedBoards.has(board) && !current.has(row.external_id)) staleIds.push(row.id);
    }
    if ((data?.length ?? 0) < pageSize) break;
  }
  for (let start = 0; start < staleIds.length; start += 200) {
    const { error } = await retryOnStatementTimeout(() =>
      supabase.from("jobs").update({ status: "closed" }).in("id", staleIds.slice(start, start + 200))
    );
    if (error) throw error;
  }
  return staleIds.length;
}

async function leverJobs(requestedBoards: Set<string> | null = null): Promise<NormalizedJob[]> {
  leverLoadedBoards = new Set();
  const results = await Promise.allSettled(
    selectBoards(leverBoards, spainTopTechLeverBoards, requestedBoards).map(async (board) => {
      const response = await fetch(
        `https://api.lever.co/v0/postings/${board.token}?mode=json`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) },
      );
      if (!response.ok) {
        throw new Error(`Lever ${board.token} respondió ${response.status}`);
      }
      leverLoadedBoards.add(board.token);
      const payload = (await response.json()) as Array<{
        id: string;
        text?: string;
        descriptionPlain?: string;
        hostedUrl?: string;
        applyUrl?: string;
        createdAt?: number;
        workplaceType?: string;
        country?: string;
        categories?: {
          location?: string;
          commitment?: string;
          team?: string;
          department?: string;
        };
        salaryRange?: {
          currency?: string;
          interval?: string;
          min?: number;
          max?: number;
        };
      }>;
      return payload
        .filter((job) =>
          boardMarket(
            `${job.categories?.location ?? ""} ${job.country ?? ""}`,
            false,
            board.regional === true,
          )
        )
        .slice(0, 150)
        .map((job): NormalizedJob => {
          const location = job.categories?.location || job.country || "España";
          const description = plainText(job.descriptionPlain ?? "");
          const applyUrl = job.applyUrl || job.hostedUrl || null;
          const workMode =
            job.workplaceType === "remote" || /remote|remoto/i.test(location)
              ? "Remoto"
              : job.workplaceType === "hybrid"
              ? "Híbrido"
              : "Presencial";
          return {
            source: "Empresa",
            external_id: `lever:${board.token}:${job.id}`,
            company: board.company,
            title: job.text || "Oferta de empleo",
            summary: description.slice(0, 500),
            description,
            location,
            work_mode: workMode,
            salary_min: typeof job.salaryRange?.min === "number"
              ? Math.round(job.salaryRange.min)
              : null,
            salary_max: typeof job.salaryRange?.max === "number"
              ? Math.round(job.salaryRange.max)
              : null,
            contract_type: job.categories?.commitment ?? null,
            seniority: inferredSeniority(
              job.text || "Oferta de empleo",
              job.categories?.commitment ?? "",
            ),
            industry: job.categories?.team ?? job.categories?.department ??
              null,
            apply_mode: applyUrl ? "direct" : "external",
            status: "active",
            published_at: typeof job.createdAt === "number"
              ? new Date(job.createdAt).toISOString()
              : null,
            metadata: {
              source_url: job.hostedUrl ?? applyUrl,
              canonical_apply_url: applyUrl,
              requirements: [],
              nice_to_have: [],
              company_domain: board.domain,
              logo_color: "#6C4CF1",
              easy_apply: Boolean(applyUrl),
              apply_provider: applyUrl ? "lever" : "external",
              verified_source: "lever_public_postings_api",
              salary_currency: job.salaryRange?.currency ?? null,
              salary_interval: job.salaryRange?.interval ?? "year",
              salary_source: job.salaryRange ? "employer" : null,
              market_country: targetMarket(`${location} ${job.country ?? ""}`),
              ...boardFlag(board),
            },
            target: {
              mode: applyUrl ? "browser" : "external",
              apply_url: applyUrl,
              provider: applyUrl ? "lever" : null,
              metadata: { site: board.token },
            },
          };
        });
    }),
  );
  return results.flatMap((result) =>
    result.status === "fulfilled" ? result.value : []
  );
}

// A listed country wins; otherwise a remote-first employer's role counts only
// when its main location is open ("Remote, Global", "Europe"), not when a
// secondary location happens to mention a region.
function ashbyMarket(
  job: {
    location?: string;
    secondaryLocations?: Array<{ location?: string }>;
    isRemote?: boolean;
    address?: { postalAddress?: { addressCountry?: string } };
  },
  openRemote: boolean,
  regional = false,
): TargetMarket | null {
  const primary = (job.location ?? "").trim();
  const secondary = (job.secondaryLocations ?? []).map((item) => item.location ?? "").join(" ");
  const country = job.address?.postalAddress?.addressCountry ?? "";
  const market = targetMarket(`${primary} ${secondary} ${country}`);
  if (market && (!regional || REGIONAL_MARKETS.has(market))) return market;
  if (!openRemote) return null;
  const generic = !primary || /^(remote|remoto|anywhere|global|worldwide)[\s,.\-–]*$/i.test(primary);
  const text = `${primary} ${generic ? secondary : ""}${job.isRemote ? " remote" : ""}`;
  return isOpenRemote(text) ? "REMOTE" : null;
}

async function ashbyJobs(requestedBoards: Set<string> | null = null): Promise<NormalizedJob[]> {
  ashbyLoadedBoards = new Set();
  const results = await Promise.allSettled(
    selectBoards(ashbyBoards, spainTopTechAshbyBoards, requestedBoards).map(async (board) => {
      const response = await fetch(
        `https://api.ashbyhq.com/posting-api/job-board/${board.token}`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) },
      );
      if (!response.ok) throw new Error(`Ashby ${board.token} respondió ${response.status}`);
      ashbyLoadedBoards.add(board.token);
      const payload = (await response.json()) as {
        jobs?: Array<{
          id?: string;
          title?: string;
          location?: string;
          secondaryLocations?: Array<{ location?: string }>;
          department?: string;
          team?: string;
          employmentType?: string;
          isListed?: boolean;
          isRemote?: boolean;
          workplaceType?: string;
          publishedAt?: string;
          descriptionPlain?: string;
          jobUrl?: string;
          applyUrl?: string;
          address?: { postalAddress?: { addressCountry?: string } };
        }>;
      };
      return (payload.jobs ?? [])
        .filter((job) => job.id && job.title && job.isListed !== false)
        .filter((job) => ashbyMarket(job, (board as { remote?: boolean }).remote === true, (board as { regional?: boolean }).regional === true))
        .slice(0, 150)
        .map((job): NormalizedJob => {
          const location = job.location || job.address?.postalAddress?.addressCountry || "Latinoamérica";
          const description = plainText(job.descriptionPlain ?? "");
          const applyUrl = job.applyUrl || job.jobUrl || null;
          const market = ashbyMarket(job, (board as { remote?: boolean }).remote === true, (board as { regional?: boolean }).regional === true) ?? "REMOTE";
          return {
            source: "Empresa",
            external_id: `ashby:${board.token}:${job.id}`,
            company: board.company,
            title: job.title!,
            summary: description.slice(0, 500),
            description,
            location,
            work_mode: job.isRemote || /remote/i.test(job.workplaceType ?? "")
              ? "Remoto"
              : /hybrid/i.test(job.workplaceType ?? "")
              ? "Híbrido"
              : "Presencial",
            salary_min: null,
            salary_max: null,
            contract_type: job.employmentType ?? null,
            seniority: inferredSeniority(job.title!, job.employmentType ?? ""),
            industry: job.department ?? job.team ?? null,
            apply_mode: "external",
            status: "active",
            published_at: job.publishedAt ?? null,
            metadata: {
              source_url: job.jobUrl ?? applyUrl,
              canonical_apply_url: applyUrl,
              requirements: [],
              nice_to_have: [],
              company_domain: board.domain,
              easy_apply: false,
              apply_provider: "external",
              verified_source: "ashby_public_posting_api",
              market_country: market,
              ...((board as { remote?: boolean }).remote === true ? { top_company: true } : {}),
              ...boardFlag(board),
            },
            target: {
              mode: "external",
              apply_url: applyUrl,
              provider: null,
              metadata: { site: board.token },
            },
          };
        });
    }),
  );
  return results.flatMap((result) =>
    result.status === "fulfilled" ? result.value : []
  );
}

function locationLabel(location: {
  city?: string;
  region?: string;
  state?: string;
  country?: string;
  fullLocation?: string;
}) {
  if (location.fullLocation?.trim()) return location.fullLocation.trim();
  return uniqueStrings([
    location.city ?? "",
    location.region ?? location.state ?? "",
    location.country ?? "",
  ]).join(", ");
}

// SmartRecruiters exposes a public paginated feed. Listing responses are
// filtered before fetching details so each cron shard spends requests only on
// roles that can be shown to candidates in Spain or in an open remote region.
async function smartRecruitersJobs(
  requestedBoards: Set<string> | null = null,
): Promise<NormalizedJob[]> {
  const boards = requestedBoards
    ? spainTopTechSmartRecruitersBoards.filter((board) =>
      requestedBoards.has(board.token.toLowerCase())
    )
    : spainTopTechSmartRecruitersBoards;
  const results = await Promise.allSettled(
    boards.map(async (board) => {
      const summaries: Array<{
        id: string;
        name: string;
        active?: boolean;
        visibility?: string;
        location?: {
          city?: string;
          region?: string;
          country?: string;
          fullLocation?: string;
          remote?: boolean;
          hybrid?: boolean;
        };
      }> = [];
      let total = 0;
      do {
        const url = new URL(
          `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.token)}/postings`,
        );
        url.searchParams.set("limit", "100");
        url.searchParams.set("offset", String(summaries.length));
        if (board.country) url.searchParams.set("country", board.country);
        const response = await fetch(url, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(20_000),
        });
        if (!response.ok) {
          throw new Error(
            `SmartRecruiters ${board.token} respondió ${response.status}`,
          );
        }
        const page = await response.json() as {
          content?: typeof summaries;
          totalFound?: number;
        };
        total = Math.min(Number(page.totalFound ?? 0), 2_000);
        const content = page.content ?? [];
        summaries.push(...content);
        if (!content.length) break;
      } while (summaries.length < total);
      const selected = summaries.filter((job) => {
        if (job.active === false || /^(?:internal|private)$/i.test(job.visibility ?? "")) return false;
        const place = locationLabel(job.location ?? {});
        return Boolean(boardMarket(place, job.location?.remote === true, true));
      });
      const jobs = await mapWithConcurrency(selected, 5, async (summary): Promise<NormalizedJob> => {
        const response = await fetch(
          `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.token)}/postings/${encodeURIComponent(summary.id)}`,
          { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) },
        );
        if (!response.ok) {
          throw new Error(
            `SmartRecruiters ${board.token}/${summary.id} respondió ${response.status}`,
          );
        }
        const job = await response.json() as typeof summary & {
          releasedDate?: string;
          releaseDate?: string;
          typeOfEmployment?: { label?: string };
          jobAd?: { sections?: Record<string, { text?: string }> };
        };
        const location = locationLabel(job.location ?? {}) || "España";
        const description = plainText(
          Object.values(job.jobAd?.sections ?? {}).map((section) => section.text ?? "").join("\n"),
        );
        const publicUrl = `https://jobs.smartrecruiters.com/${encodeURIComponent(board.token)}/${encodeURIComponent(job.id)}`;
        const market = boardMarket(location, job.location?.remote === true, true);
        return {
          source: "Empresa",
          external_id: `smartrecruiters:${board.token.toLowerCase()}:${job.id}`,
          company: board.company,
          title: job.name,
          summary: description.slice(0, 500),
          description,
          location,
          work_mode: job.location?.remote
            ? "Remoto"
            : job.location?.hybrid
            ? "Híbrido"
            : "Presencial",
          salary_min: null,
          salary_max: null,
          contract_type: job.typeOfEmployment?.label ?? null,
          seniority: inferredSeniority(job.name, job.typeOfEmployment?.label ?? ""),
          industry: null,
          apply_mode: "external",
          status: "active",
          published_at: job.releasedDate ?? job.releaseDate ?? null,
          metadata: {
            source_url: publicUrl,
            canonical_apply_url: `${publicUrl}?oga=true`,
            requirements: requirementLines(description),
            nice_to_have: [],
            easy_apply: false,
            apply_provider: "external",
            verified_source: "smartrecruiters_public_posting_api",
            official_company_board: true,
            top_company: true,
            feed_priority: 90,
            job_board: board.token,
            market_country: market,
            ...boardFlag(board),
          },
          target: {
            mode: "external",
            apply_url: `${publicUrl}?oga=true`,
            provider: null,
            metadata: { site: board.token },
          },
        };
      });
      return jobs;
    }),
  );
  return results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}

async function workableJobs(
  requestedBoards: Set<string> | null = null,
): Promise<NormalizedJob[]> {
  const boards = requestedBoards
    ? spainTopTechWorkableBoards.filter((board) =>
      requestedBoards.has(board.token.toLowerCase())
    )
    : spainTopTechWorkableBoards;
  const results = await Promise.allSettled(
    boards.map(async (board) => {
      const response = await fetch(
        `https://www.workable.com/api/accounts/${encodeURIComponent(board.token)}?details=true`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) },
      );
      if (!response.ok) {
        throw new Error(`Workable ${board.token} respondió ${response.status}`);
      }
      const payload = await response.json() as {
        jobs?: Array<{
          shortcode: string;
          title: string;
          description?: string;
          requirements?: string;
          benefits?: string;
          locations?: Array<{ city?: string; region?: string; state?: string; country?: string }>;
          location?: string | { city?: string; region?: string; state?: string; country?: string };
          city?: string;
          state?: string;
          country?: string;
          telecommuting?: boolean;
          workplace_type?: string;
          employment_type?: string;
          published_on?: string;
          published?: boolean;
          active?: boolean;
          status?: string;
        }>;
      };
      const allJobs = payload.jobs ?? [];
      // Workable can repeat one shortcode for several offices. Merge those
      // variants into one row so the database unique key is never hit twice.
      const uniqueJobs = [...new Map(allJobs.map((job) => [job.shortcode, job])).values()];
      return uniqueJobs.flatMap((job): NormalizedJob[] => {
        if (
          job.published === false || job.active === false ||
          /^(?:closed|archived|draft|unpublished)$/i.test(job.status ?? "")
        ) return [];
        const variants = allJobs.filter((candidate) => candidate.shortcode === job.shortcode);
        const places = variants.flatMap((variant) => variant.locations?.length
          ? variant.locations.map(locationLabel)
          : [typeof variant.location === "string"
            ? variant.location
            : locationLabel(variant.location ?? {
              city: variant.city,
              state: variant.state,
              country: variant.country,
            })]);
        const location = uniqueStrings(places).join(" · ") || "España";
        const remote = job.telecommuting === true || /remote/i.test(job.workplace_type ?? "");
        const market = boardMarket(location, remote, true);
        if (!market) return [];
        const description = plainText(
          [job.description, job.requirements, job.benefits].filter(Boolean).join("\n"),
        );
        const publicUrl = `https://apply.workable.com/j/${encodeURIComponent(job.shortcode)}`;
        return [{
          source: "Empresa",
          external_id: `workable:${board.token.toLowerCase()}:${job.shortcode}`,
          company: board.company,
          title: job.title,
          summary: description.slice(0, 500),
          description,
          location,
          work_mode: remote
            ? "Remoto"
            : /hybrid/i.test(job.workplace_type ?? "")
            ? "Híbrido"
            : "Presencial",
          salary_min: null,
          salary_max: null,
          contract_type: job.employment_type ?? null,
          seniority: inferredSeniority(job.title, job.employment_type ?? ""),
          industry: null,
          apply_mode: "external",
          status: "active",
          published_at: job.published_on ?? null,
          metadata: {
            source_url: publicUrl,
            canonical_apply_url: `${publicUrl}/apply`,
            requirements: requirementLines(description),
            nice_to_have: [],
            easy_apply: false,
            apply_provider: "external",
            verified_source: "workable_public_account_feed",
            official_company_board: true,
            top_company: true,
            feed_priority: 90,
            job_board: board.token,
            market_country: market,
            ...boardFlag(board),
          },
          target: {
            mode: "external",
            apply_url: `${publicUrl}/apply`,
            provider: null,
            metadata: { site: board.token },
          },
        }];
      });
    }),
  );
  return results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
}

async function getOnBoardJobs(): Promise<NormalizedJob[]> {
  const pages = Math.min(
    5,
    Math.max(1, Number(Deno.env.get("GETONBOARD_PAGES") || 3)),
  );
  const jobs: NormalizedJob[] = [];

  for (let page = 1; page <= pages; page += 1) {
    const url = new URL("https://www.getonbrd.com/api/v0/search/jobs");
    url.searchParams.set("featured", "false");
    url.searchParams.set(
      "expand",
      JSON.stringify([
        "company",
        "seniority",
        "modality",
        "location_cities",
        "tags",
      ]),
    );
    url.searchParams.set("lang", "es");
    url.searchParams.set("page", String(page));
    url.searchParams.set("per_page", "120");

    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Landeo job importer",
      },
    });
    if (!response.ok) {
      if (jobs.length) break;
      throw new Error(
        `Get on Board página ${page} respondió ${response.status}`,
      );
    }

    const payload = (await response.json()) as {
      data?: Array<{
        id: string;
        attributes?: {
          title?: string;
          description?: string;
          projects?: string;
          functions?: string;
          benefits?: string;
          desirable?: string;
          remote?: boolean;
          remote_modality?: string;
          remote_zone?: string | null;
          countries?: string[];
          category_name?: string;
          perks?: string[];
          min_salary?: number | null;
          max_salary?: number | null;
          published_at?: number;
          applications_count?: number;
          location_cities?: {
            data?: Array<{ attributes?: { name?: string; country?: string } }>;
          };
          modality?: { data?: { attributes?: { name?: string } } };
          seniority?: { data?: { attributes?: { name?: string } } };
          tags?: { data?: Array<{ attributes?: { name?: string } }> };
          company?: {
            data?: {
              attributes?: { name?: string; logo?: string; country?: string };
            };
          };
        };
        links?: { public_url?: string };
      }>;
      meta?: { total_pages?: number };
    };

    for (const job of payload.data ?? []) {
      const attributes = job.attributes ?? {};
      const company = attributes.company?.data?.attributes;
      const cities = attributes.location_cities?.data ?? [];
      const countries = attributes.countries ?? [];
      const locationParts = cities
        .map((city) => city.attributes?.name)
        .filter((name): name is string => Boolean(name));
      const location = locationParts.length
        ? locationParts.join(", ")
        : attributes.remote_zone || countries.join(", ") || "Latinoamérica";
      const market = targetMarket(`${location} ${countries.join(" ")}`);
      if (!market) continue;

      const sections = [
        attributes.description,
        attributes.projects,
        attributes.functions,
        attributes.benefits,
        attributes.desirable,
      ].filter((value): value is string => Boolean(value));
      const description = plainText(sections.join("\n"));
      const applyUrl = job.links?.public_url ?? null;
      const remoteModality = attributes.remote_modality ?? "";
      const workMode: NormalizedJob["work_mode"] =
        attributes.remote || /fully_remote|remote_local/i.test(remoteModality)
          ? "Remoto"
          : /hybrid|temporarily_remote/i.test(remoteModality)
          ? "Híbrido"
          : "Presencial";
      const tags = (attributes.tags?.data ?? [])
        .map((tag) => tag.attributes?.name)
        .filter((name): name is string => Boolean(name));

      jobs.push({
        source: "Empresa",
        external_id: `getonboard:${job.id}`,
        company: company?.name || "Empresa en Get on Board",
        title: attributes.title || "Oferta de empleo",
        summary: description.slice(0, 500),
        description,
        location,
        work_mode: workMode,
        salary_min: typeof attributes.min_salary === "number"
          ? Math.round(attributes.min_salary)
          : null,
        salary_max: typeof attributes.max_salary === "number"
          ? Math.round(attributes.max_salary)
          : null,
        contract_type: attributes.modality?.data?.attributes?.name ?? null,
        seniority: attributes.seniority?.data?.attributes?.name ?? null,
        industry: attributes.category_name ?? null,
        apply_mode: "external",
        status: "active",
        published_at: typeof attributes.published_at === "number"
          ? new Date(attributes.published_at * 1_000).toISOString()
          : null,
        metadata: {
          source_url: applyUrl,
          canonical_apply_url: applyUrl,
          requirements: [],
          nice_to_have: tags,
          perks: attributes.perks ?? [],
          applicants: attributes.applications_count ?? 0,
          company_logo_url: company?.logo ?? null,
          logo_color: "#6039D4",
          easy_apply: false,
          apply_provider: "external",
          verified_source: "getonboard_public_api",
          salary_currency: "USD",
          salary_interval: "month",
          salary_source: attributes.min_salary || attributes.max_salary
            ? "employer"
            : null,
          market_country: market,
        },
        target: {
          mode: "external",
          apply_url: applyUrl,
          provider: null,
          metadata: { source: "getonboard_public_api", market_country: market },
        },
      });
    }

    if (page >= (payload.meta?.total_pages ?? page)) break;
  }

  if (!jobs.length) {
    throw new Error(
      "Get on Board no devolvió ofertas para los mercados compatibles",
    );
  }
  return jobs;
}

function browserProvider(value: string | null) {
  if (!value) return null;
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    if (
      hostname === "greenhouse.io" ||
      hostname.endsWith(".greenhouse.io") ||
      hostname === "greenhouse.com" ||
      hostname.endsWith(".greenhouse.com")
    ) {
      return "greenhouse" as const;
    }
    if (hostname === "lever.co" || hostname.endsWith(".lever.co")) {
      return "lever" as const;
    }
  } catch {
    return null;
  }
  return null;
}

async function infoJobsJobs(): Promise<NormalizedJob[]> {
  const clientId = required("INFOJOBS_CLIENT_ID");
  const clientSecret = required("INFOJOBS_CLIENT_SECRET");
  const authorization = `Basic ${btoa(`${clientId}:${clientSecret}`)}`;
  const response = await fetch(
    "https://api.infojobs.net/api/9/offer?country=espana&sinceDate=_7_DAYS&order=updated-desc&maxResults=30",
    { headers: { Authorization: authorization, Accept: "application/json" } },
  );
  if (!response.ok) throw new Error(`InfoJobs respondió ${response.status}`);
  const payload = (await response.json()) as {
    offers?: Array<Record<string, unknown>>;
  };

  return Promise.all(
    (payload.offers ?? []).map(async (offer) => {
      const id = String(offer.id);
      const detailResponse = await fetch(
        `https://api.infojobs.net/api/7/offer/${encodeURIComponent(id)}`,
        {
          headers: { Authorization: authorization, Accept: "application/json" },
        },
      );
      const detail = detailResponse.ok
        ? ((await detailResponse.json()) as Record<string, unknown>)
        : offer;
      const author = (detail.author ?? offer.author ?? {}) as Record<
        string,
        unknown
      >;
      const externalUrl =
        typeof detail.externalUrlForm === "string" && detail.externalUrlForm
          ? detail.externalUrlForm
          : null;
      const link = typeof detail.link === "string"
        ? detail.link
        : typeof offer.link === "string"
        ? offer.link
        : null;
      const city = String(detail.city ?? offer.city ?? "España");
      const province = dictionaryValue(detail.province ?? offer.province);
      const description = String(
        detail.description ?? detail.minRequirements ?? offer.title ?? "",
      );
      const applicationQuestions: Array<Record<string, unknown>> = [];
      if (detail.hasKillerQuestions) {
        const questionsResponse = await fetch(
          `https://api.infojobs.net/api/1/offer/${
            encodeURIComponent(
              id,
            )
          }/killerquestion`,
          {
            headers: {
              Authorization: authorization,
              Accept: "application/json",
            },
          },
        );
        if (questionsResponse.ok) {
          const rawQuestions = (await questionsResponse.json()) as
            | Array<{
              id: number;
              question: string;
              answers?: Array<{ id: number; answer: string }>;
            }>
            | {
              killerQuestions?: Array<{
                id: number;
                question: string;
                answers?: Array<{ id: number; answer: string }>;
              }>;
            };
          const questions = Array.isArray(rawQuestions)
            ? rawQuestions
            : (rawQuestions.killerQuestions ?? []);
          for (const question of questions) {
            applicationQuestions.push({
              id: String(question.id),
              label: question.question,
              kind: "choice",
              options: (question.answers ?? []).map((answer) => ({
                id: String(answer.id),
                label: answer.answer,
              })),
            });
          }
        }
      }
      if (detail.hasOpenQuestions) {
        const questionsResponse = await fetch(
          `https://api.infojobs.net/api/1/offer/${
            encodeURIComponent(
              id,
            )
          }/openquestion`,
          {
            headers: {
              Authorization: authorization,
              Accept: "application/json",
            },
          },
        );
        if (questionsResponse.ok) {
          const rawQuestions = (await questionsResponse.json()) as
            | Array<{ id: number; question: string }>
            | { openQuestions?: Array<{ id: number; question: string }> };
          const questions = Array.isArray(rawQuestions)
            ? rawQuestions
            : (rawQuestions.openQuestions ?? []);
          for (const question of questions) {
            applicationQuestions.push({
              id: String(question.id),
              label: question.question,
              kind: "text",
            });
          }
        }
      }

      return {
        source: "InfoJobs",
        external_id: id,
        company: String(author.name ?? author.value ?? "Empresa en InfoJobs"),
        title: String(detail.title ?? offer.title ?? "Oferta de empleo"),
        summary: description.slice(0, 500),
        description,
        location: province && !city.includes(province)
          ? `${city}, ${province}`
          : city,
        work_mode: inferMode(detail.teleworking ?? offer.teleworking),
        salary_min: numericValue(detail.salaryMin ?? offer.salaryMin),
        salary_max: numericValue(detail.salaryMax ?? offer.salaryMax),
        contract_type: dictionaryValue(
          detail.contractType ?? offer.contractType,
        ),
        seniority: dictionaryValue(detail.experienceMin ?? offer.experienceMin),
        industry: dictionaryValue(detail.category ?? offer.category),
        apply_mode: externalUrl
          ? "external"
          : applicationQuestions.length
          ? "questions"
          : "direct",
        status: "active",
        published_at: String(
          detail.creationDate ?? offer.published ?? offer.updated ?? "",
        ) || null,
        metadata: {
          applicants: Number(detail.applications ?? offer.applications ?? 0),
          source_url: link,
          requirements: [],
          nice_to_have: [],
          application_questions: applicationQuestions,
          logo_color: "#EF4136",
          easy_apply: !externalUrl,
          apply_provider: externalUrl ? "external" : "infojobs",
          market_country: "ES",
        },
        target: {
          mode: externalUrl ? "external" : "infojobs",
          apply_url: externalUrl ?? link,
          provider: externalUrl ? null : "infojobs",
          metadata: {},
        },
      };
    }),
  );
}

// Per-run Adzuna options (set from the request body). Defaults keep the old
// behaviour: every market, no category filter, ADZUNA_PAGES pages.
const adzunaOptions: {
  markets: string[] | null;
  categories: string[] | null;
  pages: number | null;
} = { markets: null, categories: null, pages: null };

// Adzuna ads usually stay open 30-60 days. Anything older than this that the
// API no longer returns is treated as expired (their links answer 410).
const ADZUNA_MAX_AGE_DAYS = 45;

async function closeExpiredAdzuna(supabase: any): Promise<number> {
  const cutoff = new Date(Date.now() - ADZUNA_MAX_AGE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase.from("jobs").update({ status: "closed" })
    .eq("source", "Adzuna").eq("status", "active").lt("published_at", cutoff).select("id");
  if (error) throw error;
  return data?.length ?? 0;
}

async function adzunaJobs(): Promise<NormalizedJob[]> {
  const appId = required("ADZUNA_APP_ID");
  const appKey = required("ADZUNA_APP_KEY");
  const pages = Math.min(
    6,
    Math.max(1, Number(adzunaOptions.pages ?? (Deno.env.get("ADZUNA_PAGES") || 2))),
  );
  const markets = [
    { endpoint: "es", code: "ES", currency: "EUR", defaultLocation: "España" },
    {
      endpoint: "us",
      code: "US",
      currency: "USD",
      defaultLocation: "United States",
    },
    {
      endpoint: "gb",
      code: "GB",
      currency: "GBP",
      defaultLocation: "United Kingdom",
    },
    { endpoint: "mx", code: "MX", currency: "MXN", defaultLocation: "México" },
    { endpoint: "br", code: "BR", currency: "BRL", defaultLocation: "Brasil" },
    {
      endpoint: "au",
      code: "AU",
      currency: "AUD",
      defaultLocation: "Australia",
    },
    { endpoint: "at", code: "AT", currency: "EUR", defaultLocation: "Austria" },
    { endpoint: "ca", code: "CA", currency: "CAD", defaultLocation: "Canada" },
    { endpoint: "de", code: "DE", currency: "EUR", defaultLocation: "Germany" },
    { endpoint: "fr", code: "FR", currency: "EUR", defaultLocation: "France" },
    { endpoint: "in", code: "IN", currency: "INR", defaultLocation: "India" },
    { endpoint: "it", code: "IT", currency: "EUR", defaultLocation: "Italy" },
    {
      endpoint: "nl",
      code: "NL",
      currency: "EUR",
      defaultLocation: "Netherlands",
    },
    {
      endpoint: "nz",
      code: "NZ",
      currency: "NZD",
      defaultLocation: "New Zealand",
    },
    { endpoint: "pl", code: "PL", currency: "PLN", defaultLocation: "Poland" },
    {
      endpoint: "sg",
      code: "SG",
      currency: "SGD",
      defaultLocation: "Singapore",
    },
    {
      endpoint: "za",
      code: "ZA",
      currency: "ZAR",
      defaultLocation: "South Africa",
    },
  ] as const;

  const selectedMarkets = adzunaOptions.markets
    ? markets.filter((market) => adzunaOptions.markets!.includes(market.endpoint))
    : markets;
  const marketResults = await Promise.allSettled(
    selectedMarkets.map(async (market) => {
      const payloads: Array<{ results?: Array<Record<string, unknown>> }> = [];
      let requestCount = 0;
      for (const category of adzunaOptions.categories ?? [null]) {
      for (let index = 0; index < pages; index += 1) {
        if (requestCount++) await new Promise((resolve) => setTimeout(resolve, 900));
        const url = new URL(
          `https://api.adzuna.com/v1/api/jobs/${market.endpoint}/search/${
            index + 1
          }`,
        );
        url.searchParams.set("app_id", appId);
        url.searchParams.set("app_key", appKey);
        url.searchParams.set("results_per_page", "50");
        url.searchParams.set("sort_by", "date");
        url.searchParams.set("content-type", "application/json");
        if (category) url.searchParams.set("category", category);
        let response: Response | null = null;
        for (let attempt = 0; attempt < 3; attempt += 1) {
          response = await fetch(url, {
            headers: { Accept: "application/json" },
          });
          if (response.status !== 429) break;
          const retryAfter = Number(response.headers.get("retry-after"));
          await response.body?.cancel();
          await new Promise((resolve) =>
            setTimeout(
              resolve,
              Number.isFinite(retryAfter) && retryAfter > 0
                ? retryAfter * 1000
                : 1_500 * (attempt + 1),
            )
          );
        }
        if (!response?.ok) {
          if (payloads.length) break;
          throw new Error(
            `Adzuna ${market.code} página ${index + 1} respondió ${
              response?.status ?? "sin respuesta"
            }`,
          );
        }
        payloads.push(
          (await response.json()) as {
            results?: Array<Record<string, unknown>>;
          },
        );
      }
      }
      const uniqueOffers = [
        ...new Map(
          payloads
            .flatMap((payload) => payload.results ?? [])
            .map((offer) => [String(offer.id), offer]),
        ).values(),
      ];
      return await mapWithConcurrency(
        uniqueOffers,
        6,
        async (offer): Promise<NormalizedJob> => {
          const company = (offer.company ?? {}) as Record<string, unknown>;
          const location = (offer.location ?? {}) as Record<string, unknown>;
          const category = (offer.category ?? {}) as Record<string, unknown>;
          const description = String(offer.description ?? "");
          const sourceUrl = typeof offer.redirect_url === "string"
            ? offer.redirect_url
            : null;
          const applyUrl = sourceUrl;
          const provider = null;
          return {
            source: "Adzuna",
            external_id: market.code === "ES"
              ? String(offer.id)
              : `${market.endpoint}:${String(offer.id)}`,
            company: String(company.display_name ?? "Empresa"),
            title: String(offer.title ?? "Oferta de empleo"),
            summary: description.slice(0, 500),
            description,
            location: String(location.display_name ?? market.defaultLocation),
            work_mode: /remote|remoto|teletrabajo/i.test(
                `${offer.title} ${description}`,
              )
              ? "Remoto"
              : "Presencial",
            salary_min: typeof offer.salary_min === "number"
              ? Math.round(offer.salary_min)
              : null,
            salary_max: typeof offer.salary_max === "number"
              ? Math.round(offer.salary_max)
              : null,
            contract_type: typeof offer.contract_type === "string"
              ? offer.contract_type
              : null,
            seniority: null,
            industry: typeof category.label === "string"
              ? category.label
              : null,
            apply_mode: provider ? "direct" : "external",
            status: "active",
            published_at: typeof offer.created === "string"
              ? offer.created
              : null,
            metadata: {
              source_url: sourceUrl,
              canonical_apply_url: applyUrl,
              requirements: [],
              nice_to_have: [],
              logo_color: "#1778F2",
              easy_apply: Boolean(provider),
              apply_provider: provider ?? "external",
              salary_currency: market.currency,
              salary_interval: "year",
              salary_source: offer.salary_is_predicted
                ? "adzuna_estimate"
                : offer.salary_min || offer.salary_max
                ? "employer"
                : null,
              market_country: market.code,
            },
            target: {
              mode: provider ? "browser" : "external",
              apply_url: applyUrl,
              provider,
              metadata: { source_url: sourceUrl, market_country: market.code },
            },
          };
        },
      );
    }),
  );

  const jobs = marketResults.flatMap((result) =>
    result.status === "fulfilled" ? result.value : []
  );
  if (!jobs.length) {
    throw new Error("Adzuna no devolvió ofertas para ningún mercado");
  }
  return jobs;
}

// One page of ReliefWeb. Pages are small and only the needed fields are requested: asking for 1,000 full
// jobs at once exceeded the Edge Function resource limit (WORKER_RESOURCE_LIMIT, HTTP 546).
const RELIEFWEB_PAGE = 100;
async function reliefWebPage(offset: number): Promise<{ count: number; jobs: NormalizedJob[] }> {
  const appName = required("RELIEFWEB_APP_NAME");
  const url = new URL("https://api.reliefweb.int/v2/jobs");
  url.searchParams.set("appname", appName);
  url.searchParams.set("limit", String(RELIEFWEB_PAGE));
  url.searchParams.set("offset", String(offset));
  url.searchParams.set("preset", "latest");
  url.searchParams.set("profile", "list");
  for (const field of ["title", "body-html", "how_to_apply-html", "url", "status", "date", "source", "country", "city", "type", "career_categories", "experience"]) {
    url.searchParams.append("fields[include][]", field);
  }
  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "Landeo/1.0" },
  });
  if (!response.ok) {
    throw new Error(`ReliefWeb respondió ${response.status}`);
  }
  const payload = (await response.json()) as {
    data?: Array<{
      id: number | string;
      fields?: {
        title?: string;
        body?: string;
        "body-html"?: string;
        how_to_apply?: string;
        "how_to_apply-html"?: string;
        url?: string;
        url_alias?: string;
        status?: string;
        date?: {
          created?: string;
          changed?: string;
          closing?: string;
        };
        closing_date?: string;
        source?: Array<{
          name?: string;
          longname?: string;
          homepage?: string;
        }>;
        country?: Array<{ name?: string; iso3?: string; primary?: boolean }>;
        city?: Array<{ name?: string }>;
        type?: Array<{ name?: string }> | { name?: string };
        career_categories?: Array<{ name?: string }>;
        experience?: Array<{ name?: string }> | { name?: string };
      };
    }>;
  };

  const jobs = (payload.data ?? []).flatMap((entry): NormalizedJob[] => {
    const fields = entry.fields ?? {};
    const source = fields.source?.[0];
    const sourceUrl = fields.url || fields.url_alias ||
      `https://reliefweb.int/job/${entry.id}`;
    if (!/^https:\/\//i.test(sourceUrl)) return [];
    const rawDescription = fields["body-html"] || fields.body || "";
    const description = plainText(rawDescription);
    const rawInstructions = fields["how_to_apply-html"] ||
      fields.how_to_apply || "";
    const instructions = plainText(rawInstructions);
    const emailCandidate = applicationEmailFromInstructions(rawInstructions);
    const rules = emailApplicationRules(rawInstructions);
    const automaticEmail = Boolean(
      emailCandidate && !rules.asksForOnlineForm &&
        !rules.manualDocuments.length,
    );
    const countries = fields.country ?? [];
    const cities = fields.city ?? [];
    const location = uniqueStrings([
      ...cities.map((city) => city.name ?? ""),
      ...countries.map((country) => country.name ?? ""),
    ]).join(", ") || "Internacional";
    const market = targetMarket(location) ||
      (/remote|home.?based|worldwide|international/i.test(
          `${fields.title ?? ""} ${description}`,
        )
        ? "REMOTE"
        : null);
    const types = Array.isArray(fields.type)
      ? fields.type
      : fields.type
      ? [fields.type]
      : [];
    const experiences = Array.isArray(fields.experience)
      ? fields.experience
      : fields.experience
      ? [fields.experience]
      : [];
    const categories = fields.career_categories ?? [];
    const company = source?.longname || source?.name ||
      "Organización humanitaria";
    const domain = domainFromUrl(source?.homepage);
    const workMode: NormalizedJob["work_mode"] =
      /remote|home.?based|telework|teletrabajo|remoto/i.test(
          `${fields.title ?? ""} ${location} ${description}`,
        )
        ? "Remoto"
        : /hybrid|híbrido|hibrido/i.test(description)
        ? "Híbrido"
        : "Presencial";

    // This source exists for its application emails: offers without one are not stored.
    if (!automaticEmail) return [];
    return [{
      source: "ReliefWeb",
      external_id: `reliefweb:${entry.id}`,
      company,
      title: fields.title || "Oferta de empleo",
      summary: description.slice(0, 500),
      description,
      location,
      work_mode: workMode,
      salary_min: null,
      salary_max: null,
      contract_type: types.map((type) =>
        type.name
      ).filter(Boolean).join(", ") ||
        null,
      seniority: experiences.map((experience) =>
        experience.name
      ).filter(Boolean).join(", ") ||
        null,
      industry: categories.map((category) =>
        category.name
      ).filter(Boolean).join(", ") ||
        "Humanitario y cooperación",
      apply_mode: automaticEmail ? "direct" : "external",
      status: "active",
      published_at: fields.date?.created ?? fields.date?.changed ?? null,
      metadata: {
        source_url: sourceUrl,
        canonical_apply_url: sourceUrl,
        requirements: requirementLines(rawDescription),
        nice_to_have: categories.map((category) =>
          category.name
        ).filter(Boolean),
        company_domain: domain,
        logo_color: "#147A68",
        easy_apply: automaticEmail,
        apply_provider: automaticEmail ? "email" : "external",
        verified_source: "reliefweb_public_api",
        verified_at: new Date().toISOString(),
        closing_date: fields.date?.closing ?? fields.closing_date ?? null,
        market_country: market,
      },
      target: {
        mode: automaticEmail ? "email" : "external",
        apply_email: automaticEmail ? emailCandidate?.email ?? null : null,
        apply_url: sourceUrl,
        provider: null,
        metadata: {
          source: "reliefweb_public_api",
          market_country: market,
          application_instructions: instructions,
          email_evidence: emailCandidate?.context ?? null,
          email_confidence_score: emailCandidate?.score ?? 0,
          required_documents: rules.requiredDocuments,
          email_subject: rules.subject,
          discovered_urls: rules.urls,
          rejected_manual_documents: rules.manualDocuments,
          requires_online_form: rules.asksForOnlineForm,
        },
        email_authorized: automaticEmail,
        email_authorized_at: automaticEmail ? new Date().toISOString() : null,
        email_source_url: automaticEmail ? sourceUrl : null,
      },
    }];
  });
  return { count: (payload.data ?? []).length, jobs };
}

async function reliefWebJobs(): Promise<NormalizedJob[]> {
  const all: NormalizedJob[] = [];
  for (let page = 0; page < 5; page += 1) {
    const { count, jobs } = await reliefWebPage(page * RELIEFWEB_PAGE);
    all.push(...jobs);
    if (count < RELIEFWEB_PAGE) break;
  }
  return all;
}

async function remotiveJobs(): Promise<NormalizedJob[]> {
  const response = await fetch("https://remotive.com/api/remote-jobs", {
    headers: { Accept: "application/json", "User-Agent": "Landeo/1.0" },
  });
  if (!response.ok) {
    throw new Error(`Remotive respondió ${response.status}`);
  }
  const payload = (await response.json()) as {
    jobs?: Array<{
      id: number;
      url: string;
      title: string;
      company_name: string;
      category?: string;
      job_type?: string;
      publication_date?: string;
      candidate_required_location?: string;
      salary?: string;
      description?: string;
    }>;
  };
  return (payload.jobs ?? []).map((job): NormalizedJob => {
    const location = job.candidate_required_location || "Worldwide";
    const market = /worldwide|anywhere|global|europe|emea/i.test(location)
      ? "REMOTE"
      : targetMarket(location) || "REMOTE";
    const description = plainText(job.description ?? "");
    return {
      source: "Remotive",
      external_id: `remotive:${job.id}`,
      company: job.company_name || "Company",
      title: job.title || "Remote role",
      summary: description.slice(0, 500),
      description,
      location,
      work_mode: "Remoto",
      salary_min: null,
      salary_max: null,
      contract_type: job.job_type ?? null,
      seniority: null,
      industry: job.category ?? null,
      apply_mode: "external",
      status: "active",
      published_at: job.publication_date ?? null,
      metadata: {
        source_url: job.url,
        canonical_apply_url: job.url,
        requirements: [],
        nice_to_have: [],
        salary_text: job.salary || null,
        easy_apply: false,
        apply_provider: "external",
        verified_source: "remotive_public_api",
        market_country: market,
      },
      target: {
        mode: "external",
        apply_url: job.url,
        provider: null,
        metadata: { source_url: job.url, market_country: market },
      },
    };
  });
}

// Remote jobs open to Latin America or to candidates anywhere, from Jobicy's
// public API (attribution: every offer links back to its Jobicy page).
async function jobicyJobs(): Promise<NormalizedJob[]> {
  const industries = [
    "marketing", "business", "supporting", "hr", "management", "accounting-finance",
    "admin-support", "copywriting", "design-multimedia", "seller", "data-science",
  ];
  const queries: Array<[string, string | null]> = [
    ["latam", null], ...industries.map((industry): [string, string | null] => ["latam", industry]), ["latam", "dev"],
    ["anywhere", null], ...industries.map((industry): [string, string | null] => ["anywhere", industry]),
  ];
  type JobicyJob = {
    id: number | string; url: string; jobTitle: string; companyName?: string;
    jobIndustry?: string[] | string; jobType?: string[] | string; jobGeo?: string; jobLevel?: string;
    jobExcerpt?: string; jobDescription?: string; pubDate?: string;
    salaryMin?: number | string | null; salaryMax?: number | string | null; salaryCurrency?: string | null;
  };
  const offers = new Map<string, JobicyJob>();
  let failures = 0;
  for (const [geo, industry] of queries) {
    const url = new URL("https://jobicy.com/api/v2/remote-jobs");
    url.searchParams.set("count", "100");
    url.searchParams.set("geo", geo);
    if (industry) url.searchParams.set("industry", industry);
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "Landeo job importer" },
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) throw new Error(`Jobicy respondió ${response.status}`);
      const payload = (await response.json()) as { jobs?: JobicyJob[] };
      for (const job of payload.jobs ?? []) offers.set(String(job.id), job);
    } catch (error) {
      failures += 1;
      console.error("jobicy", geo, industry, error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  if (!offers.size) throw new Error(`Jobicy no devolvió ofertas (${failures} consultas fallidas)`);
  const first = (value: string[] | string | undefined) =>
    (Array.isArray(value) ? value[0] : value)?.toString().trim() || null;
  const amount = (value: unknown) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? Math.round(number) : null;
  };
  return [...offers.values()].filter((job) => job.url && job.jobTitle).map((job): NormalizedJob => {
    const geo = job.jobGeo?.trim() || "Anywhere";
    const description = plainText(job.jobDescription ?? job.jobExcerpt ?? "");
    const currency = (job.salaryCurrency || "USD").toUpperCase();
    return {
      source: "Jobicy",
      external_id: `jobicy:${job.id}`,
      company: job.companyName || "Company",
      title: job.jobTitle,
      summary: plainText(job.jobExcerpt ?? description).slice(0, 500),
      description,
      location: `Remote, ${geo}`,
      work_mode: "Remoto",
      salary_min: amount(job.salaryMin),
      salary_max: amount(job.salaryMax),
      contract_type: first(job.jobType),
      seniority: job.jobLevel?.split(",")[0]?.trim() || null,
      industry: first(job.jobIndustry),
      apply_mode: "external",
      status: "active",
      published_at: job.pubDate ?? null,
      metadata: {
        source_url: job.url,
        canonical_apply_url: job.url,
        requirements: [],
        nice_to_have: [],
        easy_apply: false,
        apply_provider: "external",
        verified_source: "jobicy_public_api",
        market_country: "REMOTE",
        ...(amount(job.salaryMin) || amount(job.salaryMax)
          ? { salary_currency: currency, salary_interval: "year" }
          : {}),
      },
      target: {
        mode: "external",
        apply_url: job.url,
        provider: null,
        metadata: { source_url: job.url, market_country: "REMOTE" },
      },
    };
  });
}

// Statements run through PostgREST have an 8s limit. Right after the other
// cron shards the database can be briefly slow, so retry a timed-out
// statement a couple of times instead of dropping the whole shard.
async function retryOnStatementTimeout(
  run: () => PromiseLike<any>,
): Promise<any> {
  let result = await run();
  for (let attempt = 1; attempt <= 2 && /statement timeout/i.test(String(result.error?.message ?? "")); attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    result = await run();
  }
  return result;
}

// Every import used to rewrite every offer even when nothing had changed, which
// is what drained the database's Disk IO budget (the jobs table had ~45 updates
// per live row). Each offer now carries a fingerprint of its content and is
// only written when it is new, changed, or was closed.
async function contentHash(job: NormalizedJob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(job)));
  return [...new Uint8Array(digest)].slice(0, 12).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function saveJobs(supabase: any, jobs: NormalizedJob[]) {
  const stats = { seen: 0, written: 0 };
  if (!jobs.length) return { saved: 0, written: 0 };
  let saved = 0;
  const batchSize = 100;
  for (let start = 0; start < jobs.length; start += batchSize) {
    const batch = jobs.slice(start, start + batchSize);
    const existingRows: Array<{source:string;external_id:string;status:string|null;metadata:Record<string,unknown>|null}> = [];
    const bySource = new Map<string, string[]>();
    for (const job of batch) {
      const ids = bySource.get(job.source) ?? [];
      ids.push(job.external_id);
      bySource.set(job.source, ids);
    }
    for (const [source, externalIds] of bySource) {
      const { data: current, error: currentError } = await retryOnStatementTimeout(() =>
        supabase.from("jobs")
          .select("source,external_id,status,metadata")
          .eq("source", source)
          .in("external_id", externalIds)
      );
      if (currentError) throw currentError;
      existingRows.push(...(current ?? []));
    }
    const existingByKey = new Map(existingRows.map((row) => [`${row.source}:${row.external_id}`, row]));
    const hashes = new Map<string, string>();
    for (const job of batch) hashes.set(`${job.source}:${job.external_id}`, await contentHash(job));
    const unchanged = (job: NormalizedJob) => {
      const key = `${job.source}:${job.external_id}`;
      const current = existingByKey.get(key);
      return Boolean(current && current.status === "active" && current.metadata?.content_hash === hashes.get(key));
    };
    const changedJobs = batch.filter((job) => !unchanged(job));
    stats.seen += batch.length;
    saved += batch.length - changedJobs.length;
    if (!changedJobs.length) continue;
    const rows = changedJobs.map(({ target: _target, ...job }) => {
      const key = `${job.source}:${job.external_id}`;
      const previous = existingByKey.get(key)?.metadata ?? {};
      const protectedEntries = Object.entries(previous).filter(([entry]) => entry.startsWith("company_office_") || entry.startsWith("company_address_"));
      return { ...job, metadata: { ...job.metadata, ...Object.fromEntries(protectedEntries), content_hash: hashes.get(key) } };
    });
    const { data, error } = await retryOnStatementTimeout(() =>
      supabase
        .from("jobs")
        .upsert(rows, {
          onConflict: "source,external_id",
        })
        .select("id,source,external_id")
    );
    if (error) throw error;
    const ids = new Map(
      (data ?? []).map(
        (row: { id: string; source: string; external_id: string }) => [
          `${row.source}:${row.external_id}`,
          row.id,
        ],
      ),
    );
    stats.written += changedJobs.length;
    const targets = changedJobs.flatMap((job) => {
      const jobId = ids.get(`${job.source}:${job.external_id}`);
      return jobId ? [{ job_id: jobId, ...job.target }] : [];
    });
    if (targets.length) {
      // Nunca sustituimos un canal de email que un administrador ya verificó
      // contra una fuente oficial. Las importaciones periódicas solo actualizan
      // los destinos no verificados procedentes de los job boards.
      const targetJobIds = targets.map((target) => target.job_id);
      const { data: protectedTargets, error: protectedTargetsError } =
        await supabase
          .from("job_application_targets")
          .select("job_id")
          .in("job_id", targetJobIds)
          .eq("mode", "email")
          .eq("email_authorized", true);
      if (protectedTargetsError) throw protectedTargetsError;
      const protectedJobIds = new Set(
        (protectedTargets ?? []).map(
          (target: { job_id: string }) => target.job_id,
        ),
      );
      const mutableTargets = targets.filter(
        (target) => !protectedJobIds.has(target.job_id),
      );
      if (!mutableTargets.length) continue;
      const { error: targetError } = await supabase
        .from("job_application_targets")
        .upsert(mutableTargets, { onConflict: "job_id" });
      if (targetError) throw targetError;
    }
    saved += data?.length ?? 0;
  }
  console.log("saveJobs", JSON.stringify(stats));
  return { saved, written: stats.written };
}

async function deactivateMissingGreenhouse(
  supabase: any,
  jobs: NormalizedJob[],
  selectedBoards: Set<string>,
) {
  const currentExternalIds = new Set(jobs.map((job) => job.external_id));
  const staleIds: string[] = [];
  const pageSize = 1000;
  for (let start = 0;; start += pageSize) {
    const { data, error } = await supabase
      .from("jobs")
      .select("id,external_id")
      .eq("source", "Greenhouse")
      .eq("status", "active")
      .range(start, start + pageSize - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      const board = String(row.external_id ?? "").split(":", 1)[0];
      if (
        selectedBoards.has(board) &&
        !currentExternalIds.has(row.external_id)
      ) staleIds.push(row.id);
    }
    if ((data?.length ?? 0) < pageSize) break;
  }
  for (let start = 0; start < staleIds.length; start += 200) {
    const { error } = await retryOnStatementTimeout(() =>
      supabase
        .from("jobs")
        .update({ status: "closed" })
        .in("id", staleIds.slice(start, start + 200))
    );
    if (error) throw error;
  }
  return staleIds.length;
}

function secureEqual(left: string, right: string) {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

Deno.serve(async (request) => {
  try {
    if (request.method !== "POST") {
      return json({ error: "Método no permitido" }, 405);
    }
    const importSecret = required("IMPORT_JOBS_SECRET");
    const bearerToken = request.headers
      .get("Authorization")
      ?.replace(/^Bearer\s+/i, "");
    const authorizedWithServiceRole = Boolean(bearerToken) &&
      secureEqual(bearerToken ?? "", required("SUPABASE_SERVICE_ROLE_KEY"));
    if (
      !secureEqual(request.headers.get("x-import-secret") ?? "", importSecret) &&
      !authorizedWithServiceRole
    ) {
      return json({ error: "No autorizado" }, 401);
    }

    const supabase = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
    );
    const { error: repairVerifiedEmailsError } = await supabase
      .from("job_application_targets")
      .update({ mode: "email", provider: null })
      .eq("email_authorized", true)
      .not("apply_email", "is", null)
      .neq("mode", "email");
    if (repairVerifiedEmailsError) throw repairVerifiedEmailsError;

    const payload = await request.json().catch(() => ({})) as {
      sources?: string[];
      boards?: string[];
      adzunaMarkets?: string[];
      adzunaCategories?: string[];
      adzunaPages?: number;
    };
    adzunaOptions.markets = Array.isArray(payload.adzunaMarkets)
      ? payload.adzunaMarkets.map((market) => String(market).toLowerCase()).filter((market) => /^[a-z]{2}$/.test(market))
      : null;
    adzunaOptions.categories = Array.isArray(payload.adzunaCategories)
      ? payload.adzunaCategories.map((category) => String(category).toLowerCase()).filter((category) => /^[a-z-]+-jobs$/.test(category))
      : null;
    if (adzunaOptions.categories && !adzunaOptions.categories.length) adzunaOptions.categories = null;
    adzunaOptions.pages = Number.isFinite(Number(payload.adzunaPages)) && Number(payload.adzunaPages) > 0
      ? Number(payload.adzunaPages)
      : null;
    const requestedSources = Array.isArray(payload.sources)
      ? new Set(payload.sources.map((source) => source.toLowerCase()))
      : null;
    // `boards` narrows Greenhouse, Lever and Ashby; a token must belong to one
    // of the requested sources (all three when `sources` is omitted).
    const requestedBoards = Array.isArray(payload.boards)
      ? new Set(payload.boards.map((board) => String(board).toLowerCase()))
      : null;
    const requestedGreenhouseBoards = requestedBoards;
    if (requestedBoards) {
      const boardSources: Array<[string, readonly Board[]]> = [
        ["greenhouse", [...greenhouseBoards, ...spainTopTechGreenhouseBoards]],
        ["lever", [...leverBoards, ...spainTopTechLeverBoards]],
        ["ashby", [...ashbyBoards, ...spainTopTechAshbyBoards]],
        ["smartrecruiters", spainTopTechSmartRecruitersBoards],
        ["workable", spainTopTechWorkableBoards],
      ];
      const knownBoards = new Set<string>(
        boardSources
          .filter(([name]) => !requestedSources || requestedSources.has(name))
          .flatMap(([, boards]) => boards.map((board) => board.token.toLowerCase())),
      );
      const unknownBoards = [...requestedBoards].filter(
        (board) => !knownBoards.has(board),
      );
      if (unknownBoards.length) {
        return json(
          {
            error: `Boards desconocidos: ${unknownBoards.join(", ")}`,
          },
          400,
        );
      }
    }
    const sourceTasks = [
      { name: "Adzuna", load: adzunaJobs },
      { name: "Get on Board", load: getOnBoardJobs },
      {
        name: "Greenhouse",
        load: () => greenhouseJobs(requestedGreenhouseBoards),
      },
      { name: "Lever", load: () => leverJobs(requestedBoards) },
      { name: "Remotive", load: remotiveJobs },
      { name: "Jobicy", load: jobicyJobs },
      { name: "HackerNews", load: () => hackerNewsJobs({ targetMarket, inferredSeniority }) as Promise<NormalizedJob[]> },
      { name: "Ashby", load: () => ashbyJobs(requestedBoards) },
      {
        name: "SmartRecruiters",
        load: () => smartRecruitersJobs(requestedBoards),
      },
      { name: "Workable", load: () => workableJobs(requestedBoards) },
    ];
    if (Deno.env.get("RELIEFWEB_APP_NAME")) {
      sourceTasks.unshift({ name: "ReliefWeb", load: reliefWebJobs });
    }
    if (
      Deno.env.get("INFOJOBS_CLIENT_ID") &&
      Deno.env.get("INFOJOBS_CLIENT_SECRET")
    ) {
      sourceTasks.unshift({ name: "InfoJobs", load: infoJobsJobs });
    }
    const selectedTasks = requestedSources
      ? sourceTasks.filter((source) =>
        requestedSources.has(source.name.toLowerCase())
      )
      : sourceTasks;
    if (!selectedTasks.length) {
      return json({ error: "No se reconoció ninguna fuente solicitada" }, 400);
    }
    const imported: Record<string, number> = {};
    const deactivated: Record<string, number> = {};
    const written: Record<string, number> = {};
    const errors: string[] = [];
    for (const source of selectedTasks) {
      try {
        const jobs = await source.load();
        const saved = await saveJobs(supabase, jobs);
        imported[source.name] = saved.saved;
        written[source.name] = saved.written;
        if (source.name === "Lever") {
          deactivated[source.name] = await closeMissingBoardJobs(supabase, "lever", jobs, leverLoadedBoards);
        }
        if (source.name === "Ashby") {
          deactivated[source.name] = await closeMissingBoardJobs(supabase, "ashby", jobs, ashbyLoadedBoards);
        }
        if (source.name === "SmartRecruiters") {
          const loadedBoards = new Set(
            jobs.map((job) => job.external_id.split(":")[1]).filter(Boolean),
          );
          deactivated[source.name] = await closeMissingBoardJobs(
            supabase,
            "smartrecruiters",
            jobs,
            loadedBoards,
          );
        }
        if (source.name === "Workable") {
          const loadedBoards = new Set(
            jobs.map((job) => job.external_id.split(":")[1]).filter(Boolean),
          );
          deactivated[source.name] = await closeMissingBoardJobs(
            supabase,
            "workable",
            jobs,
            loadedBoards,
          );
        }
        if (source.name === "Adzuna") {
          deactivated[source.name] = await closeExpiredAdzuna(supabase);
        }
        if (source.name === "Greenhouse") {
          const requested = requestedGreenhouseBoards ??
            new Set(greenhouseBoards.map((board) => board.token));
          deactivated[source.name] = await deactivateMissingGreenhouse(
            supabase,
            jobs,
            new Set([...requested].filter((token) => greenhouseLoadedBoards.has(token))),
          );
        }
      } catch (sourceError) {
        errors.push(`${source.name}: ${errorMessage(sourceError)}`);
      }
    }
    return json({ imported, written, deactivated, errors });
  } catch (error) {
    return json(
      {
        error: errorMessage(error),
      },
      500,
    );
  }
});
