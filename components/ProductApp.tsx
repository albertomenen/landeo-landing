"use client";
/* eslint-disable react-hooks/set-state-in-effect -- These effects hydrate authenticated Supabase state and subscribe to external auth/application updates. */

import { jobLanguage } from "../lib/job-language";
import Link from "./SafeLink";
import JobsLoading from "./JobsLoading";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import type { User } from "@supabase/supabase-js";
import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
} from "motion/react";
import { statusCopy, type Job } from "../lib/fixtures";
import { createSupabaseBrowserClient, getResilientSession } from "../lib/supabase/client";
import { citySearchTerms } from "../lib/job-location";
import {
  coverLetterReadiness,
  deleteCurrentAccount,
  hasWebPro,
  loadAutoApplyDashboard,
  loadApplications,
  loadJobs,
  forgetJobsCache,
  withTimeout,
  LoadTimeoutError,
  freeApplicationsLeft,
  freeApplicationsFor,
  loadProfile,
  loadSavedJobs,
  prepareCoverLetter,
  profileReadiness,
  recordSwipe,
  runAutoApplyNow,
  saveAutoApplySettings,
  saveProfile,
  startStripe,
  submitApplication,
  updateApplicationTracking,
  type ApplyOutcome,
  type AutoApplyDashboard,
  type AutoApplySettings,
  type CandidateProfile,
  type LiveApplication,
  type TrackingStage,
} from "../lib/landeo";
import { Brand } from "./Brand";
import { GuidedCoverLetter } from "./GuidedCoverLetter";
import { SupportChat } from "./SupportChat";
import { OnboardingIcon } from "./OnboardingIcon";
import { DashboardTour } from "./DashboardTour";
import { CheckoutTourDemoView } from "./CheckoutTourDemoView";
import { MarketingResultsView } from "./MarketingResultsView";
import { dashboardCopy, type DashboardLocale } from "../lib/dashboard-i18n";
import { marketingDemoApplications, marketingDemoJobs } from "../lib/marketing-demo";
import { applicationGuide, deliveryState, type DeliveryKey } from "../lib/application-guidance";
import { nextProfileForm, type ProfileFormValues } from "../lib/profile-form";
import { trackProductEvent } from "../lib/analytics";
import { regionalPlans } from "../lib/regional-pricing";
import { loadPriceRegion, usePriceRegionState } from "../lib/use-price-region";
import { rememberLocale } from "../lib/locale";
import { PAYWALL_EXPERIMENT, PAYWALL_EXPERIMENT_COOKIE, paywallVariant } from "../lib/paywall-experiment";

export type ProductView =
  | "jobs"
  | "auto-apply"
  | "applications"
  | "saved"
  | "notifications"
  | "profile"
  | "universal"
  | "cover-letter"
  | "results";
type ApplicationFlowState = {
  job: Job;
  phase: "preparing" | "review" | "no_letter" | "submitting" | "result" | "error";
  letter: string;
  outcome?: ApplyOutcome;
  usageStatus?: string | null;
  error?: string;
};
type IdentitySnapshot = {
  user: User | null;
  profile: CandidateProfile | null;
  pro: boolean;
  confirmed: boolean;
};
type PaywallContext = {
  source: "apply" | "application_error" | "free_limit";
  job: Pick<Job, "title" | "company" | "location" | "applyCapability">;
  /** Free applications the user had (free_limit only): 3, or 5 in the paywall A/B test. */
  freeLimit?: number;
};
const viewFromPath = (pathname: string): ProductView | null => {
  if (pathname === "/app/jobs") return "jobs";
  if (pathname === "/app/auto-apply") return "auto-apply";
  if (pathname === "/app/applications") return "applications";
  if (pathname === "/app/cover-letter") return "cover-letter";
  if (pathname === "/app/saved") return "saved";
  if (pathname === "/app/notifications") return "notifications";
  if (pathname === "/app/profile/universal") return "universal";
  if (pathname === "/app/profile") return "profile";
  return null;
};
const nav = [
  { id: "jobs", href: "/app/jobs", icon: "⌁", labelKey: "jobs" },
  { id: "auto-apply", href: "/app/auto-apply", icon: "⚡", labelKey: "autoApply" },
  {
    id: "applications",
    href: "/app/applications",
    icon: "↗",
    labelKey: "applications",
  },
  {
    id: "cover-letter",
    href: "/app/cover-letter",
    icon: "✦",
    labelKey: "coverLetter",
  },
  { id: "saved", href: "/app/saved", icon: "♡", labelKey: "saved" },
  {
    id: "notifications",
    href: "/app/notifications",
    icon: "◌",
    labelKey: "notifications",
  },
  { id: "profile", href: "/app/profile", icon: "◎", labelKey: "profile" },
] as const;
type UiIconName = (typeof nav)[number]["id"] | "pin" | "calendar" | "search" | "heart";
const uiIconPaths: Record<UiIconName, string[]> = {
  jobs: ["M4 8h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z", "M8.5 8V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2", "M3 13h18"],
  "auto-apply": ["M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z"],
  applications: ["M21 3 10.5 13.5", "M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"],
  "cover-letter": ["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z", "M14 3v5h5", "M9 13h6", "M9 17h4"],
  saved: ["M12 20s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 2.7C19.5 15.6 12 20 12 20Z"],
  heart: ["M12 20s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 2.7C19.5 15.6 12 20 12 20Z"],
  notifications: ["M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15.5 6 9Z", "M10.2 20.5a2 2 0 0 0 3.6 0"],
  profile: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z", "M4.5 20.5a7.5 7.5 0 0 1 15 0"],
  pin: ["M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11Z", "M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"],
  calendar: ["M5 5.5h14a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1Z", "M8 3.5v4", "M16 3.5v4", "M4 10h16"],
  search: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z", "m20 20-3.5-3.5"],
};
/** One drawn icon family for the dashboard: 24px grid, 1.75 stroke, round joins. */
function UiIcon({ name, filled = false }: { name: UiIconName; filled?: boolean }) {
  return (
    <svg className="ui-icon" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {uiIconPaths[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}
const mobileNavItems = nav.filter((item) => ["jobs", "auto-apply", "applications", "saved", "profile"].includes(item.id));
const capabilityIcon = { automatic: "✓", assisted: "↗", external: "↗" };
const matchReasonCopy: Record<DashboardLocale, Record<string, string>> = {
  es: {
    role: "El puesto encaja con el rol que buscas",
    skills: "Coincide con habilidades de tu perfil",
    remote: "Modalidad remota compatible",
    location: "Ubicación compatible con tu búsqueda",
    salary: "Dentro de tu rango salarial",
    experience: "Nivel de experiencia compatible",
    profile: "Estimación inicial; completa tu perfil para afinarla",
  },
  en: {
    role: "The role matches what you are looking for",
    skills: "Matches skills in your profile",
    remote: "Compatible remote setup",
    location: "Location matches your search",
    salary: "Within your salary range",
    experience: "Compatible experience level",
    profile: "Initial estimate; complete your profile to refine it",
  },
};
const dashboardViewMotion = {
  hidden: { opacity: 0, y: 6, scale: 0.997 },
  visible: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: -4, scale: 0.998 },
};
const jobCardMotion = {
  enter: { opacity: 0, y: 18, scale: 0.985 },
  center: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0 },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction < 0 ? -150 : 150,
    scale: 0.96,
    rotate: direction < 0 ? -2.5 : 2.5,
  }),
};
const actionButtonMotion = {
  rest: { y: 0, scale: 1 },
  hover: {
    y: -2,
    scale: 1.006,
    transition: { type: "spring", stiffness: 520, damping: 32 },
  },
  tap: { y: 0, scale: 0.975, transition: { duration: 0.08 } },
} as const;
const actionLabelMotion = {
  rest: { x: 0 },
  hover: { x: 2, transition: { type: "spring", stiffness: 500, damping: 28 } },
} as const;
const passIconMotion = {
  rest: { rotate: 0, scale: 1 },
  hover: { rotate: 90, scale: 1.1 },
  tap: { rotate: 70, scale: 0.88 },
} as const;
const saveIconMotion = {
  rest: { rotate: 0, scale: 1 },
  hover: { rotate: -7, scale: 1.16 },
  tap: { rotate: 0, scale: 0.82 },
} as const;
const applyIconMotion = {
  rest: { x: 0, scale: 1 },
  hover: { x: 4, scale: 1.08 },
  tap: { x: 7, scale: 0.9 },
} as const;
const localized = (locale: DashboardLocale, es: string, en: string) =>
  locale === "es" ? es : en;
const queryAliases: Array<{ match: RegExp; terms: RegExp }> = [
  { match: /marketing|mercadotecnia|comunicacion/i, terms: /marketing|growth|brand|content|communications?|demand generation|acquisition|lifecycle|seo/i },
  { match: /software|ingenier|developer|programador/i, terms: /software|engineer|engineering|developer|frontend|backend|fullstack|platform|devops/i },
  { match: /product|producto/i, terms: /product|product owner|product operations/i },
  { match: /design|disen|ux|ui/i, terms: /design|designer|ux|ui|research/i },
  { match: /sales|ventas|comercial/i, terms: /sales|account executive|business development|partnerships|revenue/i },
];
// Polls only while the tab is visible, and catches up as soon as it is shown
// again, so background tabs stop hitting Supabase every few seconds.
function useVisibleInterval(callback: () => void, ms: number, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (!document.hidden) callback();
    };
    const timer = window.setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [callback, ms, enabled]);
}

function matchesJobQuery(job: Job, query: string) {
  const value = query.trim();
  if (!value) return true;
  const haystack = `${job.title} ${job.company} ${job.industry} ${job.skills.join(" ")}`;
  if (haystack.toLowerCase().includes(value.toLowerCase())) return true;
  // People also search by place ("Ciudad de México", "Madrid"). Match the job
  // location too, including the usual spellings of a city.
  const location = (job.location ?? "").toLowerCase();
  if (location && [value, ...citySearchTerms(value)].some((term) => term && location.includes(term.toLowerCase()))) return true;
  return queryAliases.some((group) => group.match.test(value) && group.terms.test(haystack));
}
type EarlyCareerFilter = "all" | "internship" | "junior";
type IndustryFilter = "all" | "pharmaceuticals";
function jobCareerLevel(job: Job): Exclude<EarlyCareerFilter, "all"> | "experienced" {
  const value = `${job.title} ${job.seniority} ${job.contractType}`.toLowerCase();
  if (/internship|\bintern\b|práctic|practicante|beca|trainee|apprentice|working student|co-op|placement|stage\b/.test(value)) return "internship";
  if (/junior|jr\.?\b|entry.?level|graduate|new grad|associate|emerging talent/.test(value)) return "junior";
  return "experienced";
}
function matchesIndustry(job: Job, industry: IndustryFilter) {
  if (industry === "all") return true;
  const value = `${job.industry} ${job.title} ${String(job.metadata?.industry ?? "")}`;
  return /pharma|farmac|droguer|medicamento|biotech|life science/i.test(value);
}
const trackingStages: TrackingStage[] = [
  "applied",
  "screening",
  "interview",
  "offer",
  "closed",
];
const trackingLabel = (stage: TrackingStage, locale: DashboardLocale) =>
  ({
    applied: localized(locale, "Aplicada", "Applied"),
    screening: localized(locale, "En revisión", "Screening"),
    interview: localized(locale, "Entrevista", "Interview"),
    offer: localized(locale, "Oferta", "Offer"),
    closed: localized(locale, "Cerrada", "Closed"),
  })[stage];
const adzunaDomains: Record<string, string> = {
  AT: "https://www.adzuna.at",
  AU: "https://www.adzuna.com.au",
  BR: "https://www.adzuna.com.br",
  CA: "https://www.adzuna.ca",
  DE: "https://www.adzuna.de",
  ES: "https://www.adzuna.es",
  FR: "https://www.adzuna.fr",
  GB: "https://www.adzuna.co.uk",
  IN: "https://www.adzuna.in",
  IT: "https://www.adzuna.it",
  MX: "https://www.adzuna.com.mx",
  NL: "https://www.adzuna.nl",
  NZ: "https://www.adzuna.co.nz",
  PL: "https://www.adzuna.pl",
  SG: "https://www.adzuna.sg",
  US: "https://www.adzuna.com",
  ZA: "https://www.adzuna.co.za",
};

function initials(value: string) {
  return value
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
function money(job: Job, locale: DashboardLocale) {
  if (!job.salaryMin || !job.salaryMax)
    return dashboardCopy[locale].salaryUnavailable;
  const format = (value: number) =>
    new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-US", {
      style: "currency",
      currency: job.salaryCurrency,
      maximumFractionDigits: 0,
    }).format(value);
  const period=String(job.metadata?.salary_interval||"").toLowerCase();
  const suffix=/^(year|yearly|annual|annually|per-year-salary|anual)$/.test(period)?localized(locale,"/año","/year"):/^(month|monthly|per-month-salary|mensual)$/.test(period)?localized(locale,"/mes","/month"):/^(week|weekly|per-week-salary)$/.test(period)?localized(locale,"/semana","/week"):/^(hour|hourly|per-hour-wage)$/.test(period)?"/h":"";
  return `${format(job.salaryMin)}–${format(job.salaryMax)}${suffix}`;
}
function displayName(
  user: User | null,
  profile: CandidateProfile | null,
  locale: DashboardLocale = "es",
) {
  return (
    profile?.fullName ||
    String(
      user?.user_metadata?.full_name ??
        user?.email?.split("@")[0] ??
        localized(locale, "Tu perfil", "Your profile"),
    )
  );
}

function adzunaUrl(job: Job) {
  const market = String(
    job.market || job.metadata?.market_country || "",
  ).toUpperCase();
  return adzunaDomains[market] ?? "https://www.adzuna.com";
}

function sourceAttribution(job: Job, locale: DashboardLocale) {
  if (job.source?.toLowerCase() === "adzuna")
    return { label: "Jobs by Adzuna", href: adzunaUrl(job) };
  if (job.source?.toLowerCase() === "remotive")
    return {
      label: "Remotive",
      href:
        typeof job.metadata?.source_url === "string"
          ? job.metadata.source_url
          : "https://remotive.com/remote-jobs",
    };
  if (job.metadata?.top_company === true) {
    const href =
      typeof job.metadata?.canonical_apply_url === "string"
        ? job.metadata.canonical_apply_url
        : typeof job.metadata?.source_url === "string"
          ? job.metadata.source_url
          : "";
    if (href)
      return {
        label: localized(
          locale,
          `Oferta oficial · ${job.company}`,
          `Official listing · ${job.company}`,
        ),
        href,
      };
  }
  return null;
}

const confettiPieces = Array.from({ length: 34 }, (_, index) => {
  const x = -46 + ((index * 29) % 93);
  const spin = 240 + ((index * 83) % 520);
  return {
    x: `${x}vw`,
    midX: `${Math.round(x * 0.42)}vw`,
    lift: `-${15 + ((index * 17) % 22)}vh`,
    spin: `${spin}deg`,
    midSpin: `${Math.round(spin * 0.45)}deg`,
    delay: `${(index % 7) * 0.018}s`,
    duration: `${1.05 + (index % 6) * 0.08}s`,
  };
});

function ConfettiBurst() {
  return (
    <div className="confetti-burst" aria-hidden="true">
      {confettiPieces.map((piece, index) => (
        <i
          key={index}
          style={
            {
              "--confetti-x": piece.x,
              "--confetti-mid-x": piece.midX,
              "--confetti-lift": piece.lift,
              "--confetti-spin": piece.spin,
              "--confetti-mid-spin": piece.midSpin,
              "--confetti-delay": piece.delay,
              "--confetti-duration": piece.duration,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export default function ProductApp({
  view,
  demo = false,
  initialLocale,
  checkoutTour = false,
  paywallPreview = false,
}: {
  view: ProductView;
  demo?: boolean;
  initialLocale?: DashboardLocale;
  checkoutTour?: boolean;
  paywallPreview?: boolean;
}) {
  const [locale, setLocale] = useState<DashboardLocale>(initialLocale??"es");
  useEffect(() => { void loadPriceRegion(); }, []);
  const [activeView, setActiveView] = useState<ProductView>(view);
  const [mobileNav, setMobileNav] = useState(false);
  const [checkoutTourOpen, setCheckoutTourOpen] = useState(checkoutTour);
  const trackedCheckoutReturn = useRef(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [pro, setPro] = useState(false);
  const [identityLoading, setIdentityLoading] = useState(true);
  // Paywall A/B test: remember the arm in a cookie so Clarity and GA tag every
  // page and event with it (components/GoogleAnalytics.tsx).
  useEffect(() => {
    if (!user) return;
    const variant = paywallVariant(user.id, user.created_at);
    if (variant === "legacy") return;
    document.cookie = `${PAYWALL_EXPERIMENT_COOKIE}=${variant}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    const seenKey = `${PAYWALL_EXPERIMENT}:${user.id}`;
    if (window.sessionStorage.getItem(seenKey)) return;
    window.sessionStorage.setItem(seenKey, "1");
    trackProductEvent("paywall_ab_assigned", { paywall_variant: variant });
  }, [user]);
  const identityPromise = useRef<Promise<IdentitySnapshot> | null>(null);
  const refreshIdentity = useCallback((source = "dashboard") => {
    if (demo) {
      setIdentityLoading(false);
      return Promise.resolve({ user: null, profile: null, pro: true, confirmed: true });
    }
    if (identityPromise.current) return identityPromise.current;
    setIdentityLoading(true);
    const run = async (): Promise<IdentitySnapshot> => {
      const load = async () => {
        const session = await getResilientSession();
        if (!session?.user) return { user: null, profile: null, pro: false, confirmed: true } satisfies IdentitySnapshot;
        const [nextProfile, nextPro] = await Promise.all([loadProfile(session.user), hasWebPro(session.user)]);
        return { user: session.user, profile: nextProfile, pro: nextPro, confirmed: true } satisfies IdentitySnapshot;
      };
      try {
        let snapshot: IdentitySnapshot;
        try {
          snapshot = await load();
        } catch {
          await new Promise((resolve) => window.setTimeout(resolve, 700));
          snapshot = await load();
        }
        setUser(snapshot.user);
        setProfile(snapshot.profile);
        setPro(snapshot.pro);
        if (source === "after_stripe" && snapshot.user) {
          trackProductEvent("auth_session_recovered", { source });
        } else if (source === "after_stripe" && !snapshot.user) {
          trackProductEvent("auth_session_missing_after_stripe", { source });
        }
        return snapshot;
      } catch {
        trackProductEvent("auth_session_check_failed", { source });
        // Keep the last known identity. A temporary Supabase failure is not a
        // confirmed logout and must never send the user back to /login.
        return { user: null, profile: null, pro: false, confirmed: false };
      }
    };
    const pending = run().finally(() => {
      identityPromise.current = null;
      setIdentityLoading(false);
    });
    identityPromise.current = pending;
    return pending;
  }, [demo]);
  useEffect(() => {
    let stripeReturn = false;
    try {
      const raw = window.sessionStorage.getItem("landeo-stripe-return-pending") ?? window.localStorage.getItem("landeo-stripe-return-pending");
      const marker = raw ? JSON.parse(raw) as { at?: number } : null;
      stripeReturn = Boolean(marker?.at && Date.now() - marker.at < 2 * 60 * 60 * 1000);
    } catch { /* Optional recovery marker. */ }
    void refreshIdentity(stripeReturn ? "after_stripe" : "initial").then(snapshot=>{
      if(!stripeReturn||!snapshot.user)return;
      window.sessionStorage.removeItem("landeo-stripe-return-pending");
      window.localStorage.removeItem("landeo-stripe-return-pending");
    });
    if (demo) return;
    const { data } = createSupabaseBrowserClient().auth.onAuthStateChange(
      (event) => {
        if (event !== "INITIAL_SESSION") void refreshIdentity(`auth_${event.toLowerCase()}`);
      },
    );
    const refreshAfterExternalPage = (event: PageTransitionEvent) => {
      if (event.persisted) void refreshIdentity("page_restore");
    };
    window.addEventListener("pageshow", refreshAfterExternalPage);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("pageshow", refreshAfterExternalPage);
    };
  }, [refreshIdentity]);
  useEffect(() => {
    const stored = window.localStorage.getItem("landeo-locale");
    const nextLocale: DashboardLocale =
      initialLocale ?? (stored === "en" || stored === "es"
        ? stored
        : navigator.language.toLowerCase().startsWith("es")
          ? "es"
          : "en");
    setLocale(nextLocale);
    document.documentElement.lang = nextLocale;
  }, [initialLocale]);
  useEffect(() => setActiveView(view), [view]);
  useEffect(() => {
    if (!checkoutTour || demo || trackedCheckoutReturn.current) return;
    trackedCheckoutReturn.current = true;
    let plan = "unknown";
    try { plan = window.localStorage.getItem("landeo-selected-plan") || plan; } catch { /* Storage is optional. */ }
    trackProductEvent("stripe_checkout_returned", { plan });
  }, [checkoutTour, demo]);
  const checkoutGuide = useMemo(() => ({
    onStep(nextView: ProductView) {
      setActiveView(nextView);
      window.scrollTo(0, 0);
    },
    onFinish() {
      setCheckoutTourOpen(false);
      setActiveView("jobs");
      if (!demo) {
        const url = new URL(window.location.href);
        url.searchParams.delete("checkout");
        window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
      }
      window.scrollTo(0, 0);
      window.requestAnimationFrame(() => {
        Array.from(document.querySelectorAll<HTMLElement>('[data-checkout-nav="jobs"]'))
          .find(element => element.getBoundingClientRect().width > 0 && element.getBoundingClientRect().right > 0)
          ?.focus({preventScroll:true});
      });
    },
  }), [demo]);
  useEffect(() => {
    if (demo) return;
    trackProductEvent("dashboard_viewed", { view: activeView });
  }, [activeView, demo]);
  const [applicationTargetId, setApplicationTargetId] = useState<string | null>(null);
  useEffect(() => {
    setApplicationTargetId(new URLSearchParams(window.location.search).get("application"));
  }, []);
  useEffect(() => {
    const syncFromHistory = () => {
      const nextView = viewFromPath(window.location.pathname);
      if (nextView) setActiveView(nextView);
      setApplicationTargetId(new URLSearchParams(window.location.search).get("application"));
    };
    window.addEventListener("popstate", syncFromHistory);
    return () => window.removeEventListener("popstate", syncFromHistory);
  }, []);
  const navigateDashboard = (
    event: ReactMouseEvent<HTMLAnchorElement>,
    nextView: ProductView,
    href: string,
  ) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) return;
    event.preventDefault();
    setMobileNav(false);
    if (nextView === activeView) return;
    // The demo has a single URL; switch views in place.
    if (!demo) window.history.pushState({ landeoDashboard: true }, "", href);
    setApplicationTargetId(null);
    setActiveView(nextView);
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const openApplication = (event: ReactMouseEvent<HTMLAnchorElement>, id: string) => {
    if (
      event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey
    ) return;
    event.preventDefault();
    const href = `/app/applications?application=${encodeURIComponent(id)}`;
    window.history.pushState({ landeoDashboard: true }, "", href);
    setApplicationTargetId(id);
    setActiveView("applications");
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const clearApplicationTarget = () => {
    if (!applicationTargetId) return;
    window.history.replaceState({ landeoDashboard: true }, "", "/app/applications");
    setApplicationTargetId(null);
  };
  const changeLocale = (nextLocale: DashboardLocale) => {
    setLocale(nextLocale);
    rememberLocale(nextLocale);
    document.documentElement.lang = nextLocale;
  };
  const t = dashboardCopy[locale];
  const readiness = demo
    ? { ready: true, percentage: 100, missing: [] }
    : profileReadiness(profile);
  const name = demo
    ? localized(locale, "Demo de marketing", "Marketing demo")
    : displayName(user, profile, locale);
  const initialsValue = initials(name) || "L";
  const currentView =
    demo && activeView === "results" ? (
      <MarketingResultsView />
    ) : activeView === "jobs" ? (
      <JobsView
        user={user}
        profile={profile}
        pro={pro || demo}
        locale={locale}
        demo={demo}
        paywallPreview={demo && paywallPreview}
        tourReady={!identityLoading && !checkoutTourOpen}
        tourAutoStart={!checkoutTour}
        identityLoading={identityLoading}
        ensureIdentity={refreshIdentity}
      />
    ) : activeView === "applications" ? (
      <ApplicationsView user={user} locale={locale} demo={demo} targetId={applicationTargetId} onSelectApplication={clearApplicationTarget} />
    ) : demo && checkoutTour ? (
      <CheckoutTourDemoView view={activeView} locale={locale} />
    ) : activeView === "auto-apply" && !demo ? (
      <AutoApplyView user={user} profile={profile} pro={pro} locale={locale} identityLoading={identityLoading} />
    ) : demo ? (
      <DemoUnavailable locale={locale} />
    ) : activeView === "cover-letter" ? (
      <CoverLetterView
        user={user}
        profile={profile}
        locale={locale}
        onSaved={refreshIdentity}
      />
    ) : activeView === "saved" ? (
      <SavedView user={user} locale={locale} />
    ) : activeView === "notifications" ? (
      <NotificationsView user={user} locale={locale} onOpenApplication={openApplication} />
    ) : activeView === "universal" ? (
      <UniversalProfile
        user={user}
        profile={profile}
        locale={locale}
        onSaved={refreshIdentity}
      />
    ) : (
      <ProfileView user={user} profile={profile} pro={pro} locale={locale} />
    );
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <div className={`app-frame ${demo ? "marketing-demo" : ""}`} inert={checkoutTourOpen}>
          <m.aside
            className={`app-sidebar ${mobileNav ? "open" : ""}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="sidebar-brand">
              <Brand />
              <button
                aria-label={t.chrome.closeMenu}
                onClick={() => setMobileNav(false)}
              >
                ×
              </button>
            </div>
            <m.div
              className="profile-mini"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.08 }}
            >
              <m.span whileHover={{ scale: 1.06 }}>{initialsValue}</m.span>
              <div>
                <strong>{identityLoading ? t.chrome.connecting : name}</strong>
                <small>
                  {user || demo
                    ? `${t.chrome.profileAt} ${readiness.percentage}%`
                    : t.chrome.profileRequired}
                </small>
              </div>
              {(pro || demo) && <b>Pro</b>}
            </m.div>
            <nav aria-label={t.chrome.navigation}>
              {demo && (
                <Link
                  href="/demo/marketing/results"
                  data-no-transition="true"
                  onClick={(event) => navigateDashboard(event, "results", "/demo/marketing/results")}
                  className={activeView === "results" ? "active" : ""}
                >
                  {activeView === "results" && <span className="sidebar-active-glow" />}
                  <i><UiIcon name="calendar" /></i>
                  <span>{localized(locale, "Resultados", "Results")}</span>
                </Link>
              )}
              {nav.map((item, position) => (
                <Link
                  key={item.id}
                  href={demo ? "/demo/marketing" : item.href}
                  data-no-transition="true"
                  onClick={(event) => {
                    navigateDashboard(event, item.id, item.href);
                  }}
                  className={activeView === item.id ? "active" : ""}
                  data-tour={item.id === "applications" ? "applications-nav" : undefined}
                  data-checkout-nav={item.id}
                >
                  {activeView === item.id && (
                    <m.span
                      className="sidebar-active-glow"
                      initial={{ opacity: 0, scaleX: 0.7 }}
                      animate={{ opacity: 1, scaleX: 1 }}
                      transition={{ delay: position * 0.015 }}
                    />
                  )}
                  <i><UiIcon name={item.id} /></i>
                  <span>{t.nav[item.labelKey]}</span>
                </Link>
              ))}
            </nav>
            <m.div
              className="profile-progress"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.16 }}
            >
              <div>
                <strong>{t.chrome.universalProfile}</strong>
                <span>{readiness.percentage}%</span>
              </div>
              <div
                className="dashboard-profile-progress"
                role="progressbar"
                aria-label={t.chrome.universalProfile}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={readiness.percentage}
              >
                <m.i
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: readiness.percentage / 100 }}
                  transition={{ type: "spring", stiffness: 150, damping: 24 }}
                />
              </div>
              <p>
                {readiness.ready
                  ? t.chrome.ready
                  : `${readiness.missing.length} ${t.chrome.completeRequirements}`}
              </p>
              <Link
                href={demo ? "/demo/marketing" : "/app/profile/universal"}
                data-no-transition="true"
                onClick={(event) => {
                  navigateDashboard(event, "universal", "/app/profile/universal");
                }}
              >
                {readiness.ready
                  ? t.chrome.reviewProfile
                  : t.chrome.completeProfile}{" "}
                →
              </Link>
            </m.div>
            <div className="sidebar-foot">
              <div
                className="lang-toggle"
                role="group"
                aria-label={t.chrome.language}
              >
                <button
                  type="button"
                  className={locale === "es" ? "active" : ""}
                  onClick={() => changeLocale("es")}
                  aria-pressed={locale === "es"}
                >
                  ES
                </button>
                <button
                  type="button"
                  className={locale === "en" ? "active" : ""}
                  onClick={() => changeLocale("en")}
                  aria-pressed={locale === "en"}
                >
                  EN
                </button>
              </div>
              <span className="secure-note">{t.chrome.secure}</span>
              <button
                type="button"
                className="sidebar-cookie-link"
                onClick={() => {
                  setMobileNav(false);
                  window.dispatchEvent(new Event("landeo:cookie-settings"));
                }}
              >
                {localized(locale, "Preferencias de cookies", "Cookie preferences")}
              </button>
            </div>
          </m.aside>
          <div className="app-main">
            <header className="app-mobile-header">
              <m.button
                aria-label={t.chrome.openMenu}
                data-checkout-menu=""
                whileTap={{ scale: 0.9 }}
                onClick={() => setMobileNav(true)}
              >
                ☰
              </m.button>
              <Brand compact />
              <m.span
                className="avatar"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                {initialsValue}
              </m.span>
            </header>
            <AnimatePresence mode="sync" initial={false}>
              <m.div
                key={activeView}
                className="dashboard-view-motion"
                variants={dashboardViewMotion}
                initial="hidden"
                animate="visible"
                exit="exit"
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {currentView}
              </m.div>
            </AnimatePresence>
          </div>
          <nav
            className="mobile-bottom-nav"
            aria-label={t.chrome.mobileNavigation}
          >
            {mobileNavItems.map((item) => (
              <Link
                key={item.id}
                href={demo ? "/demo/marketing" : item.href}
                data-no-transition="true"
                onClick={(event) => {
                  navigateDashboard(event, item.id, item.href);
                }}
                data-tour={item.id === "applications" ? "applications-nav" : undefined}
                data-checkout-nav={item.id}
                className={
                  activeView === item.id ||
                  (activeView === "universal" && item.id === "profile")
                    ? "active"
                    : ""
                }
              >
                <m.i
                  animate={
                    activeView === item.id ||
                    (activeView === "universal" && item.id === "profile")
                      ? { y: -2, scale: 1.1 }
                      : { y: 0, scale: 1 }
                  }
                >
                  <UiIcon name={item.id} />
                </m.i>
                <span>
                  {item.id === "applications"
                    ? t.nav.processes
                    : item.id === "cover-letter"
                      ? t.nav.coverLetter
                      : t.nav[item.labelKey]}
                </span>
              </Link>
            ))}
          </nav>
          {user && !demo && <SupportChat key={user.id} locale={locale} />}
        </div>
        {checkoutTourOpen && <DashboardTour locale={locale} enabled identityKey="guest" checkout={checkoutGuide} />}
      </MotionConfig>
    </LazyMotion>
  );
}

function JobsView({
  user,
  profile,
  pro,
  locale,
  demo,
  paywallPreview,
  tourReady,
  tourAutoStart,
  identityLoading,
  ensureIdentity,
}: {
  user: User | null;
  profile: CandidateProfile | null;
  pro: boolean;
  locale: DashboardLocale;
  demo: boolean;
  paywallPreview: boolean;
  tourReady: boolean;
  tourAutoStart: boolean;
  identityLoading: boolean;
  ensureIdentity: (source?: string) => Promise<IdentitySnapshot>;
}) {
  const t = dashboardCopy[locale];
  const router = useRouter();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [feedError, setFeedError] = useState(false);
  const feedRequest = useRef(0);
  const handledJobs = useRef(new Set<string>());
  const [index, setIndex] = useState(0);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [mode, setMode] = useState("all");
  const [workMode, setWorkMode] = useState("all");
  const [language, setLanguage] = useState("all");
  const [market, setMarket] = useState("all");
  const [careerLevel, setCareerLevel] = useState<EarlyCareerFilter>("all");
  const [industry, setIndustry] = useState<IndustryFilter>("all");
  const [showAutomaticArchive, setShowAutomaticArchive] = useState(false);
  const [notice, setNotice] = useState("");
  const [paywall, setPaywall] = useState<PaywallContext | null>(null);
  const [applicationFlow, setApplicationFlow] = useState<ApplicationFlowState | null>(null);
  const [savedJobIds, setSavedJobIds] = useState<Set<string>>(() => new Set());
  const [confettiBurst, setConfettiBurst] = useState(0);
  const [cardDirection, setCardDirection] = useState(1);
  const dragStart = useRef<number | null>(null);
  const pendingApplications = useRef(new Set<string>());
  // True while the application being sent uses one of the free ones.
  const freeApplication = useRef(false);
  const didSwipe = useRef(false);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 4_500);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [query]);
  const refresh = useCallback(async ({ refill = false }: { refill?: boolean } = {}) => {
    const request = ++feedRequest.current;
    // A refill tops up the deck in the background: no skeleton, and the cards
    // already on screen (including the one being read) stay where they are.
    if (!refill) setLoading(true);
    setRefreshing(true);
    setFeedError(false);
    if (demo) {
      setJobs([...marketingDemoJobs]);
      setIndex(0);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    let published = false;
    try {
      const publish = (items: Job[]) => {
        if (request !== feedRequest.current) return;
        const available = items.filter(item => !handledJobs.current.has(item.id));
        const append = published;
        published = true;
        setJobs(current => {
          if (refill) {
            const currentIds = new Set(current.map(item => item.id));
            return [...current, ...available.filter(item => !currentIds.has(item.id))];
          }
          if (!append) return available;
          const byId = new Map(available.map(item => [item.id, item]));
          const kept = current.filter(item => byId.has(item.id)).map(item => byId.get(item.id)!);
          const keptIds = new Set(kept.map(item => item.id));
          return [...kept, ...available.filter(item => !keptIds.has(item.id))];
        });
        setLoading(false);
      };
      const options = {
        includeDismissed: showAutomaticArchive,
        includeWorldwide: true,
        search: debouncedQuery,
        careerLevel: careerLevel === "all" ? undefined : careerLevel,
        language: language === "es" || language === "en" ? language : undefined,
      } as const;
      // Never wait forever: if nothing has arrived after 20 s, start again from
      // scratch once, then show the error panel with a retry button.
      const attempt = () => withTimeout(loadJobs(120, options, publish), 20_000);
      try {
        publish(await attempt());
      } catch (error) {
        if (published || !(error instanceof LoadTimeoutError) || request !== feedRequest.current) throw error;
        trackProductEvent("jobs_load_timeout", { attempt: 1 });
        forgetJobsCache();
        publish(await attempt());
      }
    } catch (error) {
      // Cards already on screen stay usable if only the wider search was slow.
      if(request === feedRequest.current && !(error instanceof LoadTimeoutError && published)){
        if (error instanceof LoadTimeoutError) trackProductEvent("jobs_load_timeout", { attempt: 2 });
        setFeedError(true);setNotice(error instanceof Error ? error.message : t.notices.loadError);
      }
    } finally {
      if(request === feedRequest.current){setLoading(false);setRefreshing(false);}
    }
  }, [careerLevel, debouncedQuery, demo, language, showAutomaticArchive, t.notices.loadError]);
  useEffect(() => {
    refresh();
    return () => { feedRequest.current += 1; };
  }, [refresh]);
  const refilling = useRef(false);
  const refill = useCallback(() => {
    if (demo || refilling.current) return;
    refilling.current = true;
    void refresh({ refill: true }).finally(() => { refilling.current = false; });
  }, [demo, refresh]);
  const { filtered, searchFallback } = useMemo(() => {
    const base = jobs.filter(
      (job) =>
        (mode === "all" || job.applyCapability === mode) &&
        (workMode === "all" || job.workMode === workMode) &&
        (language === "all" || jobLanguage(job) === language) &&
        (market === "all" ||
          String(
            job.market || job.metadata?.market_country || "",
          ).toUpperCase() === market) &&
        (careerLevel === "all" || jobCareerLevel(job) === careerLevel) &&
        matchesIndustry(job, industry),
    );
    const matching = base.filter((job) => matchesJobQuery(job, query));
    if (matching.length || !query.trim()) return { filtered: matching, searchFallback: false };
    // Nothing matches the search (for instance a city without openings): show
    // the remote roles the feed already loaded instead of an empty screen.
    const remote = base.filter((job) => job.workMode === "remote");
    return { filtered: remote, searchFallback: remote.length > 0 };
  }, [jobs, mode, workMode, language, market, careerLevel, industry, query]);
  const markets = useMemo(
    () =>
      Array.from(
        new Set(
          jobs
            .map((item) =>
              String(
                item.market || item.metadata?.market_country || "",
              ).toUpperCase(),
            )
            .filter(Boolean),
        ),
      ).sort(),
    [jobs],
  );
  const job = filtered[index % Math.max(filtered.length, 1)];
  const matchReasons = job && Array.isArray(job.metadata?.match_reason_keys)
    ? job.metadata.match_reason_keys.filter((key): key is string => typeof key === "string").slice(0, 3)
    : ["profile"];
  const attribution = job ? sourceAttribution(job, locale) : null;
  const removeCurrent = useCallback(
    (direction: -1 | 1, target: Job | undefined = job) => {
      // Callers that finish asynchronously pass the job they acted on, so a
      // deck reordered in the meantime never loses the wrong card.
      if (!target) return;
      setCardDirection(direction);
      handledJobs.current.add(target.id);
      setJobs((current) => current.filter((item) => item.id !== target.id));
      // The next job slides into the same position, so browsing carries on
      // from here instead of jumping back to the first card.
      setIndex((current) => Math.max(0, Math.min(current, filtered.length - 2)));
    },
    [job, filtered.length],
  );
  const restoreJob = useCallback((target: Job) => {
    handledJobs.current.delete(target.id);
    setJobs((current) => [target, ...current.filter((item) => item.id !== target.id)]);
    setIndex(0);
  }, []);
  // Browse without discarding: people used "Pass" to move on and lost every job they skipped.
  const goTo = useCallback((step: -1 | 1) => {
    if (!filtered.length) return;
    const next = Math.min(Math.max(index + step, 0), filtered.length - 1);
    if (next === index) return;
    setCardDirection(step === 1 ? 1 : -1);
    setIndex(next);
    if (step === 1 && filtered.length - next <= 5) refill();
  }, [filtered.length, index, refill]);
  const triggerConfetti = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setConfettiBurst((value) => value + 1);
  }, []);
  const verifiedIdentity = useCallback(async (source: string) => {
    if (user) return { user, profile, pro, confirmed: true } satisfies IdentitySnapshot;
    if (identityLoading) setNotice(localized(locale, "Comprobando tu sesión…", "Checking your session…"));
    const snapshot = await ensureIdentity(source);
    if (!snapshot.confirmed) {
      setNotice(localized(locale, "No pudimos comprobar tu sesión todavía. Espera un momento y vuelve a intentarlo.", "We couldn’t verify your session yet. Wait a moment and try again."));
      return null;
    }
    if (!snapshot.user) {
      trackProductEvent("application_login_required", { source });
      router.push(`/login?next=/app/jobs`);
      return null;
    }
    return snapshot;
  }, [ensureIdentity, identityLoading, locale, pro, profile, router, user]);
  const pass = useCallback(async () => {
    if (!job) return;
    if (demo) {
      removeCurrent(-1);
      return;
    }
    if (!await verifiedIdentity("job_pass")) return;
    // Optimistic: the card leaves immediately and comes back if saving fails.
    removeCurrent(-1, job);
    setNotice(t.notices.discarded);
    try {
      await recordSwipe(job.id, "left");
      if (jobs.length - 1 <= 5) refill();
    } catch (error) {
      restoreJob(job);
      setNotice(error instanceof Error ? error.message : t.notices.swipeError);
    }
  }, [job, jobs.length, refill, demo, removeCurrent, restoreJob, t.notices, verifiedIdentity]);
  const save = useCallback(async () => {
    if (!job) return;
    if (demo) {
      setSavedJobIds((current) => new Set(current).add(job.id));
      return;
    }
    if (!await verifiedIdentity("job_save")) return;
    setSavedJobIds((current) => new Set(current).add(job.id));
    setNotice(t.notices.saved);
    try {
      await recordSwipe(job.id, "save");
    } catch (error) {
      setSavedJobIds((current) => {
        const next = new Set(current);
        next.delete(job.id);
        return next;
      });
      setNotice(error instanceof Error ? error.message : t.notices.saveError);
    }
  }, [job, demo, t.notices, verifiedIdentity]);
  const finishApplication = useCallback(async (targetJob: Job, letter = "") => {
    const jobId = targetJob.id;
    if (pendingApplications.current.has(jobId)) return;
    pendingApplications.current.add(jobId);
    setApplicationFlow((current) => current ? { ...current, phase: "submitting", error: undefined } : {
      job: targetJob,
      phase: "submitting",
      letter,
    });
    setNotice("");
    trackProductEvent("application_submission_started",{capability:targetJob.applyCapability,with_letter:Boolean(letter)});
    try {
      const result = await submitApplication(jobId, letter ? {
        generatedCoverLetter: letter,
        coverLetterReviewed: true,
      } : {});
      const application = (await loadApplications()).find((item) => item.jobId === jobId);
      triggerConfetti();
      removeCurrent(1, targetJob);
      if (jobs.length - 1 <= 5) refill();
      setApplicationFlow((current) => ({
        job: targetJob,
        phase: "result",
        letter: application?.coverLetter || current?.letter || letter,
        outcome: result,
        usageStatus: application?.coverLetterUsageStatus ?? null,
      }));
      trackProductEvent("application_submission_finished",{status:result.status,capability:targetJob.applyCapability,free:freeApplication.current});
      if (freeApplication.current) void freeApplicationsLeft().then(left => setNotice(left > 0
        ? localized(locale, `Te ${left === 1 ? "queda 1 postulación gratis" : `quedan ${left} postulaciones gratis`}.`, `You have ${left} free application${left === 1 ? "" : "s"} left.`)
        : localized(locale, "Has usado tus postulaciones gratis.", "You've used your free applications.")));
    } catch (error) {
      const message = error instanceof Error ? error.message : t.notices.applyError;
      if (/Pro|suscripci|pago/i.test(message)) {
        setApplicationFlow(null);
        setPaywall({source:"application_error",job:targetJob});
      } else {
        setApplicationFlow((current) => current ? { ...current, phase: "error", error: message } : {
          job: targetJob,
          phase: "error",
          letter,
          error: message,
        });
      }
      trackProductEvent("application_submission_failed",{reason:/Pro|suscripci|pago/i.test(message)?"subscription":"submission",capability:targetJob.applyCapability});
      refresh();
    } finally {
      pendingApplications.current.delete(jobId);
    }
  }, [refresh, refill, jobs.length, locale, removeCurrent, t.notices.applyError, triggerConfetti]);
  const apply = useCallback(async () => {
    if (!job) return;
    if (demo) {
      if (paywallPreview) {
        setPaywall({source:"apply",job});
        return;
      }
      triggerConfetti();
      removeCurrent(1);
      return;
    }
    const identity = await verifiedIdentity("job_apply");
    if (!identity) return;
    // Without a plan, the first applications are free so people see Landeo work before paying.
    if (!identity.pro) {
      const freeLimit = freeApplicationsFor(identity.user);
      const left = freeLimit > 0 ? await freeApplicationsLeft(job.id) : 0;
      if (left <= 0) {
        trackProductEvent("free_applications_exhausted", { free_limit: freeLimit });
        // With no free applications (paywall A/B test, free0) the plain plan picker opens.
        setPaywall(freeLimit > 0 ? {source:"free_limit",job,freeLimit} : {source:"apply",job});
        return;
      }
      freeApplication.current = true;
      trackProductEvent("free_application_started", { free_left: left });
    } else freeApplication.current = false;
    const activeProfile = identity.profile;
    const readiness = profileReadiness(activeProfile);
    if (!readiness.ready) {
      trackProductEvent("application_profile_incomplete",{missing_count:readiness.missing.length});
      setNotice(
        `${t.notices.completeProfile}: ${readiness.missing.join(", ")}.`,
      );
      router.push("/app/profile/universal");
      return;
    }
    const letterReady = coverLetterReadiness(activeProfile).ready;
    if (!letterReady) {
      setApplicationFlow({ job, phase: "no_letter", letter: "" });
      return;
    }
    if (activeProfile?.universal?.coverLetter?.reviewBeforeSending === false) {
      await finishApplication(job);
      return;
    }
    setApplicationFlow({ job, phase: "preparing", letter: "" });
    try {
      const preview = await prepareCoverLetter(job.id);
      setApplicationFlow({ job, phase: "review", letter: preview.coverLetter });
    } catch (error) {
      setApplicationFlow({
        job,
        phase: "error",
        letter: "",
        error: error instanceof Error ? error.message : localized(locale, "No pudimos generar la carta.", "We couldn’t generate the cover letter."),
      });
    }
  }, [
    job,
    demo,
    paywallPreview,
    locale,
    router,
    removeCurrent,
    triggerConfetti,
    finishApplication,
    t.notices.completeProfile,
    verifiedIdentity,
  ]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector(".dashboard-tour-layer")) return;
      // Modals own the keyboard: Enter or arrows must not act on the card behind them.
      if (applicationFlow || paywall) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (
        (event.target as HTMLElement).matches("input,select,textarea,button,a")
      )
        return;
      if (event.key === "ArrowLeft") goTo(-1);
      if (event.key === "ArrowRight") goTo(1);
      if (event.key === "Enter") apply();
      if (event.key.toLowerCase() === "x") pass();
      if (event.key.toLowerCase() === "s") save();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pass, apply, save, goTo, applicationFlow, paywall]);
  return (
    <>
      {demo && (
        <div className="marketing-demo-banner" role="status">
          <b>DEMO</b>
          <span>
            {localized(
              locale,
              "Datos ficticios · ninguna candidatura se enviará",
              "Fictional data · no applications will be sent",
            )}
          </span>
        </div>
      )}
      <header className="view-header">
        <div>
          <span className="overline">{t.jobs.eyebrow}</span>
          <h1>{t.jobs.title}</h1>
          <p>{t.jobs.subtitle}</p>
        </div>
        <div className="header-actions">
          <m.button
            className="saas-icon-button"
            aria-label={t.jobs.refresh}
            aria-busy={refreshing}
            disabled={refreshing}
            animate={refreshing ? { rotate: 360 } : { rotate: 0 }}
            transition={refreshing ? { duration: 0.75, repeat: Infinity, ease: "linear" } : { duration: 0.16 }}
            whileHover={loading ? undefined : { y: -1, scale: 1.03 }}
            whileTap={loading ? undefined : { scale: 0.94 }}
            onClick={() => refresh()}
          >
            ↻
          </m.button>
          <span className="avatar">
            {demo ? "LD" : initials(displayName(user, profile, locale))}
          </span>
        </div>
      </header>
      <div className="jobs-layout">
        <m.aside
          className="filters-panel"
          data-tour="filters"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.28 }}
        >
          <div className="filter-title">
            <strong>{t.jobs.filters}</strong>
            <button
              onClick={() => {
                setMode("all");
                setWorkMode("all");setLanguage("all");
                setMarket("all");
                setCareerLevel("all");
                setIndustry("all");
                setQuery("");
                setShowAutomaticArchive(false);
              }}
            >
              {t.jobs.clear}
            </button>
          </div>
          <label className="search-field">
            <span><UiIcon name="search" /></span>
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.jobs.search}
            />
          </label>
          <label>
            {t.jobs.market}
            <select
              value={market}
              onChange={(event) => {
                setMarket(event.target.value);
                setIndex(0);
              }}
            >
              <option value="all">
                {localized(locale, "Todos los mercados", "All markets")}
              </option>
              {markets.map((value) => (
                <option key={value} value={value}>
                  {value === "ES"
                    ? t.jobs.spain
                    : value === "US"
                      ? t.jobs.us
                      : value === "GB"
                        ? t.jobs.uk
                        : value}
                </option>
              ))}
            </select>
          </label>
          <label>
            {localized(locale, "Sector", "Industry")}
            <select
              value={industry}
              onChange={(event) => {
                setIndustry(event.target.value as IndustryFilter);
                setIndex(0);
              }}
            >
              <option value="all">
                {localized(locale, "Todos los sectores", "All industries")}
              </option>
              <option value="pharmaceuticals">
                {localized(locale, "Farmacéutica y farmacia", "Pharmaceuticals & pharmacy")}
              </option>
            </select>
          </label>
          <fieldset className="career-level-filter">
            <legend>{localized(locale, "Nivel de experiencia", "Experience level")}</legend>
            {[
              ["all", localized(locale, "Todos los niveles", "All levels")],
              ["internship", localized(locale, "Prácticas", "Internships")],
              ["junior", localized(locale, "Junior / Primer empleo", "Junior / Entry-level")],
            ].map(([value, label]) => (
              <m.label key={value} className="radio-row" whileHover={{ x: 2 }} whileTap={{ scale: 0.985 }}>
                <input
                  type="radio"
                  checked={careerLevel === value}
                  onChange={() => {
                    setCareerLevel(value as EarlyCareerFilter);
                    setIndex(0);
                  }}
                />
                <span>{label}</span>
              </m.label>
            ))}
          </fieldset>
          <fieldset className="work-mode-filter">
            <legend>{t.jobs.workMode}</legend>
            {[
              ["all", t.jobs.all],
              ["remote", t.jobs.remote],
              ["hybrid", t.jobs.hybrid],
              ["onsite", t.jobs.onsite],
            ].map(([value, label]) => (
              <m.label
                key={value}
                className="radio-row"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.985 }}
              >
                <input
                  type="radio"
                  checked={workMode === value}
                  onChange={() => setWorkMode(value)}
                />
                <span>{label}</span>
              </m.label>
            ))}
          </fieldset>
          <fieldset className="work-mode-filter">
            <legend>{t.jobs.language}</legend>
            {[
              ["all", t.jobs.all],
              ["es", t.jobs.languageEs],
              ["en", t.jobs.languageEn],
            ].map(([value, label]) => (
              <m.label
                key={value}
                className="radio-row"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.985 }}
              >
                <input
                  type="radio"
                  checked={language === value}
                  onChange={() => { setLanguage(value); setIndex(0); }}
                />
                <span>{label}</span>
              </m.label>
            ))}
          </fieldset>
          <fieldset>
            <legend>{t.jobs.applicationType}</legend>
            {[
              ["all", t.jobs.all],
              ["automatic", t.jobs.automatic],
              ["assisted", t.jobs.assisted],
              ["external", t.jobs.external],
            ].map(([value, label]) => (
              <m.label
                key={value}
                className="radio-row"
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.985 }}
              >
                <input
                  type="radio"
                  checked={mode === value}
                  onChange={() => setMode(value)}
                />
                <span>{label}</span>
              </m.label>
            ))}
          </fieldset>
          <div className="filter-note">
            <b>i</b>
            <p>
              <strong>{t.jobs.responsible}</strong>
              {t.jobs.responsibleDetail}
            </p>
          </div>
        </m.aside>
        <section className="deck-panel">
          {searchFallback&&<div className="jobs-feed-error" role="status">{localized(locale,`No hay ofertas para «${query.trim()}». Te mostramos primero las remotas.`,`No jobs for “${query.trim()}”. Showing remote roles first.`)}</div>}
          {!searchFallback&&job?.metadata?.feed_fallback==="remote_general"&&<div className="jobs-feed-error" role="status">{localized(locale,"No hemos encontrado ofertas nuevas que encajen con tu perfil. Te mostramos otras oportunidades en remoto para que puedas explorarlas.","We couldn't find new jobs matching your profile. Here are other remote opportunities you can explore.")}</div>}
          {feedError&&job&&<div className="jobs-feed-error" role="alert">{localized(locale,"No hemos podido actualizar las ofertas. Puedes seguir viendo las que ya cargaron.","We couldn’t refresh jobs. You can still browse the jobs already loaded.")} <button type="button" onClick={()=>refresh()}>{localized(locale,"Reintentar","Retry")}</button></div>}
          <div className="deck-count">
            <span>
              {loading
                ? t.jobs.loading
                : filtered.length
                  ? `${index + 1} / ${filtered.length}`
                  : `0 ${t.jobs.offers}`}
              {!loading && refreshing && <span className="jobs-refresh-status" role="status"><i aria-hidden="true" />{localized(locale, "Buscando más ofertas…", "Finding more jobs…")}</span>}
            </span>
            {filtered.length > 1 && (
              <div className="deck-nav" role="group" aria-label={localized(locale, "Navegar entre ofertas", "Browse jobs")}>
                <button type="button" onClick={() => goTo(-1)} disabled={index === 0} aria-label={localized(locale, "Oferta anterior", "Previous job")}>
                  ‹ <span>{localized(locale, "Anterior", "Previous")}</span>
                </button>
                <button type="button" onClick={() => goTo(1)} disabled={index >= filtered.length - 1} aria-label={localized(locale, "Oferta siguiente", "Next job")}>
                  <span>{localized(locale, "Siguiente", "Next")}</span> ›
                </button>
              </div>
            )}
          </div>
          <AnimatePresence
            mode="popLayout"
            initial={false}
            custom={cardDirection}
          >
            {(loading || refreshing || query.trim()!==debouncedQuery) && !job ? (
              <m.div
                key="loading"
                className="jobs-loading-state"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <JobsLoading locale={locale} onRetry={()=>window.location.reload()} />
              </m.div>
            ) : job ? (
              <m.div
                key={job.id}
                className="feed-card"
                data-tour="job-card"
                custom={cardDirection}
                variants={jobCardMotion}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ y: -3, scale: 1.003 }}
                role="link"
                tabIndex={0}
                aria-label={`${localized(locale, "Ver detalles de", "View details for")} ${job.title} · ${job.company}`}
                onClick={() => {
                  if (didSwipe.current) {
                    didSwipe.current = false;
                    return;
                  }
                  router.push(`/app/jobs/${job.id}`);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowLeft") { event.stopPropagation(); goTo(-1); }
                  if (event.key === "ArrowRight") { event.stopPropagation(); goTo(1); }
                  if (event.key === "Enter") router.push(`/app/jobs/${job.id}`);
                }}
                onPointerDown={(event) => {
                  didSwipe.current = false;
                  dragStart.current = event.clientX;
                }}
                onPointerUp={(event) => {
                  if (dragStart.current === null) return;
                  const distance = event.clientX - dragStart.current;
                  if (Math.abs(distance) > 80) didSwipe.current = true;
                  if (distance > 80) apply();
                  if (distance < -80) pass();
                  dragStart.current = null;
                }}
              >
                <div className="feed-top">
                  <span
                    className={`company-initials ${typeof job.metadata?.company_logo === "string" ? "has-logo" : ""}`}
                  >
                    {typeof job.metadata?.company_logo === "string" ? (
                      <img src={job.metadata.company_logo} alt="" />
                    ) : (
                      initials(job.company)
                    )}
                  </span>
                  <div>
                    <strong>{job.company}</strong>
                    <small>{job.industry}</small>
                  </div>
                  <button
                    aria-label={t.jobs.saveOffer}
                    className={savedJobIds.has(job.id) ? "is-saved" : ""}
                    aria-pressed={savedJobIds.has(job.id)}
                    onClick={(event) => {
                      event.stopPropagation();
                      save();
                    }}
                  >
                    <UiIcon name="heart" filled={savedJobIds.has(job.id)} />
                  </button>
                </div>
                <div className="feed-badges">
                  {job.metadata?.salary_featured===true&&<span className="fresh-badge">{localized(locale,"Remoto · sueldo destacado","Remote · salary highlight")}</span>}
                  <span className="fresh-badge">
                    {job.source ?? t.jobs.offer}
                  </span>
                  <span className={`mode-badge ${job.workMode}`}>
                    {job.workMode === "remote"
                      ? t.jobs.remote
                      : job.workMode === "hybrid"
                        ? t.jobs.hybrid
                        : t.jobs.onsite}
                  </span>
                  <span className="personal-match-badge">
                    <strong>{job.match}%</strong> {t.jobs.match}
                  </span>
                </div>
                <h2>{job.title}</h2>
                <p>{job.summary}</p>
                <div className="job-meta">
                  <span><UiIcon name="pin" />{job.location}</span>
                  <span>
                    <UiIcon name="calendar" />
                    {new Intl.DateTimeFormat(locale, {
                      day: "numeric",
                      month: "short",
                    }).format(new Date(job.publishedAt))}
                  </span>
                </div>
                <div className="salary-block">
                  <span>€</span>
                  <div>
                    <small>{t.jobs.salary}</small>
                    <strong>{money(job, locale)}</strong>
                  </div>
                </div>
                <div className="skill-row">
                  {job.skills.length ? (
                    job.skills.map((skill) => <span key={skill}>{skill}</span>)
                  ) : (
                    <span>{job.seniority}</span>
                  )}
                </div>
                <div
                  className={`capability ${job.applyCapability}`}
                  data-tour="application-channel"
                >
                  <b>{capabilityIcon[job.applyCapability]}</b>
                  <div>
                    <strong>{t.capability[job.applyCapability].label}</strong>
                    <small>{t.capability[job.applyCapability].detail}</small>
                  </div>
                </div>
                <span className="job-details-cta">
                  {localized(locale, "Ver oferta completa", "View full job")} <b>→</b>
                </span>
              </m.div>
            ) : feedError ? (
              <div key="load-error" className="empty-state jobs-feed-error-panel" role="alert">
                <span aria-hidden="true">!</span>
                <h2>{localized(locale,"No pudimos cargar las ofertas","We couldn’t load jobs")}</h2>
                <p>{localized(locale,"Esto no significa que no haya empleos. Comprueba tu conexión y vuelve a intentarlo.","This doesn’t mean there are no jobs. Check your connection and try again.")}</p>
                <button type="button" className="button button-primary" onClick={()=>window.location.reload()}>{localized(locale,"Reintentar búsqueda","Retry search")}</button>
              </div>
            ) : (
              <m.div
                key="empty"
                className="empty-state"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
              >
                <m.span
                  initial={{ scale: 0.4, rotate: -18 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 220, damping: 15 }}
                >
                  ✓
                </m.span>
                <h2>
                  {mode === "automatic"
                    ? showAutomaticArchive
                      ? t.jobs.automaticArchiveEmpty
                      : t.jobs.automaticEmpty
                    : localized(locale,"No hay más ofertas con estos criterios","No more jobs with these criteria")}
                </h2>
                <p>
                  {mode === "automatic"
                    ? showAutomaticArchive
                      ? t.jobs.automaticArchiveEmptyDetail
                      : t.jobs.automaticEmptyDetail
                    : localized(locale,"Hemos ampliado la búsqueda a otras ubicaciones y oportunidades remotas. Prueba a cambiar los filtros o vuelve a actualizar más tarde.","We've expanded the search to other locations and remote opportunities. Try changing your filters or refresh again later.")}
                </p>
                {mode === "automatic" && (
                  <div className="automatic-empty-actions">
                    {!showAutomaticArchive && (
                      <m.button
                        type="button"
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={() => {
                          setQuery("");
                          setWorkMode("all");setLanguage("all");
                          setMarket("all");
                          setIndex(0);
                          setShowAutomaticArchive(true);
                        }}
                      >
                        {t.jobs.automaticEverywhere} →
                      </m.button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMode("all");
                        setIndex(0);
                      }}
                    >
                      {t.jobs.viewAllJobs}
                    </button>
                  </div>
                )}
                {mode !== "automatic" && (
                  <div className="automatic-empty-actions">
                    {!showAutomaticArchive && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowAutomaticArchive(true);
                          setIndex(0);
                        }}
                      >
                        {localized(locale, "Mostrar ofertas descartadas", "Show dismissed jobs")}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setWorkMode("all");setLanguage("all");
                        setMarket("all");
                        setCareerLevel("all");
                        setIndustry("all");
                        setIndex(0);
                        refresh();
                      }}
                    >
                      {localized(locale, "Ampliar y actualizar búsqueda", "Broaden and refresh search")} →
                    </button>
                  </div>
                )}
              </m.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {notice && (
              <m.div
                className="toast"
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
              >
                {notice}
                <button onClick={() => setNotice("")}>×</button>
              </m.div>
            )}
          </AnimatePresence>
          <div className="deck-actions">
            <m.button
              className="action-pass"
              data-tour="pass-action"
              variants={actionButtonMotion}
              initial="rest"
              animate="rest"
              whileHover={job ? "hover" : "rest"}
              whileTap={job ? "tap" : "rest"}
              whileFocus={job ? "hover" : "rest"}
              onClick={pass}
              disabled={!job}
            >
              <m.b variants={passIconMotion}>×</m.b>
              <m.span variants={actionLabelMotion}>
                {t.jobs.pass}
                <small>X</small>
              </m.span>
            </m.button>
            <m.button
              className={`action-save ${job && savedJobIds.has(job.id) ? "is-saved" : ""}`}
              data-tour="save-action"
              variants={actionButtonMotion}
              initial="rest"
              animate="rest"
              whileHover={job ? "hover" : "rest"}
              whileTap={job ? "tap" : "rest"}
              whileFocus={job ? "hover" : "rest"}
              onClick={save}
              disabled={!job}
              aria-pressed={Boolean(job && savedJobIds.has(job.id))}
            >
              <m.b variants={saveIconMotion}>{job && savedJobIds.has(job.id) ? "♥" : "♡"}</m.b>
              <m.span variants={actionLabelMotion}>
                {t.jobs.save}
                <small>S</small>
              </m.span>
            </m.button>
            <m.button
              className="action-apply"
              data-tour="apply-action"
              variants={actionButtonMotion}
              initial="rest"
              animate="rest"
              whileHover={job ? "hover" : "rest"}
              whileTap={job ? "tap" : "rest"}
              whileFocus={job ? "hover" : "rest"}
              onClick={apply}
              disabled={!job}
            >
              <m.b variants={applyIconMotion}>→</m.b>
              <m.span variants={actionLabelMotion}>
                {t.jobs.apply}
                <small>ENTER</small>
              </m.span>
            </m.button>
          </div>
        </section>
        <AnimatePresence mode="popLayout" initial={false}>
          {job && (
            <m.aside
              key={job.id}
              className="detail-panel"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              transition={{ duration: 0.23 }}
            >
              <div className="detail-match">
                <div>
                  <strong>{job.match}%</strong>
                  <span>{t.jobs.match}</span>
                </div>
              </div>
              <div className="match-reasons">
                <strong>{t.jobs.relevance}</strong>
                {matchReasons.map((reason) => (
                  <p key={reason}>
                    <i>✓</i>
                    {matchReasonCopy[locale][reason] ?? matchReasonCopy[locale].profile}
                  </p>
                ))}
              </div>
              {job.description && job.description.trim() !== job.summary?.trim() && (
                <>
                  <h3>{t.jobs.about}</h3>
                  <p>{job.description}</p>
                </>
              )}
              <h3>{t.jobs.information}</h3>
              <dl className="detail-facts">
                {([
                  [localized(locale, "Jornada", "Schedule"), job.contractType],
                  [localized(locale, "Nivel", "Level"), job.seniority],
                  [localized(locale, "Canal", "Channel"), job.applyProvider],
                ] as const).filter(([, value]) => Boolean(value)).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="detail-bottom">
                <Link href={`/app/jobs/${job.id}`}>{t.jobs.fullDetails} →</Link>
                <small>
                  {t.jobs.source}:{" "}
                  {attribution ? (
                    <a href={attribution.href} target="_blank" rel="noreferrer">
                      {attribution.label}
                    </a>
                  ) : (
                    job.source
                  )}
                </small>
              </div>
            </m.aside>
          )}
        </AnimatePresence>
      </div>
      <DashboardTour
        locale={locale}
        enabled={!demo && Boolean(user?.id) && tourReady && !loading && Boolean(job)}
        identityKey={user?.id ?? "guest"}
        autoStart={tourAutoStart}
      />
      {confettiBurst > 0 && <ConfettiBurst key={confettiBurst} />}{" "}
      <AnimatePresence>
        {paywall && (
          <Paywall locale={locale} context={paywall} preview={paywallPreview} onClose={() => setPaywall(null)} />
        )}
      </AnimatePresence>{" "}
      <AnimatePresence>
        {applicationFlow && (
          <ApplicationFlowModal
            locale={locale}
            flow={applicationFlow}
            onClose={() => setApplicationFlow(null)}
            onLetterChange={(letter) => setApplicationFlow((current) => current ? { ...current, letter } : current)}
            onSubmit={() => finishApplication(applicationFlow.job, applicationFlow.letter)}
            onContinueWithoutLetter={() => finishApplication(applicationFlow.job)}
            onRegenerate={async () => {
              const targetJob = applicationFlow.job;
              setApplicationFlow({ job: targetJob, phase: "preparing", letter: "" });
              try {
                const preview = await prepareCoverLetter(targetJob.id);
                setApplicationFlow({ job: targetJob, phase: "review", letter: preview.coverLetter });
              } catch (error) {
                setApplicationFlow({
                  job: targetJob,
                  phase: "error",
                  letter: "",
                  error: error instanceof Error ? error.message : localized(locale, "No pudimos generar la carta.", "We couldn’t generate the cover letter."),
                });
              }
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function coverLetterUsageCopy(locale: DashboardLocale, value?: string | null) {
  const copies: Record<string, [string, string]> = {
    included_in_email: ["Incluida en el email enviado", "Included in the sent email"],
    included_in_form: ["Incluida en el formulario enviado", "Included in the submitted form"],
    queued_for_automation: ["Preparada para el envío automático", "Ready for automatic submission"],
    generated_not_required: ["Generada; el portal no solicitó carta", "Generated; the portal did not request it"],
    generated_not_sent: ["Generada, pendiente de envío", "Generated, awaiting submission"],
  };
  const pair = copies[value ?? ""] ?? copies.generated_not_sent;
  return locale === "es" ? pair[0] : pair[1];
}

function ApplicationFlowModal({
  locale,
  flow,
  onClose,
  onLetterChange,
  onSubmit,
  onContinueWithoutLetter,
  onRegenerate,
}: {
  locale: DashboardLocale;
  flow: ApplicationFlowState;
  onClose: () => void;
  onLetterChange: (letter: string) => void;
  onSubmit: () => void;
  onContinueWithoutLetter: () => void;
  onRegenerate: () => void;
}) {
  const busy = flow.phase === "preparing" || flow.phase === "submitting";
  return (
    <m.div className="modal-backdrop application-flow-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button className="modal-scrim" aria-label={localized(locale, "Cerrar", "Close")} onClick={() => !busy && onClose()} />
      <m.section className="application-flow-modal" role="dialog" aria-modal="true" aria-labelledby="application-flow-title" initial={{ opacity: 0, y: 20, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12, scale: 0.98 }}>
        {!busy && <button className="modal-close" onClick={onClose} aria-label={localized(locale, "Cerrar", "Close")}>×</button>}
        <div className="application-flow-job">
          <span>{flow.job.company.slice(0, 1)}</span>
          <div><small>{flow.job.company}</small><strong>{flow.job.title}</strong></div>
        </div>
        {(flow.phase === "preparing" || flow.phase === "submitting") && <div className="application-flow-progress">
          <m.span animate={{ rotate: 360 }} transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}>✦</m.span>
          <p className="overline">{localized(locale, "PREPARANDO TU CANDIDATURA", "PREPARING YOUR APPLICATION")}</p>
          <h2 id="application-flow-title">{flow.phase === "preparing" ? localized(locale, "Generando una carta para esta oferta…", "Generating a letter for this role…") : localized(locale, "Enviando tu candidatura de forma segura…", "Submitting your application securely…")}</h2>
          <ol>
            <li className="done">✓ {localized(locale, "Oferta y perfil analizados", "Job and profile analyzed")}</li>
            <li className={flow.phase === "submitting" ? "done" : "active"}>{flow.phase === "submitting" ? "✓" : "●"} {localized(locale, "Carta personalizada", "Personalized cover letter")}</li>
            <li className={flow.phase === "submitting" ? "active" : ""}>● {localized(locale, "Comprobación del canal y envío", "Channel check and submission")}</li>
          </ol>
        </div>}
        {flow.phase === "review" && <div className="application-flow-review">
          <p className="overline">{localized(locale, "CARTA PERSONALIZADA LISTA", "PERSONALIZED LETTER READY")}</p>
          <h2 id="application-flow-title">{localized(locale, "Revísala antes de enviarla.", "Review it before sending.")}</h2>
          <p>{localized(locale, "Puedes corregir cualquier frase. Solo se enviará el texto que ves aquí.", "You can edit any sentence. Only the text shown here will be submitted.")}</p>
          <textarea value={flow.letter} onChange={(event) => onLetterChange(event.target.value)} maxLength={5000} rows={13} aria-label={localized(locale, "Carta de presentación", "Cover letter")} />
          <div className="application-flow-meta"><span>✦ {localized(locale, "Generada para esta oferta", "Generated for this role")}</span><span>{flow.letter.length} / 5000</span></div>
          <div className="application-flow-actions"><button className="button button-ghost" type="button" onClick={onRegenerate}>{localized(locale, "Regenerar", "Regenerate")}</button><button className="button button-primary" type="button" disabled={!flow.letter.trim()} onClick={onSubmit}>{localized(locale, "Aplicar con esta carta →", "Apply with this letter →")}</button></div>
        </div>}
        {flow.phase === "no_letter" && <div className="application-flow-empty">
          <span className="application-flow-symbol">✦</span>
          <p className="overline">{localized(locale, "CARTA CON IA NO CONFIGURADA", "AI COVER LETTER NOT SET UP")}</p>
          <h2 id="application-flow-title">{localized(locale, "Esta candidatura se enviará sin carta.", "This application will be submitted without a letter.")}</h2>
          <p>{localized(locale, "Completa cuatro respuestas una sola vez para que Landeo adapte una carta a cada empleo.", "Answer four questions once and Landeo will tailor a letter to each job.")}</p>
          <div className="application-flow-actions"><Link className="button button-ghost" href="/app/cover-letter" onClick={onClose}>{localized(locale, "Configurar carta", "Set up cover letter")}</Link><button className="button button-primary" type="button" onClick={onContinueWithoutLetter}>{localized(locale, "Continuar sin carta", "Continue without a letter")}</button></div>
        </div>}
        {flow.phase === "result" && flow.outcome && <div className="application-flow-result">
          <span className={`application-flow-symbol ${flow.outcome.status}`}>{flow.outcome.status === "sent" ? "✓" : "↗"}</span>
          <p className="overline">{localized(locale, "RESULTADO VERIFICADO", "VERIFIED RESULT")}</p>
          <h2 id="application-flow-title">{flow.outcome.status === "sent" ? localized(locale, "Candidatura enviada.", "Application submitted.") : flow.outcome.status === "queued" ? localized(locale, "Candidatura en proceso.", "Application in progress.") : localized(locale, "Tu candidatura está lista: solo falta tu clic.", "Your application is ready: it just needs your click.")}</h2>
          <p>{flow.outcome.message}</p>
          <div className="application-flow-statuses">
            <span className={flow.letter ? "done" : "muted"}><b>{flow.letter ? "✓" : "—"}</b><small>{localized(locale, "Carta", "Letter")}</small><strong>{flow.letter ? localized(locale, "Generada", "Generated") : localized(locale, "No utilizada", "Not used")}</strong></span>
            <span className={flow.usageStatus?.startsWith("included") ? "done" : "pending"}><b>{flow.usageStatus?.startsWith("included") ? "✓" : "↗"}</b><small>{localized(locale, "Uso", "Usage")}</small><strong>{flow.letter ? coverLetterUsageCopy(locale, flow.usageStatus) : localized(locale, "Sin carta", "No letter")}</strong></span>
            <span className={flow.outcome.status === "sent" ? "done" : "pending"}><b>{flow.outcome.status === "sent" ? "✓" : "●"}</b><small>{localized(locale, "Entrega", "Delivery")}</small><strong>{flow.outcome.status === "sent" ? localized(locale, "Confirmada", "Confirmed") : localized(locale, "Pendiente", "Pending")}</strong></span>
          </div>
          {flow.letter && <details className="application-flow-letter"><summary>{localized(locale, "Leer la carta generada", "Read generated letter")} <span>⌄</span></summary><p>{flow.letter}</p></details>}
          <div className="application-flow-actions">{flow.outcome.actionUrl && <a className="button button-primary" href={flow.outcome.actionUrl} target="_blank" rel="noreferrer">{localized(locale, "Completar en la web oficial →", "Complete on official site →")}</a>}<Link className="button button-ghost" href="/app/applications" onClick={onClose}>{localized(locale, "Ver candidaturas", "View applications")}</Link><button className="button button-primary" type="button" onClick={onClose}>{localized(locale, "Seguir viendo empleos", "Keep browsing jobs")}</button></div>
        </div>}
        {flow.phase === "error" && <div className="application-flow-empty error">
          <span className="application-flow-symbol">!</span><p className="overline">{localized(locale, "NO SE HA ENVIADO NADA", "NOTHING WAS SUBMITTED")}</p><h2 id="application-flow-title">{localized(locale, "No pudimos completar la candidatura.", "We couldn’t complete the application.")}</h2><p>{flow.error}</p><div className="application-flow-actions"><button className="button button-ghost" type="button" onClick={onClose}>{localized(locale, "Cerrar", "Close")}</button><button className="button button-primary" type="button" onClick={flow.letter ? onSubmit : onRegenerate}>{localized(locale, "Reintentar", "Try again")}</button></div>
        </div>}
      </m.section>
    </m.div>
  );
}

// Employers with real openings in the feed; shown as examples, not partners.
const paywallLogos = [
  ["Apple", "/company-logos/apple.svg"],
  ["Google", "/company-logos/google.webp"],
  ["OpenAI", "/company-logos/openai.png"],
  ["Notion", "/company-logos/notion.webp"],
  ["Typeform", "/company-logos/typeform.png"],
  ["HubSpot", "/company-logos/hubspot.png"],
] as const;
function Paywall({
  locale,
  context,
  preview,
  onClose,
}: {
  locale: DashboardLocale;
  context: PaywallContext;
  preview: boolean;
  onClose: () => void;
}) {
  const t = dashboardCopy[locale].paywall;
  const es = locale === "es";
  const {job,source,freeLimit = 3} = context;
  const capability = job.applyCapability;
  // Starter is preselected: every paid signup so far chose it, so it is the lowest-friction default.
  const [selectedPlan, setSelectedPlan] = useState<"starter" | "pro" | "sprint">("starter");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [previewNotice, setPreviewNotice] = useState("");
  const submitting = useRef(false);
  const dialog = useRef<HTMLElement>(null);
  const checkoutButton = useRef<HTMLButtonElement>(null);
  // Prices follow the visitor's country (Mexico and Colombia pay in local currency).
  const { region: priceRegion, ready: priceRegionReady } = usePriceRegionState();
  const regional = regionalPlans(priceRegion, es ? "es" : "en");
  // Region and currency go on every paywall event so local prices can be compared in GA.
  // "price_currency", not "currency": GA reserves "currency" and won't register it as a dimension.
  const eventContext = useMemo(() => ({source,capability,paywall_layout:"job_context",price_region:priceRegion,price_currency:regional.currency}),[source,capability,priceRegion,regional.currency]);
  const planPrice = (id: "starter" | "pro" | "sprint") => regional.byId[id].minor / 100;

  // Wait for the region so the first paywall event carries the right currency.
  useEffect(()=>{
    if(!preview&&priceRegionReady)trackProductEvent("paywall_opened",eventContext);
  },[eventContext,preview,priceRegionReady]);
  useEffect(()=>{
    const button=checkoutButton.current;
    if(preview||!priceRegionReady||!button||typeof IntersectionObserver==="undefined")return;
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.intersectionRatio>=.75))return;
      trackProductEvent("paywall_checkout_cta_visible",eventContext);
      observer.disconnect();
    },{threshold:.75});
    observer.observe(button);
    return ()=>observer.disconnect();
  },[eventContext,preview,priceRegionReady]);
  useEffect(()=>{
    const previous=document.activeElement;
    dialog.current?.focus({preventScroll:true});
    return ()=>{
      if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
    };
  },[]);

  const { starter, pro, sprint } = regional.byId;
  const plans = es ? [
    { id: "starter" as const, name: "Starter", price: starter.price, period: "al mes", detail: "50 al mes · Auto Apply hasta 3/día", note: `${starter.perApplication} por candidatura`, saving: false, was: "" },
    { id: "pro" as const, name: "Pro", price: pro.price, period: "al mes", detail: "200 al mes · Auto Apply hasta 10/día · soporte prioritario", note: `${pro.perApplication} por candidatura · ${regional.proDiscountPercent} % menos`, saving: true, was: "" },
    { id: "sprint" as const, name: "Sprint", price: sprint.price, period: "cada 3 meses", detail: "600 desde el primer día · precio fijo 3 meses", note: `Ahorras ${regional.sprintSaving} vs. Pro`, saving: true, was: regional.sprintWas },
  ] : [
    { id: "starter" as const, name: "Starter", price: starter.price, period: "per month", detail: "50 a month · Auto Apply up to 3/day", note: `${starter.perApplication} per application`, saving: false, was: "" },
    { id: "pro" as const, name: "Pro", price: pro.price, period: "per month", detail: "200 a month · Auto Apply up to 10/day · priority support", note: `${pro.perApplication} per application · ${regional.proDiscountPercent}% less`, saving: true, was: "" },
    { id: "sprint" as const, name: "Sprint", price: sprint.price, period: "every 3 months", detail: "600 from day one · price locked for 3 months", note: `Save ${regional.sprintSaving} vs. Pro`, saving: true, was: regional.sprintWas },
  ];
  const pitch = es ? [
    { icon: "zap", title: "Aplica automáticamente por ti", body: "Adapta tu CV y tu carta a cada oferta y la envía." },
    { icon: "globe", title: "Ofertas en todo el mundo", body: "Presencial en tu ciudad o remoto desde cualquier país." },
    { icon: "trending", title: "Salarios según el mercado", body: "Solo ofertas que encajan con tu rango salarial." },
    { icon: "send", title: "Escribe los emails por ti", body: "Envía la candidatura y te avisa cuando la empresa responde." },
  ] : [
    { icon: "zap", title: "Applies for you, automatically", body: "Tailors your CV and cover letter to each job and sends it." },
    { icon: "globe", title: "Jobs worldwide", body: "On-site in your city or remote from any country." },
    { icon: "trending", title: "Market-based salaries", body: "Only jobs that match your salary range." },
    { icon: "send", title: "Writes the emails for you", body: "Sends your application and tells you when the company replies." },
  ];
  const chosen = plans.find(plan => plan.id === selectedPlan) ?? plans[0];
  const nextStep = capability === "automatic"
    ? localized(locale, "Landeo envía esta candidatura directamente a la empresa y te avisa cuando llegue.", "Landeo sends this application straight to the company and tells you when it arrives.")
    : capability === "assisted"
      ? localized(locale, "Nuestro agente rellena el formulario de esta empresa y lo envía por ti.", "Our agent fills in this company's form and submits it for you.")
      : localized(locale, "Te preparamos la carta adaptada a esta oferta; tú solo pulsas enviar en la web de la empresa.", "We prepare a letter tailored to this job; you just hit submit on the company's site.");

  async function checkout() {
    if(preview){
      setPreviewNotice(localized(locale,`Vista local · ${chosen.name} seleccionado. El botón abrirá Stripe en producción.`,`Local preview · ${chosen.name} selected. The button opens Stripe in production.`));
      return;
    }
    if(submitting.current)return;
    submitting.current=true;
    setLoading(true);
    setError("");
    try {
      try { window.localStorage.setItem("landeo-selected-plan", selectedPlan); } catch { /* The selected plan is also passed explicitly. */ }
      trackProductEvent("paywall_checkout_clicked",{...eventContext,plan:selectedPlan,price:planPrice(selectedPlan)});
      await startStripe("checkout", selectedPlan);
    } catch (value) {
      trackProductEvent("stripe_checkout_failed",{...eventContext,plan:selectedPlan,source:"paywall"});
      setError(value instanceof Error ? value.message : t.error);
    } finally {
      submitting.current=false;
      setLoading(false);
    }
  }
  function closePaywall(reason:"close_button"|"backdrop"|"escape"){
    if(!preview)trackProductEvent("paywall_closed",{...eventContext,plan:selectedPlan,reason});
    onClose();
  }
  return createPortal(
    <m.div className="modal-backdrop plan-picker-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button className="modal-scrim" tabIndex={-1} aria-label={t.close} onClick={()=>closePaywall("backdrop")} />
      <m.section
        ref={dialog}
        className="paywall-modal plan-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="plan-picker-title"
        tabIndex={-1}
        onKeyDown={event=>{
          if(event.key==="Escape"){event.preventDefault();closePaywall("escape");return}
          if(event.key!=="Tab")return;
          const selectors='button:not(:disabled), input:checked:not(:disabled), a[href]';
          const controls=Array.from(dialog.current?.querySelectorAll<HTMLElement>(selectors)??[]);
          if(!controls.length)return;
          const first=controls[0];
          const last=controls[controls.length-1];
          if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){
            event.preventDefault();last.focus();
          } else if(!event.shiftKey&&document.activeElement===last){
            event.preventDefault();first.focus();
          }
        }}
        initial={{ opacity: 0, y: 22, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 230, damping: 24 }}
      >
        <button type="button" className="modal-close plan-picker-close" onClick={()=>closePaywall("close_button")} aria-label={t.close}>×</button>
        <div className="plan-picker-pitch">
          <div className="plan-pitch-brand"><img src="/brand/landeo-mark.webp" alt="" width={36} height={36} /><span>LANDEO</span></div>
          <p className="plan-pitch-title">{localized(locale,"Tu agente con IA que busca empleo y aplica por ti","Your AI agent that finds jobs and applies for you")}</p>
          <ul className="plan-pitch-list">
            {pitch.map((item,position)=>(
              <m.li key={item.icon} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} transition={{delay:0.08+position*0.06,duration:0.32}}>
                <span className="plan-pitch-icon"><OnboardingIcon name={item.icon} selected={false} /></span>
                <span><strong>{item.title}</strong><small>{item.body}</small></span>
              </m.li>
            ))}
          </ul>
          <div className="plan-pitch-logos">
            <p>{localized(locale,"Ofertas reales de empresas como","Real openings from companies like")}</p>
            <div>
              {paywallLogos.map(([name,src])=><img key={name} src={src} alt={name} loading="lazy" />)}
            </div>
          </div>
        </div>
        <div className="plan-picker-main">
          <div className="plan-picker-body">
            {source === "free_limit" && <p className="overline">{localized(locale,`HAS USADO TUS ${freeLimit} POSTULACIONES GRATIS`,`YOU'VE USED YOUR ${freeLimit} FREE APPLICATIONS`)}</p>}
            <h2 id="plan-picker-title">{source === "free_limit" ? localized(locale,"Sigue postulándote: elige un plan","Keep applying: choose a plan") : localized(locale,"Elige cuántas candidaturas","Choose how many applications")}</h2>
            <div className="plan-picker-job">
              <strong>{job.title}</strong>
              <span>{[job.company,job.location].filter(Boolean).join(" · ")}</span>
            </div>
            <p className="plan-picker-lead">{nextStep}</p>
            <fieldset className="plan-picker-options" aria-label={es ? "Selecciona un plan" : "Choose a plan"} disabled={loading}>
              {plans.map(plan=>{
                const active=plan.id===selectedPlan;
                return <m.label key={plan.id} className={active?"selected":""} whileTap={{scale:0.99}}>
                  <input type="radio" name="landeo-plan" value={plan.id} checked={active} onChange={()=>{
                    setSelectedPlan(plan.id);setError("");setPreviewNotice("");
                    if(!preview)trackProductEvent("paywall_plan_selected",{...eventContext,plan:plan.id,price:planPrice(plan.id)});
                  }} />
                  <span className="plan-picker-radio" aria-hidden="true">{active?"✓":""}</span>
                  <span className="plan-picker-name"><strong>{plan.name}</strong><small>{plan.detail}</small><em className={plan.saving?"is-saving":""}>{plan.note}</em></span>
                  <span className="plan-picker-price">{plan.was&&<s aria-label={localized(locale,`Antes ${plan.was}`,`Was ${plan.was}`)}>{plan.was}</s>}<strong>{plan.price}</strong><small>{plan.period}</small></span>
                </m.label>;
              })}
            </fieldset>
            <div className="plan-picker-footer">
              <span>{localized(locale,"Pago seguro con Stripe","Secure payment with Stripe")}</span>
              <Link href="/terms">{es?"Términos":"Terms"}</Link>
              <Link href="/refunds">{es?"Reembolsos":"Refunds"}</Link>
              <Link href="/privacy">{es?"Privacidad":"Privacy"}</Link>
            </div>
          </div>
          <div className="plan-picker-purchase">
            <p className="plan-picker-total"><strong>{chosen.name}</strong><span>{chosen.price} {chosen.period} · {localized(locale,"IVA incluido","tax included")}</span></p>
            {error&&<p className="form-error" role="alert">{error}</p>}
            {previewNotice&&<p className="plan-picker-preview-status" role="status">{previewNotice}</p>}
            <button type="button" ref={checkoutButton} className="button button-primary plan-picker-cta" onClick={checkout} disabled={loading}>
              {loading?t.opening:localized(locale,`Empezar con ${chosen.name}`,`Start with ${chosen.name}`)}
            </button>
            <p className="plan-picker-renewal">{localized(locale,"Renovación automática. Cancela cuando quieras desde tu perfil.","Auto-renews. Cancel anytime from your profile.")}</p>
          </div>
        </div>
      </m.section>
    </m.div>,
    document.body,
  );
}
function OutcomeModal({
  locale,
  outcome,
  onClose,
}: {
  locale: DashboardLocale;
  outcome: ApplyOutcome;
  onClose: () => void;
}) {
  const t = dashboardCopy[locale];
  const copy =
    locale === "es"
      ? (statusCopy[outcome.status] ?? {
          label:
            t.status[outcome.status as keyof typeof t.status] ?? outcome.status,
          description: outcome.message,
        })
      : {
          label:
            t.status[outcome.status as keyof typeof t.status] ?? outcome.status,
          description: outcome.message,
        };
  return (
    <m.div
      className="modal-backdrop"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <button
        className="modal-scrim"
        aria-label={t.paywall.close}
        onClick={onClose}
      />
      <m.section
        className="paywall-modal outcome-modal"
        role="dialog"
        aria-modal="true"
        initial={{ opacity: 0, y: 22, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 230, damping: 24 }}
      >
        <button
          className="modal-close"
          onClick={onClose}
          aria-label={t.paywall.close}
        >
          ×
        </button>
        <span className={`outcome-icon ${outcome.status}`}>
          {outcome.status === "sent"
            ? "✓"
            : outcome.status === "failed"
              ? "!"
              : "↗"}
        </span>
        <p className="overline">{t.paywall.realStatus}</p>
        <h2>{copy.label}</h2>
        <p>{outcome.message || copy.description}</p>
        {outcome.actionUrl && (
          <a
            className="button button-primary"
            href={outcome.actionUrl}
            target="_blank"
            rel="noreferrer"
          >
            {t.paywall.official}
          </a>
        )}
        <Link className="text-button" href="/app/applications">
          {t.paywall.applications}
        </Link>
      </m.section>
    </m.div>
  );
}

const autoApplyServices={load:loadAutoApplyDashboard,save:saveAutoApplySettings,run:runAutoApplyNow};
export function AutoApplyView({
  user,
  profile,
  pro,
  locale,
  identityLoading=false,
  services=autoApplyServices,
}: {
  user: User | null;
  profile: CandidateProfile | null;
  pro: boolean;
  locale: DashboardLocale;
  identityLoading?:boolean;
  services?:typeof autoApplyServices;
}) {
  const [dashboard, setDashboard] = useState<AutoApplyDashboard | null>(null);
  const [form, setForm] = useState<AutoApplySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [drafts,setDrafts]=useState({roles:"",locations:"",industries:"",excludedCompanies:""});
  const [runFeedback,setRunFeedback]=useState<{message:string;error?:boolean}|null>(null);
  const hydratedUser=useRef<string|null>(null);
  const requestId=useRef(0);
  const consentRef=useRef<HTMLInputElement>(null);
  const rolesRef=useRef<HTMLInputElement>(null);
  const requirementsRef=useRef<HTMLDivElement>(null);
  const baseReadiness=profileReadiness(profile);
  const consentRecorded=Boolean(profile?.privacyConsentAt&&profile?.automaticConsentAt);
  const readiness={...baseReadiness,ready:baseReadiness.ready&&consentRecorded,missing:[...baseReadiness.missing,...(!consentRecorded?["confirmar los consentimientos en el perfil"]:[])]};
  const refresh = useCallback(async () => {
    if(identityLoading)return;
    if (!user) { setLoading(false); return; }
    const request=++requestId.current;
    try {
      const next = await services.load(profile);
      if(request!==requestId.current)return;
      const initial=hydratedUser.current!==user.id;
      setDashboard(next);
      setForm((current) => initial||!current?next.settings:{...current,enabled:next.settings.enabled,lastRunAt:next.settings.lastRunAt,nextRunAt:next.settings.nextRunAt});
      if(initial){
        hydratedUser.current=user.id;
        setConfirmed(next.settings.enabled);
        setDrafts({roles:next.settings.roles.join(", "),locations:next.settings.locations.join(", "),industries:next.settings.industries.join(", "),excludedCompanies:next.settings.excludedCompanies.join(", ")});
      }
      if(initial)setError("");
      return next;
    } catch (value) {
      if(request===requestId.current)setError(value instanceof Error ? value.message : localized(locale, "No pudimos cargar Auto Apply.", "We couldn't load Auto Apply."));
    } finally { if(request===requestId.current)setLoading(false); }
  }, [user, profile, locale,identityLoading,services]);
  useEffect(() => { void refresh();return ()=>{requestId.current+=1}; }, [refresh]);
  useEffect(() => {
    if (!dashboard?.settings.enabled) return;
    const timer = window.setInterval(() => void refresh(), 20_000);
    return () => window.clearInterval(timer);
  }, [dashboard?.settings.enabled, refresh]);
  const list = (value: string) => Array.from(new Set(value.split(/[,\n]/).map((item) => item.trim()).filter(Boolean)));
  const update = <Key extends keyof AutoApplySettings>(key: Key, value: AutoApplySettings[Key]) => setForm((current) => current ? { ...current, [key]: value } : current);
  const updateList=(key:keyof typeof drafts,value:string)=>{setDrafts(current=>({...current,[key]:value}));update(key,list(value))};
  const save = async (enabled = form?.enabled ?? false) => {
    if (!form || saving) return;
    if(enabled&&(!pro||!readiness.ready)){
      setError(localized(locale,"Revisa los requisitos indicados para activar Auto Apply.","Review the requirements below to enable Auto Apply."));
      requirementsRef.current?.focus();return;
    }
    if(enabled&&!form.roles.some(role=>role.trim())){setError(localized(locale,"Añade al menos un puesto objetivo.","Add at least one target role."));rolesRef.current?.focus();return}
    if (enabled && !confirmed) {
      setError(localized(locale, "Confirma la autorización antes de activar Auto Apply.", "Confirm the authorization before enabling Auto Apply."));
      consentRef.current?.focus();
      return;
    }
    setSaving(true);setError("");setNotice("");
    try {
      const result=await services.save({ ...form, enabled });
      setForm(current=>current?{...current,enabled}:current);
      const latest=await refresh();
      if(!enabled||latest?.settings.enabled)trackProductEvent(enabled?"auto_apply_enabled":"auto_apply_paused",{daily_limit:form.dailyLimit,minimum_match:form.minimumMatch});
      if(enabled&&latest&&!latest.settings.enabled){setError(latest.lastRun?.errorMessage||localized(locale,"Auto Apply sigue pausado. Revisa el perfil y la suscripción.","Auto Apply is still paused. Check your profile and subscription."));setNotice("")}
      else if(result?.runWarning){setError(localized(locale,"La configuración se ha guardado, pero la primera búsqueda no se completó. Revisa el estado y vuelve a intentarlo desde «Buscar ahora».","Settings were saved, but the first search did not complete. Check the status and retry using ‘Search now’."));setNotice("")}
      else setNotice(enabled?localized(locale,"Configuración guardada. Consulta los contadores y la última ejecución para ver el resultado.","Settings saved. Check the counters and last run for the result."):localized(locale,"Configuración guardada. Auto Apply está pausado.","Settings saved. Auto Apply is paused."));
    } catch (value) {
      setError(value instanceof Error ? value.message : localized(locale, "No pudimos guardar la configuración.", "We couldn't save your settings."));
    } finally { setSaving(false); }
  };
  const runNow = async () => {
    if (saving) return;setSaving(true);setRunFeedback(null);setError("");setNotice("");
    try {
      await services.run();
      trackProductEvent("auto_apply_run_requested");
      await refresh();
      setRunFeedback({message:localized(locale, "Solicitud procesada. Consulta la última ejecución y los contadores.", "Request processed. Check the last run and counters.")});
    }
    catch (value) { setRunFeedback({error:true,message:value instanceof Error ? value.message : localized(locale, "No pudimos ejecutar Auto Apply.", "We couldn't run Auto Apply.")}); }
    finally { setSaving(false); }
  };
  if(identityLoading)return <p className="inline-loading" role="status">{localized(locale,"Comprobando perfil y suscripción…","Checking profile and subscription…")}</p>;
  if (!user) return <SignInState locale={locale} title={localized(locale, "Inicia sesión para configurar Auto Apply", "Sign in to configure Auto Apply")} />;
  const stats = dashboard?.stats ?? { matched: 0, queued: 0, sent: 0, delivered: 0, actionRequired: 0, failed: 0 };
  const statItems = [
    [localized(locale, "Compatibles", "Matched"), stats.matched],
    [localized(locale, "En cola", "Queued"), stats.queued],
    [localized(locale, "Enviadas", "Sent"), stats.sent],
    [localized(locale, "Entregadas", "Delivered"), stats.delivered],
    [localized(locale, "Acción necesaria", "Action needed"), stats.actionRequired],
    [localized(locale, "Fallidas", "Failed"), stats.failed],
  ];
  return (
    <div className="auto-apply-view">
      <header className="view-header">
        <div><span className="overline">AUTO APPLY · BETA</span><h1>{localized(locale, "Tu búsqueda trabaja por ti", "Let your job search work for you")}</h1><p>{localized(locale, "Landeo encuentra ofertas compatibles y envía tu CV únicamente a correos de candidatura verificados.", "Landeo finds compatible roles and sends your résumé only to verified application emails.")}</p></div>
        <span className={`auto-apply-state ${form?.enabled ? "active" : "paused"}`}><i />{form?.enabled ? localized(locale, "Activo", "Active") : localized(locale, "Pausado", "Paused")}</span>
      </header>
      <div className="auto-apply-quick-actions">
        {form?.enabled
          ? <button type="button" className="button button-primary" disabled={saving} onClick={() => void runNow()}>{saving?localized(locale,"Procesando…","Working…"):localized(locale,"Buscar ahora","Search now")}</button>
          : <a className="button button-primary" href="#auto-apply-preferences">{localized(locale,"Configurar Auto Apply","Set up Auto Apply")}</a>}
        <a className="button button-ghost" href="#auto-apply-results">{localized(locale,"Ver resultados","View results")}</a>
        {runFeedback && form?.enabled && <p className={`auto-apply-quick-message ${runFeedback.error?"form-error":"form-success"}`} role={runFeedback.error?"alert":"status"}>{runFeedback.message}</p>}
      </div>
      <section id="auto-apply-results" className="auto-apply-results" aria-labelledby="auto-apply-results-title" tabIndex={-1}>
        <h2 id="auto-apply-results-title" className="auto-apply-results-heading">{localized(locale,"Resultados de Auto Apply","Auto Apply results")}</h2>
        <div className="auto-apply-summary" aria-live="polite">
          {statItems.map(([label, value]) => <article key={String(label)}><span>{label}</span><strong>{value}</strong></article>)}
        </div>
        {dashboard && (form?.enabled || dashboard.lastRun)
          ? <AutoApplyLive locale={locale} dashboard={dashboard} searching={saving && Boolean(form?.enabled)} missing={form?.enabled && !readiness.ready?readiness.missing:[]}/>
          : dashboard && <p className="auto-apply-results-heading">{localized(locale,"Aquí verás el resultado de la primera búsqueda al activar Auto Apply.","Your first search results will appear here after you enable Auto Apply.")}</p>}
      </section>
      <div className="auto-apply-grid">
        <section id="auto-apply-preferences" className="auto-apply-form-card auto-apply-results" tabIndex={-1} aria-labelledby="auto-apply-preferences-title">
          <div className="auto-apply-section-heading"><span className="overline">{localized(locale,"1 · PREFERENCIAS","1 · PREFERENCES")}</span><h2 id="auto-apply-preferences-title">{localized(locale, "Define dónde debe postularte Landeo", "Tell Landeo where to apply")}</h2></div>
          {loading ? <p className="inline-loading" role="status">{localized(locale, "Cargando configuración…", "Loading settings…")}</p> : !form ? <div role="alert"><p>{localized(locale,"No pudimos cargar tus preferencias.","We couldn’t load your preferences.")}</p><button type="button" className="button button-secondary" onClick={()=>{setLoading(true);void refresh()}}>{localized(locale,"Reintentar","Retry")}</button></div> : <div className="auto-apply-fields">
            <label className="wide"><span>{localized(locale, "Puestos objetivo", "Target roles")}</span><small>{localized(locale, "Sepáralos con comas", "Separate with commas")}</small><input ref={rolesRef} value={drafts.roles} onChange={(event) => updateList("roles",event.target.value)} placeholder="Full Stack Developer, Frontend Engineer" /></label>
            <label><span>{localized(locale, "Ubicaciones", "Locations")}</span><input value={drafts.locations} onChange={(event) => updateList("locations",event.target.value)} placeholder={localized(locale, "Barcelona, Madrid, Remoto", "Barcelona, Madrid, Remote")} /></label>
            <label><span>{localized(locale, "Sectores", "Industries")}</span><input value={drafts.industries} onChange={(event) => updateList("industries",event.target.value)} placeholder={localized(locale, "SaaS, Tecnología, Farmacéutica", "SaaS, Technology, Pharma")} /></label>
            <fieldset><legend>{localized(locale, "Modalidad", "Work setup")}</legend>{["Remoto", "Híbrido", "Presencial"].map((mode) => <label key={mode}><input type="checkbox" checked={form.workModes.includes(mode)} onChange={(event) => update("workModes", event.target.checked ? [...form.workModes, mode] : form.workModes.filter((item) => item !== mode))} /><span>{mode}</span></label>)}</fieldset>
            <fieldset><legend>{localized(locale, "Nivel", "Seniority")}</legend>{["Prácticas", "Junior", "Mid", "Senior"].map((level) => <label key={level}><input type="checkbox" checked={form.seniorityLevels.includes(level)} onChange={(event) => update("seniorityLevels", event.target.checked ? [...form.seniorityLevels, level] : form.seniorityLevels.filter((item) => item !== level))} /><span>{level}</span></label>)}</fieldset>
            <label><span>{localized(locale, "Coincidencia mínima", "Minimum match")} · {form.minimumMatch}%</span><input type="range" min="50" max="95" step="5" value={form.minimumMatch} onChange={(event) => update("minimumMatch", Number(event.target.value))} /></label>
            <label><span>{localized(locale, "Máximo diario", "Daily maximum")}</span><select value={form.dailyLimit} onChange={(event) => update("dailyLimit", Number(event.target.value))}>{[1,2,3,4,5,6,7,8,9,10].map((value) => <option key={value} value={value}>{value} {localized(locale, "candidaturas", "applications")}</option>)}</select><small>{localized(locale, "Starter: hasta 3 al día · Pro y Sprint: hasta 10", "Starter: up to 3 a day · Pro and Sprint: up to 10")}</small></label>
            <label className="wide auto-apply-consent"><input type="checkbox" checked={form.broadenSearch===true} onChange={(event) => update("broadenSearch", event.target.checked)} /><span><strong>{localized(locale,"Ampliar a ofertas cercanas","Include nearby jobs")}</strong> — {localized(locale,"si no hay suficientes ofertas que cumplan todos tus filtros, también aplicaremos a puestos relacionados con tu perfil (otro nivel, sector o modalidad), sin superar tu máximo diario. Nunca a empresas excluidas.","if not enough jobs match all your filters, we will also apply to roles related to your profile (other level, industry or work setup), within your daily maximum. Never to excluded companies.")}</span></label>
            <label className="wide"><span>{localized(locale, "Empresas excluidas", "Excluded companies")}</span><input value={drafts.excludedCompanies} onChange={(event) => updateList("excludedCompanies",event.target.value)} placeholder={localized(locale, "Empresa A, Empresa B", "Company A, Company B")} /></label>
          </div>}
        </section>
        <aside className="auto-apply-control-card">
          <span className="overline">2 · CONTROL</span><h2>{localized(locale, "Tú decides cuándo funciona", "You're always in control")}</h2>
          <ul><li>✓ {localized(locale, "Solo canales de email oficiales y verificados", "Verified official email channels only")}</li><li>✓ {localized(locale, "Sin duplicados y con límite diario", "No duplicates and a daily limit")}</li><li>✓ {localized(locale, "Carta personalizada en el idioma de la oferta", "A personalized letter in the job's language")}</li><li>✓ {localized(locale, "Puedes pausarlo en cualquier momento", "Pause it at any time")}</li></ul>
          <div className="auto-apply-requirements" ref={requirementsRef} tabIndex={-1} aria-label={localized(locale,"Requisitos de activación","Activation requirements")}>
            <strong>{localized(locale,"Antes de activar","Before enabling")}</strong>
            <p><span aria-hidden="true">{pro?"✓":"○"}</span> {localized(locale,"Suscripción activa","Active subscription")} {!pro&&<Link href="/pricing">{localized(locale,"Ver planes","View plans")} →</Link>}</p>
            <p><span aria-hidden="true">{readiness.ready?"✓":"○"}</span> {localized(locale,"Perfil y CV completos","Complete profile and résumé")} {!readiness.ready&&<Link href="/app/profile/universal">{localized(locale,"Completar perfil","Complete profile")} →</Link>}</p>
            {!readiness.ready&&<small>{localized(locale,`Falta: ${readiness.missing.join(", ")}.`,"Complete the missing details and application consents in your universal profile.")}</small>}
            <p><span aria-hidden="true">{form?.roles.length?"✓":"○"}</span> {localized(locale,"Al menos un puesto objetivo","At least one target role")}</p>
          </div>
          <label className="auto-apply-consent"><input ref={consentRef} type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>{localized(locale, "Autorizo a Landeo a enviar mi CV y carta personalizada a las ofertas que cumplan estas preferencias.", "I authorize Landeo to send my résumé and personalized letter to jobs matching these preferences.")}</span></label>
          {!confirmed&&<p className="auto-apply-activation-hint" id="auto-apply-activation-hint">{localized(locale,"Marca la autorización anterior para permitir el envío automático.","Check the authorization above to allow automatic applications.")}</p>}
          {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
          <div className="auto-apply-actions"><button className="button button-ghost" type="button" disabled={saving || !form} onClick={() => void save(false)}>{form?.enabled ? localized(locale, "Pausar", "Pause") : localized(locale, "Guardar", "Save")}</button><button className="button button-primary" type="button" disabled={saving || !form || loading} aria-describedby={!confirmed?"auto-apply-activation-hint":undefined} onClick={() => void save(true)}>{saving ? localized(locale, "Procesando…", "Working…") : form?.enabled ? localized(locale, "Guardar y buscar", "Save and search") : localized(locale, "Activar Auto Apply", "Enable Auto Apply")}</button></div>
          {dashboard?.lastRun && <small className="auto-apply-last-run">{localized(locale, "Última ejecución", "Last run")}: {new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(dashboard.lastRun.startedAt))}{dashboard.lastRun.errorMessage ? ` · ${dashboard.lastRun.errorMessage}` : ""}</small>}
        </aside>
      </div>
    </div>
  );
}

// Live activity panel: shows that Auto Apply is on, what it is doing now, when it searches next and what
// previous searches found. Only real data is shown; the animation reflects the scheduled/active state.
function AutoApplyLive({locale,dashboard,searching,missing=[]}:{locale:DashboardLocale;dashboard:AutoApplyDashboard;searching:boolean;missing?:string[]}){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer)},[]);
  const {settings,lastRun}=dashboard,runs=dashboard.recentRuns??[];
  const running=searching||(lastRun?.status==="running"&&now-new Date(lastRun.startedAt).getTime()<10*60_000);
  const steps=[localized(locale,"Analizando tu perfil y tu CV","Reading your profile and résumé"),localized(locale,"Buscando ofertas nuevas","Searching new jobs"),localized(locale,"Calculando compatibilidad","Scoring your match"),localized(locale,"Preparando candidaturas","Preparing applications")];
  const step=Math.floor(now/2200)%steps.length;
  const ago=(iso:string)=>{
    const seconds=Math.max(0,Math.round((now-new Date(iso).getTime())/1000));
    if(seconds<60)return localized(locale,"hace unos segundos","a few seconds ago");
    const minutes=Math.round(seconds/60);if(minutes<60)return localized(locale,`hace ${minutes} min`,`${minutes} min ago`);
    const hours=Math.round(minutes/60);if(hours<24)return localized(locale,`hace ${hours} h`,`${hours} h ago`);
    const days=Math.round(hours/24);return localized(locale,`hace ${days} d`,`${days} d ago`);
  };
  const remaining=settings.nextRunAt?new Date(settings.nextRunAt).getTime()-now:null;
  const countdown=remaining===null?localized(locale,"La primera búsqueda se hará en unos minutos","The first search will start in a few minutes"):remaining<=0?localized(locale,"La próxima búsqueda empieza en unos minutos","The next search starts in a few minutes"):(()=>{const total=Math.floor(remaining/1000),h=Math.floor(total/3600),m=Math.floor(total%3600/60),sec=total%60;return localized(locale,`Próxima búsqueda en ${h?`${h} h `:""}${m} min ${String(sec).padStart(2,"0")} s`,`Next search in ${h?`${h} h `:""}${m} min ${String(sec).padStart(2,"0")} s`)})();
  const describe=(run:NonNullable<AutoApplyDashboard["recentRuns"]>[number])=>{
    if(run.status==="running")return localized(locale,"Buscando…","Searching…");
    if(run.status==="failed")return run.errorMessage||localized(locale,"La búsqueda no se completó","The search did not complete");
    if(run.status==="skipped")return run.errorMessage||localized(locale,"Búsqueda omitida","Search skipped");
    if(run.matched===0)return localized(locale,"Sin ofertas compatibles con tus filtros","No jobs matched your filters");
    return localized(locale,`${run.matched} compatibles · ${run.sent} enviadas${run.failed?` · ${run.failed} fallidas`:""}`,`${run.matched} matched · ${run.sent} sent${run.failed?` · ${run.failed} failed`:""}`);
  };
  const finished=lastRun&&lastRun.status!=="running"?lastRun:null;
  const emptyHint=finished&&finished.status==="completed"&&dashboard.stats.matched===0;
  return <section className="auto-apply-live" aria-label={localized(locale,"Actividad en vivo","Live activity")}>
    <div className={`auto-apply-radar${running?" busy":""}`} aria-hidden="true"><i/><i/><i/><b/></div>
    <div className="auto-apply-live-main">
      <span className="overline">{settings.enabled?localized(locale,"EN VIVO","LIVE"):localized(locale,"HISTORIAL","HISTORY")}</span>
      <h2 aria-live="polite">{running?steps[step]+"…":settings.enabled?localized(locale,"Vigilando ofertas nuevas para ti","Watching for new jobs for you"):localized(locale,"Auto Apply pausado","Auto Apply paused")}</h2>
      {running
        ?<ol className="auto-apply-steps">{steps.map((label,index)=><li key={label} className={index<step?"done":index===step?"current":""}>{label}</li>)}</ol>
        :settings.enabled&&<p className="auto-apply-countdown">{countdown}</p>}
      {!running&&finished&&runs[0]&&<p className="auto-apply-live-last">{localized(locale,"Última búsqueda","Last search")} {ago(finished.completedAt??finished.startedAt)}: {describe(runs[0])}</p>}
      {missing.length>0&&<p className="auto-apply-live-hint auto-apply-live-missing" role="alert">{localized(locale,`Necesitamos más información para seguir buscando: ${missing.join(", ")}.`,"We need more information to keep searching.")} <Link href="/app/profile/universal">{localized(locale,"Completar perfil","Complete profile")} →</Link></p>}
      {!running&&runs[0]&&runs[0].status==="completed"&&<p className="auto-apply-funnel" aria-label={localized(locale,"Resultado de la última búsqueda","Last search funnel")}>
        <span><strong>{runs[0].eligible}</strong>{localized(locale,"con email verificado","with verified email")}</span>→<span><strong>{runs[0].reviewed}</strong>{localized(locale,"activas revisadas","active reviewed")}</span>→<span><strong>{runs[0].matched}</strong>{localized(locale,"compatibles contigo","matching you")}</span>→<span><strong>{runs[0].sent}</strong>{localized(locale,"enviadas","sent")}</span>
      </p>}
      {!running&&emptyHint&&<p className="auto-apply-live-hint">{localized(locale,`Solo se envía a ofertas con correo oficial verificado y compatibilidad de al menos ${settings.minimumMatch}%. Prueba a bajar la coincidencia mínima o ampliar ubicaciones y puestos.`,`We only apply to jobs with a verified official email and a match of at least ${settings.minimumMatch}%. Try lowering the minimum match or widening locations and roles.`)}</p>}
    </div>
    {runs.length>0&&<ul className="auto-apply-feed" aria-label={localized(locale,"Búsquedas recientes","Recent searches")}>
      {runs.slice(0,5).map((run,index)=><li key={`${run.startedAt}-${index}`} className={run.status}><time dateTime={run.startedAt}>{ago(run.startedAt)}</time><span>{describe(run)}</span></li>)}
    </ul>}
  </section>;
}

function DemoUnavailable({ locale }: { locale: DashboardLocale }) {
  return (
    <>
      <header className="view-header">
        <div>
          <span className="overline">DEMO</span>
          <h1>{localized(locale, "Disponible en tu cuenta", "Available in your account")}</h1>
          <p>
            {localized(
              locale,
              "Esta sección usa datos reales. En la demo puedes explorar Empleos y Candidaturas.",
              "This section uses real data. The demo covers Jobs and Applications.",
            )}
          </p>
        </div>
      </header>
    </>
  );
}

function ApplicationsView({
  user,
  locale,
  demo = false,
  targetId,
  onSelectApplication,
}: {
  user: User | null;
  locale: DashboardLocale;
  demo?: boolean;
  targetId: string | null;
  onSelectApplication: () => void;
}) {
  const t = dashboardCopy[locale];
  const [items, setItems] = useState<LiveApplication[]>([]);
  const [selected, setSelected] = useState<LiveApplication | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | TrackingStage>(
    "all",
  );
  const [deliveryFilter, setDeliveryFilter] = useState<"all" | DeliveryKey>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [trackingNotes, setTrackingNotes] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextActionAt, setNextActionAt] = useState("");
  const [savingTracking, setSavingTracking] = useState(false);
  const [trackingSaved, setTrackingSaved] = useState(false);
  const detailRef = useRef<HTMLElement | null>(null);
  const scrolledTargetRef = useRef<string | null>(null);
  const appliedTargetRef = useRef<string | null>(null);
  const refresh = useCallback(async () => {
    if (demo) {
      // Keep local edits to demo applications; only seed them once.
      setItems((current) => current.length ? current : marketingDemoApplications());
      setSelected((current) => current ?? marketingDemoApplications()[0] ?? null);
      setLoading(false);
      return;
    }
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const next = await loadApplications();
      setItems(next);
      // Jump to a linked application once; afterwards polls keep whatever the
      // user has selected instead of pulling them back to the link target.
      const target = targetId && appliedTargetRef.current !== targetId
        ? next.find((item) => item.id === targetId)
        : undefined;
      if (target) appliedTargetRef.current = targetId;
      setSelected(
        (current) =>
          target ??
          next.find((item) => item.id === current?.id) ?? next[0] ?? null,
      );
      setError("");
    } catch (value) {
      setError(
        value instanceof Error
          ? value.message
          : localized(
              locale,
              "No pudimos cargar las candidaturas.",
              "We couldn’t load your applications.",
            ),
      );
    } finally {
      setLoading(false);
    }
  }, [demo, user, locale, targetId]);
  useEffect(() => {
    refresh();
  }, [refresh]);
  // A poll landing mid-save would overwrite the optimistic stage with stale data.
  useVisibleInterval(refresh, 15_000, !demo && !savingTracking);
  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (deliveryFilter !== "all" && deliveryState(item, locale).key !== deliveryFilter) return false;
        if (statusFilter === "all") return true;
        return item.tracking.stage === statusFilter;
      }),
    [items, statusFilter, deliveryFilter, locale],
  );
  useEffect(() => {
    if (!filteredItems.some((item) => item.id === selected?.id)) {
      setSelected(filteredItems[0] ?? null);
    }
  }, [filteredItems, selected?.id]);
  useEffect(() => {
    if (
      !loading && targetId && selected?.id === targetId &&
      scrolledTargetRef.current !== targetId &&
      window.matchMedia("(max-width: 760px)").matches
    ) {
      scrolledTargetRef.current = targetId;
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start" }));
    }
  }, [loading, selected?.id, targetId]);
  // Load the form only when another application is selected. Polls and saves
  // return the same application, and must not wipe notes being typed.
  useEffect(() => {
    setTrackingNotes(selected?.tracking.notes ?? "");
    setNextAction(selected?.tracking.nextAction ?? "");
    setNextActionAt(selected?.tracking.nextActionAt?.slice(0, 10) ?? "");
    setTrackingSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);
  const saveTracking = async (stage = selected?.tracking.stage) => {
    if (!selected || !stage || savingTracking) return;
    const previous = selected;
    const updatedAt = new Date().toISOString();
    const nextTracking = {
      stage,
      notes: trackingNotes,
      nextAction,
      nextActionAt: nextActionAt || null,
      updatedAt,
    };
    setSavingTracking(true);
    setTrackingSaved(false);
    setItems((current) =>
      current.map((item) =>
        item.id === selected.id ? { ...item, tracking: nextTracking } : item,
      ),
    );
    setSelected({ ...selected, tracking: nextTracking });
    try {
      if (!demo) await updateApplicationTracking(selected.id, {
        stage,
        notes: trackingNotes,
        nextAction,
        nextActionAt: nextActionAt || null,
      });
      setTrackingSaved(true);
      setError("");
    } catch (value) {
      setItems((current) =>
        current.map((item) => (item.id === previous.id ? previous : item)),
      );
      setSelected(previous);
      setError(
        value instanceof Error
          ? value.message
          : localized(
              locale,
              "No pudimos guardar el seguimiento.",
              "We couldn’t save your tracking update.",
            ),
      );
    } finally {
      setSavingTracking(false);
    }
  };
  const guide = selected ? applicationGuide(selected, locale) : null;
  if (!user && !demo)
    return (
      <SignInState
        locale={locale}
        title={localized(
          locale,
          "Inicia sesión para ver tus candidaturas",
          "Sign in to view your applications",
        )}
      />
    );
  return (
    <>
      <header className="view-header">
        <div>
          <span className="overline">
            {localized(locale, "TU PIPELINE", "YOUR PIPELINE")}
          </span>
          <h1>{localized(locale, "Mis candidaturas", "My applications")}</h1>
          <p>
            {localized(
              locale,
              "Organiza cada proceso, apunta el próximo paso y no pierdas ninguna oportunidad.",
              "Organize every process, plan the next step, and never lose track of an opportunity.",
            )}
          </p>
        </div>
        <m.button
          className="text-button saas-text-button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.96 }}
          onClick={refresh}
          disabled={loading}
          aria-busy={loading}
        >
          <span aria-hidden="true">↻</span>
          {loading
            ? localized(locale, "Actualizando…", "Refreshing…")
            : localized(locale, "Actualizar ahora", "Refresh now")}
        </m.button>
      </header>
      {(demo || user?.email?.trim().toLowerCase() === "alberto.menendez89@gmail.com") && (
        <MarketingPipelineDemo locale={locale} />
      )}
      <div className="applications-layout">
        <section className="applications-list">
          {items.length > 0 && (
            <div className="delivery-summary" role="group" aria-label={localized(locale, "Estado del envío", "Delivery status")}>
              {([
                ["all", localized(locale, "Todas", "All")],
                ["replied", localized(locale, "Con respuesta", "Replied")],
                ["sent", localized(locale, "Enviadas", "Sent")],
                ["pending", localized(locale, "Por terminar", "To finish")],
                ["processing", localized(locale, "En gestión", "In progress")],
                ["failed", localized(locale, "No enviadas", "Not sent")],
              ] as Array<["all" | DeliveryKey, string]>).map(([key, label]) => {
                const count = key === "all" ? items.length : items.filter((item) => deliveryState(item, locale).key === key).length;
                if (key !== "all" && !count) return null;
                return (
                  <button
                    type="button"
                    key={key}
                    className={`delivery-chip ${key}${deliveryFilter === key ? " active" : ""}`}
                    aria-pressed={deliveryFilter === key}
                    onClick={() => setDeliveryFilter(key)}
                  >
                    {label} <b>{count}</b>
                  </button>
                );
              })}
            </div>
          )}
          <div className="status-tabs">
            <button
              type="button"
              className={statusFilter === "all" ? "active" : ""}
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
            >
              {localized(locale, "Todas", "All")} <b>{items.length}</b>
            </button>
            {trackingStages.map((stage) => (
              <button
                type="button"
                key={stage}
                className={statusFilter === stage ? "active" : ""}
                aria-pressed={statusFilter === stage}
                onClick={() => setStatusFilter(stage)}
              >
                {trackingLabel(stage, locale)}{" "}
                <b>
                  {items.filter((item) => item.tracking.stage === stage).length}
                </b>
              </button>
            ))}
          </div>
          {loading && (
            <p className="inline-loading">
              {localized(
                locale,
                "Cargando candidaturas…",
                "Loading applications…",
              )}
            </p>
          )}
          {error && <p className="form-error">{error}</p>}
          {!loading && !filteredItems.length && (
            <div className="empty-state compact">
              <span>↗</span>
              <h2>
                {items.length
                  ? localized(
                      locale,
                      "No hay candidaturas con este estado",
                      "No applications match this status",
                    )
                  : localized(
                      locale,
                      "Aún no hay candidaturas",
                      "No applications yet",
                    )}
              </h2>
              <p>
                {localized(
                  locale,
                  "Desliza una oferta a la derecha para empezar.",
                  "Swipe a job to the right to get started.",
                )}
              </p>
            </div>
          )}
          {filteredItems.map((application, position) => (
            <m.button
              key={application.id}
              className={`application-row ${selected?.id === application.id ? "selected" : ""}`}
              initial={{ opacity: 0, y: 9 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(position, 8) * 0.035 }}
              whileHover={{ x: 3 }}
              whileTap={{ scale: 0.99 }}
              onClick={() => {
                onSelectApplication();
                setSelected(application);
                setCopied(false);
              }}
            >
              <span className="company-initials">
                {initials(application.job.company)}
              </span>
              <div className="application-title">
                <strong>{application.job.title}</strong>
                <span>
                  {application.job.company} · {application.job.location}
                </span>
                <small>
                  {new Intl.DateTimeFormat(locale, {
                    dateStyle: "medium",
                  }).format(new Date(application.updatedAt))}
                </small>
              </div>
              {(() => {
                const delivery = deliveryState(application, locale);
                return delivery.key === "sent" ? (
                  <span className={`tracking-badge ${application.tracking.stage}`}>
                    {application.tracking.updatedAt ? trackingLabel(application.tracking.stage, locale) : delivery.label}
                  </span>
                ) : (
                  <span className={`delivery-badge ${delivery.key}`}>{delivery.label}</span>
                );
              })()}
            </m.button>
          ))}
        </section>
        <aside className="application-detail" ref={detailRef}>
          <AnimatePresence mode="wait" initial={false}>
            {selected ? (
              <m.div
                key={selected.id}
                className="application-detail-content"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                transition={{ duration: 0.2 }}
              >
                {(() => {
                  const delivery = deliveryState(selected, locale);
                  return delivery.key === "sent" ? (
                    <span className={`tracking-badge ${selected.tracking.stage}`}>
                      {selected.tracking.updatedAt ? trackingLabel(selected.tracking.stage, locale) : delivery.label}
                    </span>
                  ) : (
                    <span className={`delivery-badge ${delivery.key}`}>{delivery.label}</span>
                  );
                })()}
                <h2>{selected.job.title}</h2>
                <p>
                  {selected.job.company} · {selected.job.location}
                </p>
                {guide && (
                  <section className={`application-guide ${guide.tone}`} aria-label={localized(locale, "Guía de la candidatura", "Application guide")}>
                    <div className="application-guide-intro">
                      <span className="overline">{localized(locale, "SITUACIÓN ACTUAL", "CURRENT SITUATION")}</span>
                      <h3>{guide.title}</h3>
                      <p>{guide.description}</p>
                    </div>
                    <div className="application-guide-facts">
                      <div>
                        <span>{localized(locale, "¿De quién depende ahora?", "Who is it waiting on?")}</span>
                        <strong>{guide.waitingOn}</strong>
                      </div>
                      <div>
                        <span>{selected.tracking.nextAction
                          ? localized(locale, "Tu próximo paso guardado", "Your saved next step")
                          : localized(locale, "Qué hacer ahora", "What to do now")}</span>
                        <strong>{selected.tracking.nextAction || guide.nextStep}</strong>
                        {selected.tracking.nextActionAt && (
                          <small>{new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(`${selected.tracking.nextActionAt.slice(0, 10)}T12:00:00`))}</small>
                        )}
                      </div>
                    </div>
                    {(selected.status === "queued" || selected.status === "processing") && deliveryState(selected, locale).ageDays >= 7 && (() => {
                      const url = String(selected.job.metadata?.canonical_apply_url ?? selected.job.metadata?.source_url ?? "");
                      return /^https?:\/\//.test(url) ? (
                        <a className="application-guide-action" href={url} target="_blank" rel="noreferrer">
                          {localized(locale, "Aplicar yo directamente en la web", "Apply directly on the company site")}
                        </a>
                      ) : null;
                    })()}
                    {selected.status === "action_required" && selected.actionUrl && (
                      <a className="application-guide-action" href={selected.actionUrl} target="_blank" rel="noreferrer">
                        {t.paywall.official}
                      </a>
                    )}
                    {selected.replies.length > 0 && (
                      <div className="application-replies">
                        <span className="overline">{localized(locale, "RESPUESTAS DE LA EMPRESA", "COMPANY REPLIES")}</span>
                        {selected.replies.map((reply) => (
                          <article key={reply.id} className={`application-reply ${reply.kind}`}>
                            <header>
                              <strong>
                                {reply.kind === "reply"
                                  ? localized(locale, "Respuesta", "Reply")
                                  : reply.kind === "auto_reply"
                                    ? localized(locale, "Respuesta automática", "Automatic reply")
                                    : localized(locale, "Aviso de no entrega", "Delivery failure notice")}
                              </strong>
                              <small>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(reply.receivedAt))}</small>
                            </header>
                            {reply.senderName || reply.senderDomain ? <p className="application-reply-from">{[reply.senderName, reply.senderDomain].filter(Boolean).join(" · ")}</p> : null}
                            {reply.subject ? <p className="application-reply-subject">{reply.subject}</p> : null}
                            {reply.preview ? <p className="application-reply-preview">{reply.preview}</p> : null}
                            {reply.kind === "reply" && (
                              <small className="application-reply-note">{localized(locale, "Te la hemos reenviado a tu correo; contesta desde ahí.", "We forwarded it to your inbox; answer from there.")}</small>
                            )}
                          </article>
                        ))}
                      </div>
                    )}
                    <div className="application-guide-meta">
                      <span>{localized(locale, "Envío", "Delivery")}: {t.status[selected.status as keyof typeof t.status] ?? selected.status}</span>
                      <span>{guide.source === "personal"
                        ? localized(locale, "Etapa indicada por ti", "Stage set by you")
                        : localized(locale, "Según el estado registrado", "Based on recorded status")}</span>
                    </div>
                  </section>
                )}
                <section className="tracking-panel">
                  <div className="tracking-panel-heading">
                    <div>
                      <span className="overline">
                        {localized(locale, "SEGUIMIENTO", "TRACKING")}
                      </span>
                      <h3>
                        {localized(
                          locale,
                          "¿En qué punto está?",
                          "Where does it stand?",
                        )}
                      </h3>
                    </div>
                    {trackingSaved && (
                      <small>{localized(locale, "✓ Guardado", "✓ Saved")}</small>
                    )}
                  </div>
                  <div
                    className="tracking-stages"
                    role="group"
                    aria-label={localized(
                      locale,
                      "Etapa de la candidatura",
                      "Application stage",
                    )}
                  >
                    {trackingStages.map((stage, index) => (
                      <button
                        type="button"
                        key={stage}
                        className={
                          selected.tracking.stage === stage ? "active" : ""
                        }
                        aria-pressed={selected.tracking.stage === stage}
                        disabled={savingTracking}
                        onClick={() => saveTracking(stage)}
                      >
                        <i>{index + 1}</i>
                        <span>{trackingLabel(stage, locale)}</span>
                      </button>
                    ))}
                  </div>
                  <div className="tracking-fields">
                    <label>
                      <span>
                        {localized(locale, "Próxima acción", "Next action")}
                      </span>
                      <input
                        value={nextAction}
                        maxLength={240}
                        onChange={(event) => {
                          setNextAction(event.target.value);
                          setTrackingSaved(false);
                        }}
                        placeholder={localized(
                          locale,
                          "Ej. Preparar entrevista técnica",
                          "E.g. Prepare technical interview",
                        )}
                      />
                    </label>
                    <label>
                      <span>{localized(locale, "Fecha", "Date")}</span>
                      <input
                        type="date"
                        value={nextActionAt}
                        onChange={(event) => {
                          setNextActionAt(event.target.value);
                          setTrackingSaved(false);
                        }}
                      />
                    </label>
                  </div>
                  <label className="tracking-notes">
                    <span>
                      {localized(locale, "Notas privadas", "Private notes")}
                    </span>
                    <textarea
                      value={trackingNotes}
                      maxLength={4000}
                      rows={4}
                      onChange={(event) => {
                        setTrackingNotes(event.target.value);
                        setTrackingSaved(false);
                      }}
                      placeholder={localized(
                        locale,
                        "Contacto, preguntas, feedback o detalles que quieras recordar…",
                        "Contacts, questions, feedback, or anything you want to remember…",
                      )}
                    />
                  </label>
                  <button
                    type="button"
                    className="button button-primary tracking-save"
                    disabled={savingTracking}
                    onClick={() => saveTracking()}
                  >
                    {savingTracking
                      ? localized(locale, "Guardando…", "Saving…")
                      : localized(
                          locale,
                          "Guardar seguimiento",
                          "Save tracking",
                        )}
                  </button>
                </section>
                <div className="status-explain">
                  <strong>
                    {localized(
                      locale,
                      "Estado del envío",
                      "Delivery status",
                    )}
                    :{" "}
                    {t.status[selected.status as keyof typeof t.status] ??
                      selected.status}
                  </strong>
                  <span>
                    {selected.errorMessage
                      ? selected.errorMessage
                      : selected.requiredFields.length
                        ? `${localized(locale, "Necesitamos", "Required")}: ${selected.requiredFields.join(", ")}`
                      : selected.deliveryStatus
                        ? `${localized(locale, "Entrega", "Delivery")}: ${selected.deliveryStatus}`
                        : localized(
                            locale,
                            "Consulta la cronología para ver el último cambio.",
                            "Check the timeline for the latest update.",
                          )}
                  </span>
                </div>
                {selected.coverLetter ? (
                  <section className="application-cover-letter is-visible">
                    <header>
                      <span>
                        <b>
                          ✦{" "}
                          {localized(
                            locale,
                            "Carta personalizada",
                            "Personalized cover letter",
                          )}
                        </b>
                        <small>
                          {selected.coverLetterGeneratedAt
                            ? `${localized(locale, "Generada", "Generated")} ${new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(selected.coverLetterGeneratedAt))}`
                            : localized(
                                locale,
                                "Lista para esta oferta",
                                "Ready for this job",
                              )}
                        </small>
                      </span>
                      <em>{coverLetterUsageCopy(locale, selected.coverLetterUsageStatus)}</em>
                    </header>
                    <div>
                      <p>{selected.coverLetter}</p>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(
                            selected.coverLetter ?? "",
                          );
                          setCopied(true);
                        }}
                      >
                        {copied
                          ? localized(locale, "✓ Copiada", "✓ Copied")
                          : localized(locale, "Copiar carta", "Copy letter")}
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="application-cover-letter is-empty">
                    <header>
                      <span><b>✦ {localized(locale, "Carta personalizada", "Personalized cover letter")}</b><small>{localized(locale, "No se generó una carta para esta candidatura.", "No letter was generated for this application.")}</small></span>
                    </header>
                    <Link href="/app/cover-letter">{localized(locale, "Configurar carta con IA →", "Set up AI cover letters →")}</Link>
                  </section>
                )}
                <h3>{localized(locale, "Cronología", "Timeline")}</h3>
                <ol className="timeline">
                  {selected.events.length ? (
                    selected.events.map((event, eventIndex) => (
                      <li
                        key={event.id}
                        className={
                          eventIndex === selected.events.length - 1
                            ? "current"
                            : "done"
                        }
                      >
                        <i />
                        <div>
                          <strong>{event.message}</strong>
                          <small>
                            {new Intl.DateTimeFormat(locale, {
                              dateStyle: "medium",
                              timeStyle: "short",
                            }).format(new Date(event.createdAt))}
                          </small>
                        </div>
                      </li>
                    ))
                  ) : (
                    <li className="current">
                      <i />
                      <div>
                        <strong>
                          {localized(
                            locale,
                            "Candidatura registrada",
                            "Application recorded",
                          )}
                        </strong>
                        <small>
                          {new Intl.DateTimeFormat(locale, {
                            dateStyle: "medium",
                          }).format(new Date(selected.appliedAt))}
                        </small>
                      </div>
                    </li>
                  )}
                </ol>
                <div className="application-trust">
                  <b>i</b>
                  <p>
                    {localized(
                      locale,
                      "Landeo solo muestra “Enviada” cuando el backend ha confirmado el canal.",
                      "Landeo only shows “Sent” after the backend has confirmed the channel.",
                    )}
                  </p>
                </div>
              </m.div>
            ) : (
              <m.div
                key="empty"
                className="empty-state compact"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <p>
                  {localized(
                    locale,
                    "Selecciona una candidatura para ver su estado.",
                    "Select an application to view its status.",
                  )}
                </p>
              </m.div>
            )}
          </AnimatePresence>
        </aside>
      </div>
    </>
  );
}

function MarketingPipelineDemo({ locale }: { locale: DashboardLocale }) {
  const [applied, setApplied] = useState(100);
  const [running, setRunning] = useState(false);
  const [pulseId, setPulseId] = useState<number | null>(null);
  const pulseSequence = useRef(0);
  const tick = useCallback(() => {
    setApplied((count) => count + 1);
    pulseSequence.current += 1;
    setPulseId(pulseSequence.current);
  }, []);
  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [running, tick]);
  useEffect(() => {
    if (pulseId === null) return;
    const timer = window.setTimeout(() => setPulseId(null), 950);
    return () => window.clearTimeout(timer);
  }, [pulseId]);
  const triggerDemo = () => {
    if (!running) tick();
    setRunning(!running);
  };
  const stats = [
    { key: "applied", label: localized(locale, "Solicitudes", "Applied"), value: applied },
    { key: "screening", label: localized(locale, "En revisión", "Screening"), value: 25 },
    { key: "interview", label: localized(locale, "Entrevistas", "Interviews"), value: 6 },
    { key: "offer", label: localized(locale, "Ofertas", "Offers"), value: 1 },
  ];
  return (
    <section className="marketing-pipeline-demo" aria-label={localized(locale, "Candidaturas automáticas", "Automatic applications")}>
      <div className="marketing-pipeline-head">
        <div>
          <h2>{localized(locale, "Así avanza tu búsqueda", "See your search in motion")}</h2>
        </div>
        <button type="button" onClick={triggerDemo} aria-pressed={running} aria-label={running
          ? localized(locale, "Pausar candidaturas automáticas", "Pause automatic applications")
          : localized(locale, "Iniciar candidaturas automáticas", "Start automatic applications")}>
          <span aria-hidden="true">{running ? "Ⅱ" : "↗"}</span>
          {running
            ? "Pause autoapplying"
            : "Autoapplying"}
        </button>
      </div>
      <div className="marketing-pipeline-stats">
        {stats.map((stat, index) => (
          <div key={stat.key} className={`marketing-pipeline-stat ${stat.key}`}>
            <span>{stat.label}</span>
            <strong>{stat.value}</strong>
            {stat.key === "applied" && (
              <AnimatePresence>
                {pulseId !== null && (
                  <m.em
                    key={pulseId}
                    initial={{ opacity: 0, y: 12, scale: 0.8 }}
                    animate={{ opacity: [0, 1, 1, 0], y: [12, 0, -9, -25], scale: [0.8, 1.1, 1, 1] }}
                    exit={{ opacity: 0, y: -30 }}
                    transition={{ duration: 0.9, ease: "easeOut" }}
                    aria-hidden="true"
                  >+1</m.em>
                )}
              </AnimatePresence>
            )}
            {index < stats.length - 1 && <i aria-hidden="true">→</i>}
          </div>
        ))}
      </div>
    </section>
  );
}

function SavedView({
  user,
  locale,
}: {
  user: User | null;
  locale: DashboardLocale;
}) {
  const t = dashboardCopy[locale];
  const [items, setItems] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    loadSavedJobs()
      .then(setItems)
      .catch((value) =>
        setError(
          value instanceof Error
            ? value.message
            : localized(
                locale,
                "No pudimos cargar los guardados.",
                "We couldn’t load your saved jobs.",
              ),
        ),
      )
      .finally(() => setLoading(false));
  }, [user, locale]);
  if (!user)
    return (
      <SignInState
        locale={locale}
        title={localized(
          locale,
          "Inicia sesión para ver tus empleos guardados",
          "Sign in to view your saved jobs",
        )}
      />
    );
  return (
    <>
      <header className="view-header">
        <div>
          <span className="overline">
            {localized(locale, "TU LISTA", "YOUR LIST")}
          </span>
          <h1>{localized(locale, "Empleos guardados", "Saved jobs")}</h1>
          <p>
            {localized(
              locale,
              "Disponibles en todos tus dispositivos.",
              "Available across all your devices.",
            )}
          </p>
        </div>
      </header>
      <div className="content-narrow">
        {loading && (
          <p className="inline-loading">
            {localized(locale, "Cargando guardados…", "Loading saved jobs…")}
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
        <div className="saved-grid">
          <AnimatePresence>
            {items.map((job, position) => (
              <m.article
                className="saved-card"
                key={job.id}
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ delay: Math.min(position, 8) * 0.035 }}
                whileHover={{ y: -4 }}
              >
                <div>
                  <span className="company-initials">
                    {initials(job.company)}
                  </span>
                  <button
                    onClick={async () => {
                      await recordSwipe(job.id, "left");
                      setItems((current) =>
                        current.filter((item) => item.id !== job.id),
                      );
                    }}
                    aria-label={localized(
                      locale,
                      "Quitar de guardados",
                      "Remove from saved",
                    )}
                  >
                    ♥
                  </button>
                </div>
                <small>{job.company}</small>
                <h2>{job.title}</h2>
                <p>
                  ⌖ {job.location} ·{" "}
                  {job.workMode === "remote"
                    ? t.jobs.remote
                    : job.workMode === "hybrid"
                      ? t.jobs.hybrid
                      : t.jobs.onsite}
                </p>
                <div>
                  <span className={`mini-cap ${job.applyCapability}`}>
                    {t.capability[job.applyCapability].label}
                  </span>
                  <strong>{job.match}%</strong>
                </div>
                <Link href={`/app/jobs/${job.id}`}>
                  {localized(locale, "Ver oferta", "View job")} →
                </Link>
              </m.article>
            ))}
          </AnimatePresence>
        </div>
        {!loading && !items.length && (
          <m.div
            className="empty-state"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
          >
            <m.span
              initial={{ scale: 0.5 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 15 }}
            >
              ♡
            </m.span>
            <h2>{localized(locale, "No tienes guardados", "No saved jobs")}</h2>
            <p>
              {localized(
                locale,
                "Pulsa Guardar en el feed para añadir una oferta.",
                "Tap Save in the feed to add a job.",
              )}
            </p>
          </m.div>
        )}
      </div>
    </>
  );
}

function NotificationsView({
  user,
  locale,
  onOpenApplication,
}: {
  user: User | null;
  locale: DashboardLocale;
  onOpenApplication: (event: ReactMouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const [applications, setApplications] = useState<LiveApplication[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    loadApplications()
      .then(setApplications)
      .finally(() => setLoading(false));
  }, [user]);
  if (!user)
    return (
      <SignInState
        locale={locale}
        title={localized(
          locale,
          "Inicia sesión para ver tus notificaciones",
          "Sign in to view your notifications",
        )}
      />
    );
  const events = applications
    .flatMap((application) =>
      application.events.map((event) => ({
        ...event,
        job: application.job,
        stage: application.tracking.stage,
      })),
    )
    .sort(
      (left, right) =>
        new Date(right.createdAt).getTime() -
        new Date(left.createdAt).getTime(),
    );
  return (
    <>
      <header className="view-header">
        <div>
          <span className="overline">
            {localized(locale, "ACTUALIZACIONES REALES", "LIVE UPDATES")}
          </span>
          <h1>{localized(locale, "Notificaciones", "Notifications")}</h1>
          <p>
            {localized(
              locale,
              "Eventos registrados por tus candidaturas.",
              "Updates recorded for your applications.",
            )}
          </p>
        </div>
      </header>
      <div className="content-narrow">
        <section className="notification-list">
          {loading && (
            <p className="inline-loading">
              {localized(locale, "Cargando eventos…", "Loading updates…")}
            </p>
          )}
          {events.map((event, position) => (
            <m.a
              key={event.id}
              href={`/app/applications?application=${encodeURIComponent(event.applicationId)}`}
              onClick={(clickEvent) => onOpenApplication(clickEvent, event.applicationId)}
              aria-label={localized(
                locale,
                `Ver candidatura de ${event.job.title} en ${event.job.company}: ${trackingLabel(event.stage, locale)}`,
                `View ${event.job.title} application at ${event.job.company}: ${trackingLabel(event.stage, locale)}`,
              )}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(position, 10) * 0.035 }}
              whileHover={{ x: 3 }}
            >
              <span
                className={
                  event.type.includes("failed")
                    ? "warning"
                    : event.type.includes("sent") ||
                        event.type.includes("accepted")
                      ? "success"
                      : "info"
                }
              >
                {event.type.includes("failed")
                  ? "!"
                  : event.type.includes("sent") ||
                      event.type.includes("accepted")
                    ? "✓"
                    : "i"}
              </span>
              <div>
                <strong>
                  {event.job.title} · {event.job.company}
                </strong>
                <p>{event.message}</p>
                <span className={`tracking-badge ${event.stage}`}>
                  {trackingLabel(event.stage, locale)}
                </span>
                <small>
                  {new Intl.DateTimeFormat(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(event.createdAt))}
                </small>
              </div>
              {!event.readAt && <i />}
              <span className="notification-open" aria-hidden="true">↗</span>
            </m.a>
          ))}
          {!loading && !events.length && (
            <div className="empty-state compact">
              <span>◌</span>
              <h2>{localized(locale, "Sin novedades", "No new updates")}</h2>
              <p>
                {localized(
                  locale,
                  "Los eventos de candidatura aparecerán aquí.",
                  "Application updates will appear here.",
                )}
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function ProfileView({
  user,
  profile,
  pro,
  locale,
}: {
  user: User | null;
  profile: CandidateProfile | null;
  pro: boolean;
  locale: DashboardLocale;
}) {
  const router = useRouter();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [stripeError, setStripeError] = useState("");
  if (!user)
    return (
      <SignInState
        locale={locale}
        title={localized(
          locale,
          "Inicia sesión para gestionar tu perfil",
          "Sign in to manage your profile",
        )}
      />
    );
  const readiness = profileReadiness(profile);
  const name = displayName(user, profile, locale);
  async function signOut() {
    await createSupabaseBrowserClient().auth.signOut();
    router.push("/");
    router.refresh();
  }
  async function removeAccount() {
    const expected = locale === "es" ? "ELIMINAR" : "DELETE";
    if (deleteConfirmation.trim() !== expected) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteCurrentAccount();
      window.location.assign("/?account=deleted");
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : localized(locale, "No se pudo eliminar la cuenta.", "The account could not be deleted."),
      );
      setDeleting(false);
    }
  }
  const letterReadiness = coverLetterReadiness(profile);
  return (
    <>
      <header className="view-header">
        <div>
          <span className="overline">
            {localized(locale, "TU CUENTA REAL", "YOUR ACCOUNT")}
          </span>
          <h1>{localized(locale, "Perfil", "Profile")}</h1>
          <p>
            {localized(
              locale,
              "Gestiona tus datos, preferencias y acceso.",
              "Manage your information, preferences and access.",
            )}
          </p>
        </div>
      </header>
      <div className="profile-content">
        <section className="profile-hero">
          <span className="large-avatar">{initials(name)}</span>
          <div>
            <h2>{name}</h2>
            <p>
              {profile?.role ||
                localized(
                  locale,
                  "Completa tu profesión",
                  "Add your profession",
                )}{" "}
              · {profile?.location || user.email}
            </p>
            {pro ? (
              <span className="pro-pill">✦ Landeo Pro</span>
            ) : (
              <span className="pro-pill muted">
                {localized(locale, "Plan gratuito", "Free plan")}
              </span>
            )}
          </div>
          <Link className="profile-edit" href="/app/profile/universal">
            {localized(locale, "Editar perfil", "Edit profile")}
          </Link>
        </section>
        <div className="profile-dashboard">
          <Link href="/app/profile/universal" className="completion-card">
            <div
              className="ring"
              style={{
                background: `conic-gradient(var(--green) 0 ${readiness.percentage}%,#e4eae1 ${readiness.percentage}%)`,
              }}
            >
              <strong>{readiness.percentage}%</strong>
            </div>
            <div>
              <span className="overline">
                {localized(locale, "PERFIL UNIVERSAL", "UNIVERSAL PROFILE")}
              </span>
              <h2>
                {readiness.ready
                  ? localized(locale, "Listo para postularte", "Ready to apply")
                  : localized(
                      locale,
                      "Completa tu base de candidatura",
                      "Complete your application profile",
                    )}
              </h2>
              <p>
                {readiness.ready
                  ? localized(
                      locale,
                      "CV y consentimientos preparados.",
                      "Résumé and consents are ready.",
                    )
                  : `${localized(locale, "Falta", "Missing")}: ${readiness.missing.join(", ")}.`}
              </p>
              <b>{localized(locale, "Revisar perfil", "Review profile")} →</b>
            </div>
          </Link>
          <Link href="/app/cover-letter" className="cover-letter-shortcut">
            <span>✦</span>
            <div>
              <small>
                {localized(locale, "CARTA CON IA", "AI COVER LETTER")} ·{" "}
                {letterReadiness.percentage}%
              </small>
              <strong>
                {letterReadiness.ready
                  ? localized(
                      locale,
                      "Tu base personal está lista",
                      "Your personal profile is ready",
                    )
                  : localized(
                      locale,
                      "Prepara tu historia una sola vez",
                      "Tell your story once",
                    )}
              </strong>
              <p>
                {localized(
                  locale,
                  "Landeo la adapta a cada oferta sin inventar datos.",
                  "Landeo adapts it to every role without inventing details.",
                )}
              </p>
            </div>
            <b>→</b>
          </Link>
          <section className="settings-card">
            <h3>
              {localized(
                locale,
                "Cuenta y suscripción",
                "Account and subscription",
              )}
            </h3>
            <button
              onClick={() => {
                setStripeError("");
                // The button says Pro, so open Pro, not the plan last picked elsewhere.
                (pro ? startStripe("portal") : startStripe("checkout", "pro")).catch((error) =>
                  setStripeError(
                    error instanceof Error
                      ? error.message
                      : localized(locale, "No se pudo abrir Stripe. Inténtalo de nuevo.", "Stripe could not be opened. Please try again."),
                  ),
                );
              }}
            >
              <span>
                {pro
                  ? localized(
                      locale,
                      "Gestionar suscripción en Stripe",
                      "Manage subscription in Stripe",
                    )
                  : localized(
                      locale,
                      "Activar Landeo Pro",
                      "Activate Landeo Pro",
                    )}
              </span>
              <b>›</b>
            </button>
            {stripeError && <p className="form-error" role="alert">{stripeError}</p>}
            <Link href="/support">
              <span>
                {localized(locale, "Ayuda y soporte", "Help and support")}
              </span>
              <b>›</b>
            </Link>
            <button onClick={signOut}>
              <span>{localized(locale, "Cerrar sesión", "Sign out")}</span>
              <b>›</b>
            </button>
          </section>
          <section className="settings-card">
            <h3>{localized(locale, "Privacidad", "Privacy")}</h3>
            <Link href="/app/profile/universal#consents">
              <span>
                {localized(
                  locale,
                  "Consentimiento de candidatura",
                  "Application consent",
                )}
              </span>
              <b>{profile?.automaticConsentAt ? "✓" : "›"}</b>
            </Link>
            <Link href="/app/profile/universal#resume">
              <span>{localized(locale, "CV privado", "Private résumé")}</span>
              <b>{profile?.cvPath ? "✓" : "›"}</b>
            </Link>
            <button className="danger" type="button" onClick={() => {
              setDeleteConfirmation("");
              setDeleteError("");
              setDeleteOpen(true);
            }}>
              <span>{localized(locale, "Eliminar cuenta", "Delete account")}</span>
              <b>›</b>
            </button>
          </section>
        </div>
      </div>
      <AnimatePresence>
        {deleteOpen && (
          <m.div className="modal-backdrop account-delete-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button className="modal-scrim" aria-label={localized(locale, "Cerrar", "Close")} onClick={() => !deleting && setDeleteOpen(false)} />
            <m.section className="account-delete-dialog" role="dialog" aria-modal="true" aria-labelledby="delete-account-title" initial={{ opacity: 0, y: 18, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.98 }}>
              <span className="account-delete-icon" aria-hidden="true">!</span>
              <span className="overline">{localized(locale, "ACCIÓN IRREVERSIBLE", "IRREVERSIBLE ACTION")}</span>
              <h2 id="delete-account-title">{localized(locale, "Eliminar tu cuenta definitivamente", "Permanently delete your account")}</h2>
              <p>{localized(locale, "Cancelaremos tu suscripción y eliminaremos tu perfil, CV, preferencias, candidaturas, mensajes e integraciones. No podrás recuperar estos datos.", "We will cancel your subscription and delete your profile, résumé, preferences, applications, messages and integrations. This data cannot be recovered.")}</p>
              <label>
                {localized(locale, "Escribe ELIMINAR para confirmar", "Type DELETE to confirm")}
                <input autoFocus value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} disabled={deleting} placeholder={locale === "es" ? "ELIMINAR" : "DELETE"} />
              </label>
              {deleteError && <p className="form-error" role="alert">{deleteError}</p>}
              <div className="account-delete-actions">
                <button className="button button-ghost" type="button" onClick={() => setDeleteOpen(false)} disabled={deleting}>{localized(locale, "Conservar mi cuenta", "Keep my account")}</button>
                <button className="button account-delete-confirm" type="button" onClick={removeAccount} disabled={deleting || deleteConfirmation.trim() !== (locale === "es" ? "ELIMINAR" : "DELETE")}>{deleting ? localized(locale, "Eliminando…", "Deleting…") : localized(locale, "Eliminar definitivamente", "Delete permanently")}</button>
              </div>
            </m.section>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}

function CoverLetterView({ user, profile, locale, onSaved }: {
  user: User | null;
  profile: CandidateProfile | null;
  locale: DashboardLocale;
  onSaved: () => Promise<void>;
}) {
  if (!user) return <SignInState locale={locale} title={localized(locale, "Inicia sesión para preparar tu carta", "Sign in to prepare your cover letter")} />;
  return <GuidedCoverLetter key={user.id} profile={profile} locale={locale} onSaved={onSaved} />;
}

function UniversalProfile({
  user,
  profile,
  locale,
  onSaved,
}: {
  user: User | null;
  profile: CandidateProfile | null;
  locale: DashboardLocale;
  onSaved: () => Promise<void>;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("España");
  const [role, setRole] = useState("");
  const [authorization, setAuthorization] = useState("España");
  const [privacy, setPrivacy] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const [cv, setCv] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [profileStep, setProfileStep] = useState(0);
  const formBaseline = useRef<{ userId: string; values: ProfileFormValues } | null>(null);
  useEffect(() => {
    if (!user) return;
    const universal = profile?.universal;
    const names = (
      profile?.fullName || String(user.user_metadata?.full_name ?? "")
    ).split(/\s+/);
    const saved: ProfileFormValues = {
      firstName: universal?.firstName || names[0] || "",
      lastName: universal?.lastName || names.slice(1).join(" "),
      email: profile?.email || user.email || "",
      phone: profile?.phone || "",
      city: universal?.city || profile?.location || "",
      country: universal?.country || "España",
      role: profile?.role || "",
      authorization: universal?.workAuthorizationCountries?.[0] || "España",
      privacy: Boolean(universal?.privacyConsent),
      automatic: Boolean(universal?.automaticApplicationConsent),
    };
    // A background refresh of the profile must not wipe what is being typed.
    const previous = formBaseline.current?.userId === user.id ? formBaseline.current.values : null;
    const decision = nextProfileForm(saved, { firstName, lastName, email, phone, city, country, role, authorization, privacy, automatic }, previous);
    formBaseline.current = { userId: user.id, values: decision.baseline };
    if (!decision.apply) return;
    setFirstName(saved.firstName);
    setLastName(saved.lastName);
    setEmail(saved.email);
    setPhone(saved.phone);
    setCity(saved.city);
    setCountry(saved.country);
    setRole(saved.role);
    setAuthorization(saved.authorization);
    setPrivacy(saved.privacy);
    setAutomatic(saved.automatic);
    // The form values are intentionally read, not tracked: only a new saved profile re-runs this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile]);
  useEffect(() => {
    const stepByHash: Record<string, number> = {
      "#identity": 0,
      "#resume": 1,
      "#authorization": 2,
      "#consents": 3,
    };
    const syncHash = () => {
      const nextStep = stepByHash[window.location.hash];
      if (typeof nextStep === "number") setProfileStep(nextStep);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);
  if (!user)
    return (
      <SignInState
        locale={locale}
        title={localized(
          locale,
          "Inicia sesión para crear tu perfil universal",
          "Sign in to create your universal profile",
        )}
      />
    );
  const preview: CandidateProfile = {
    id: user.id,
    fullName: `${firstName} ${lastName}`,
    email,
    phone,
    role,
    location: city,
    skills: profile?.skills ?? [],
    workModes: profile?.workModes ?? [],
    minSalary: profile?.minSalary ?? null,
    maxSalary: profile?.maxSalary ?? null,
    cvPath: cv?.name || profile?.cvPath || null,
    universal: {
      ...(profile?.universal ?? {
        version: 1,
        addressLine: "",
        postalCode: "",
        githubUrl: "",
        websiteUrl: "",
        salaryCurrency: "EUR",
        availability: "",
        noticePeriod: "",
        visaRequirement: "No necesito visado",
        willingToRelocate: false,
        languages: [],
        lastCompany: "",
        lastTitle: "",
        yearsExperience: 0,
        generalMotivation: "",
        openToInternship: false,
        universityAgreement: "No aplica",
        firstName: "",
        lastName: "",
        city: "",
        country: "España",
        workAuthorizationCountries: [],
        privacyConsent: false,
        automaticApplicationConsent: false,
      }),
      firstName,
      lastName,
      city,
      country,
      workAuthorizationCountries: [authorization],
      privacyConsent: privacy,
      automaticApplicationConsent: automatic,
    },
    privacyConsentAt: privacy ? "now" : null,
    automaticConsentAt: automatic ? "now" : null,
    onboardingCompletedAt: profile?.onboardingCompletedAt ?? null,
  };
  const readiness = profileReadiness(preview);
  const profileSteps = locale === "es"
    ? ["Identidad y contacto", "CV privado", "Autorización laboral", "Consentimientos"]
    : ["Identity and contact", "Private résumé", "Work authorization", "Consents"];
  const stepComplete = [
    Boolean(firstName && lastName && email && phone && city && country),
    Boolean(cv || profile?.cvPath),
    Boolean(authorization),
    privacy && automatic,
  ];
  const stepContent = [
    {
      eyebrow: localized(locale, "01 · IDENTIDAD", "01 · IDENTITY"),
      title: localized(locale, "Tus datos esenciales", "Your essential details"),
      detail: localized(locale, "Esta información se reutiliza de forma segura en tus candidaturas.", "This information is securely reused across your applications."),
    },
    {
      eyebrow: localized(locale, "02 · DOCUMENTO PRIVADO", "02 · PRIVATE DOCUMENT"),
      title: localized(locale, "Añade tu CV una sola vez", "Add your résumé once"),
      detail: localized(locale, "Se guarda de forma privada y solo se utiliza cuando decides postularte.", "It stays private and is only used when you choose to apply."),
    },
    {
      eyebrow: localized(locale, "03 · ELEGIBILIDAD", "03 · ELIGIBILITY"),
      title: localized(locale, "Confirma dónde puedes trabajar", "Confirm where you can work"),
      detail: localized(locale, "Esto evita recomendarte candidaturas para las que necesitarías una autorización diferente.", "This helps avoid roles that require a different work authorization."),
    },
    {
      eyebrow: localized(locale, "04 · CONTROL Y PRIVACIDAD", "04 · CONTROL & PRIVACY"),
      title: localized(locale, "Tú decides cuándo utilizarlo", "You decide when it is used"),
      detail: localized(locale, "Revisa los permisos necesarios antes de activar tu perfil universal.", "Review the required permissions before activating your universal profile."),
    },
  ][profileStep];
  const changeProfileStep = (nextStep: number) => {
    const safeStep = Math.max(0, Math.min(3, nextStep));
    setProfileStep(safeStep);
    const hashes = ["identity", "resume", "authorization", "consents"];
    window.history.replaceState(null, "", `#${hashes[safeStep]}`);
    document.querySelector(".profile-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!firstName || !lastName || !email || !phone || !city || !country) {
      changeProfileStep(0);
      setMessage(localized(locale, "Completa primero tus datos de identidad y contacto.", "Complete your identity and contact details first."));
      return;
    }
    if (!cv && !profile?.cvPath) {
      changeProfileStep(1);
      setMessage(localized(locale, "Añade tu CV antes de guardar el perfil.", "Add your résumé before saving the profile."));
      return;
    }
    if (!authorization) {
      changeProfileStep(2);
      setMessage(localized(locale, "Indica tu autorización laboral.", "Add your work authorization."));
      return;
    }
    if (!privacy || !automatic) {
      changeProfileStep(3);
      setMessage(localized(locale, "Revisa y acepta los consentimientos necesarios.", "Review and accept the required consents."));
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      await saveProfile({
        firstName,
        lastName,
        email,
        phone,
        city,
        country,
        role,
        authorizationCountry: authorization,
        privacyConsent: privacy,
        automaticConsent: automatic,
        cv,
      });
      await onSaved();
      setMessage(
        localized(
          locale,
          "Perfil guardado de forma segura.",
          "Profile saved securely.",
        ),
      );
      if (readiness.ready) router.push("/app/jobs");
    } catch (value) {
      setMessage(
        value instanceof Error
          ? value.message
          : localized(
              locale,
              "No pudimos guardar el perfil.",
              "We couldn’t save your profile.",
            ),
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <header className="view-header universal-head">
        <div>
          <Link href="/app/profile">
            ← {localized(locale, "Volver al perfil", "Back to profile")}
          </Link>
          <span className="overline">
            {localized(
              locale,
              "PERFIL UNIVERSAL",
              "UNIVERSAL PROFILE",
            )}
          </span>
          <h1>
            {localized(
              locale,
              "Una vez. Para cada oportunidad.",
              "Once. For every opportunity.",
            )}
          </h1>
          <p>
            {localized(
              locale,
              "El CV se guarda de forma privada y solo se comparte tras tu swipe derecho.",
              "Your résumé is stored privately and only shared after your right swipe.",
            )}
          </p>
        </div>
        <div className="universal-progress">
          <strong>{readiness.percentage}%</strong>
          <span>{localized(locale, "listo", "ready")}</span>
          <progress value={readiness.percentage} max="100" />
        </div>
      </header>
      <div className="universal-layout">
        <nav className="block-nav" role="tablist" aria-label={localized(locale, "Secciones del perfil", "Profile sections")}>
          {profileSteps.map((label, index) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={profileStep === index}
              aria-controls={`profile-step-${index}`}
              className={`${profileStep === index ? "active" : ""} ${stepComplete[index] ? "done" : ""}`}
              onClick={() => changeProfileStep(index)}
            >
              <i>{stepComplete[index] ? "✓" : index + 1}</i>
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <form className="profile-form" onSubmit={submit}>
          <span className="overline">{stepContent.eyebrow}</span>
          <h2>{stepContent.title}</h2>
          <p>{stepContent.detail}</p>
          <AnimatePresence mode="wait" initial={false}>
            <m.div
              key={profileStep}
              id={`profile-step-${profileStep}`}
              className="profile-step-panel"
              role="tabpanel"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.16 }}
            >
              {profileStep === 0 && (
                <div className="form-grid" id="identity">
                  <label>{localized(locale, "Nombre", "First name")}<input required value={firstName} onChange={(event) => setFirstName(event.target.value)} /></label>
                  <label>{localized(locale, "Apellidos", "Last name")}<input required value={lastName} onChange={(event) => setLastName(event.target.value)} /></label>
                  <label>Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                  <label>{localized(locale, "Teléfono", "Phone")}<input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
                  <label>{localized(locale, "Ciudad", "City")}<input required value={city} onChange={(event) => setCity(event.target.value)} /></label>
                  <label>{localized(locale, "País", "Country")}<input required value={country} onChange={(event) => setCountry(event.target.value)} /></label>
                  <label className="full">{localized(locale, "Puesto actual", "Current role")}<input value={role} onChange={(event) => setRole(event.target.value)} /></label>
                </div>
              )}
              {profileStep === 1 && (
                <div className="profile-document-step" id="resume">
                  <label className="profile-file-drop">
                    <span aria-hidden="true">⇧</span>
                    <strong>{localized(locale, "Selecciona tu CV", "Choose your résumé")}</strong>
                    <small>{localized(locale, "PDF, DOC o DOCX · máximo 10 MB", "PDF, DOC or DOCX · 10 MB maximum")}</small>
                    <input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setCv(event.target.files?.[0] ?? null)} />
                  </label>
                  <p className={cv || profile?.cvPath ? "profile-file-current ready" : "profile-file-current"}>
                    <b>{cv || profile?.cvPath ? "✓" : "i"}</b>
                    <span><strong>{cv?.name || profile?.cvPath?.split("/").pop() || localized(locale, "Aún no has subido un CV", "No résumé uploaded yet")}</strong><small>{localized(locale, "Guardado de forma privada", "Stored privately")}</small></span>
                  </p>
                </div>
              )}
              {profileStep === 2 && (
                <div className="profile-authorization-step" id="authorization">
                  <span aria-hidden="true">◎</span>
                  <label>{localized(locale, "País o región donde puedes trabajar", "Country or region where you can work")}<input required value={authorization} onChange={(event) => setAuthorization(event.target.value)} /></label>
                  <p>{localized(locale, "Añade el mercado principal en el que tienes permiso de trabajo. Podrás ampliarlo más adelante.", "Add the primary market where you are authorized to work. You can expand it later.")}</p>
                </div>
              )}
              {profileStep === 3 && (
                <div className="consent-box profile-consent-step" id="consents">
                  <label aria-label={localized(locale, "Consentimiento de privacidad", "Privacy consent")}><input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} /><span><strong>{localized(locale, "Consentimiento de privacidad", "Privacy consent")}</strong><small>{localized(locale, "Autorizo el tratamiento de mis datos para gestionar candidaturas.", "I authorize the processing of my information to manage applications.")}</small></span></label>
                  <label aria-label={localized(locale, "Autorización de candidatura automática", "Automatic application authorization")}><input type="checkbox" checked={automatic} onChange={(event) => setAutomatic(event.target.checked)} /><span><strong>{localized(locale, "Autorización de candidatura automática", "Automatic application authorization")}</strong><small>{localized(locale, "Solo se utiliza cuando expreso intención con un swipe derecho.", "Used only when I express intent with a right swipe.")}</small></span></label>
                </div>
              )}
            </m.div>
          </AnimatePresence>
          {message && (
            <p
              className={
                /guardado|saved/i.test(message) ? "form-success" : "form-error"
              }
              role="status"
            >
              {message}
            </p>
          )}
          <div className="form-actions">
            <span>
              {readiness.ready
                ? localized(
                    locale,
                    "Perfil listo para postularte.",
                    "Profile ready to apply.",
                  )
                : `${localized(locale, "Falta", "Missing")}: ${readiness.missing.join(", ")}.`}
            </span>
            <div className="form-actions-buttons">
              {profileStep > 0 && <button className="button button-ghost" type="button" onClick={() => changeProfileStep(profileStep - 1)}>← {localized(locale, "Anterior", "Previous")}</button>}
              {profileStep < 3 ? (
                <button className="button button-primary" type="button" onClick={() => changeProfileStep(profileStep + 1)}>{localized(locale, "Continuar", "Continue")} →</button>
              ) : (
                <button className="button button-primary" type="submit" disabled={saving}>{saving ? localized(locale, "Guardando…", "Saving…") : localized(locale, "Guardar perfil →", "Save profile →")}</button>
              )}
            </div>
          </div>
        </form>
      </div>
    </>
  );
}

function SignInState({
  title,
  locale,
}: {
  title: string;
  locale: DashboardLocale;
}) {
  return (
    <>
      <header className="view-header">
        <div>
          <span className="overline">
            {localized(locale, "CUENTA LANDEO", "LANDEO ACCOUNT")}
          </span>
          <h1>{title}</h1>
          <p>
            {localized(
              locale,
              "Tus datos y decisiones se guardan de forma privada.",
              "Your information and decisions are stored privately.",
            )}
          </p>
        </div>
      </header>
      <div className="content-narrow">
        <div className="empty-state">
          <span>◎</span>
          <h2>
            {localized(locale, "Necesitas una sesión", "You need to sign in")}
          </h2>
          <p>
            {localized(
              locale,
              "Accede con email, Google o Apple.",
              "Continue with email, Google or Apple.",
            )}
          </p>
          <Link className="button button-primary" href="/login">
            {localized(locale, "Entrar", "Sign in")} →
          </Link>
        </div>
      </div>
    </>
  );
}
