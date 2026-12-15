"use client";

import {experimentCookie,experimentEntry,experimentSignupQuery,experimentTag,experimentVariant} from "../lib/onboarding-experiment";
import {PAYWALL_EXPERIMENT,PAYWALL_EXPERIMENT_COOKIE} from "../lib/paywall-experiment";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  PRODUCT_EVENT_NAME,
  trackProductEvent,
  type ProductEventProperties,
} from "../lib/analytics";

type AnalyticsConsent = "granted" | "denied";
type ClarityFunction = ((...args: unknown[]) => void) & { q?: unknown[][] };
type ProductEventDetail = {
  name: string;
  properties?: ProductEventProperties;
};

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: ClarityFunction;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const CONSENT_KEY = "landeo-analytics-consent";

function startAnalytics(measurementId: string) {
  window[`ga-disable-${measurementId}`] = false;
  window.dataLayer = window.dataLayer ?? [];
  // gtag.js distinguishes Arguments commands from ordinary data-layer arrays.
  window.gtag = window.gtag ?? function () { window.dataLayer?.push(arguments); };
  const installed = document.querySelector(`script[data-landeo-ga="${measurementId}"]`);
  window.gtag("consent", installed ? "update" : "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });

  if (!installed) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.dataset.landeoGa = measurementId;
    document.head.appendChild(script);
    window.gtag("js", new Date());
    window.gtag("config", measurementId, {
      anonymize_ip: true,
      send_page_view: false,
    });
  }
}

function stopAnalytics(measurementId: string) {
  window[`ga-disable-${measurementId}`] = true;
  window.gtag?.("consent", "update", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
}

function startClarity(projectId: string) {
  if (!window.clarity) {
    window.clarity = (...args: unknown[]) => {
      if (!window.clarity) return;
      window.clarity.q = window.clarity.q ?? [];
      window.clarity.q.push(args);
    };
  }

  window.clarity("consentv2", {
    ad_Storage: "denied",
    analytics_Storage: "granted",
  });

  if (!document.querySelector(`script[data-landeo-clarity="${projectId}"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
    script.dataset.landeoClarity = projectId;
    document.head.appendChild(script);
  }
}

function stopClarity() {
  window.clarity?.("consentv2", {
    ad_Storage: "denied",
    analytics_Storage: "denied",
  });
  window.clarity?.("consent", false);
}

function browserExperimentVariant(){
  return experimentVariant(document.cookie.split("; ").find(pair=>pair.startsWith(experimentCookie+"="))?.split("=")[1]);
}

/** Paywall A/B arm (free5 / free0), set by the dashboard once the user is known. */
function paywallExperimentVariant() {
  const value=document.cookie.split("; ").find(pair=>pair.startsWith(PAYWALL_EXPERIMENT_COOKIE+"="))?.split("=")[1];
  return value==="free5"||value==="free0"?value:undefined;
}

function pageArea(pathname: string) {
  if (pathname.startsWith("/app")) return "dashboard";
  if (pathname === "/onboarding" || pathname.startsWith("/onboarding/new")) return "onboarding";
  if (pathname === "/login" || pathname === "/signup") return "authentication";
  if (pathname === "/pricing") return "pricing";
  return "landing";
}

type AnalyticsProps = {
  measurementId?: string;
  clarityId?: string;
  locale: "es" | "en";
  experimentActive?:boolean;
};

export default function GoogleAnalytics(props: AnalyticsProps) {
  const pathname = usePathname();
  return (pathname === "/onboarding-preview" || pathname.startsWith("/onboarding-preview/")) ? null : <TrackedAnalytics {...props}/>;
}

function TrackedAnalytics({
  measurementId,
  clarityId,
  locale,
  experimentActive=false,
}: AnalyticsProps) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<AnalyticsConsent | null>(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  useEffect(() => {
    // Set by /auth/callback (Google, Apple or email link). Queued until consent, then removed from the URL.
    const url = new URL(window.location.href);
    const result = url.searchParams.get("auth_result");
    if (!result) return;
    const method = url.searchParams.get("auth_method") ?? "other";
    trackProductEvent("auth_completed", {
      mode: result === "signup" ? "signup" : "login",
      provider: /^[a-z]{1,20}$/.test(method) ? method : "other",
    });
    url.searchParams.delete("auth_result");
    url.searchParams.delete("auth_method");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [pathname]);

  useEffect(() => {
    const saved = window.localStorage.getItem(CONSENT_KEY);
    if (saved === "granted" || saved === "denied") setConsent(saved);
  }, []);

  useEffect(() => {
    const shouldMask = pathname.startsWith("/app") || pathname.startsWith("/onboarding") || ["/login", "/signup"].includes(pathname);
    if (shouldMask) document.body.setAttribute("data-clarity-mask", "true");
    else document.body.removeAttribute("data-clarity-mask");
    return () => { document.body.removeAttribute("data-clarity-mask"); };
  }, [pathname]);

  useEffect(() => {
    if (consent !== "granted") return;
    // Local and preview hosts must not mix test traffic into the production property.
    if (measurementId && /(^|\.)getlandeo\.com$/.test(window.location.hostname)) {
      startAnalytics(measurementId);
      window.gtag?.("event", "page_view", {
        page_path: pathname,
        page_location: window.location.href,
        page_title: document.title,
      });
    }
    if (clarityId) {
      startClarity(clarityId);
      window.clarity?.("set", "page_area", pageArea(pathname));
      window.clarity?.("set", "language", locale);
      window.clarity?.("event", "page_view");
      const paywallVariant=paywallExperimentVariant();
      if(paywallVariant) window.clarity?.("set",PAYWALL_EXPERIMENT,paywallVariant);
      const variant=experimentActive?browserExperimentVariant():undefined;
      if(variant){
        window.clarity?.("set",experimentTag,variant);
        const fromRegularSignup=pathname==="/signup"&&experimentSignupQuery(new URLSearchParams(location.search).keys());
        if((variant==="A"&&pathname===experimentEntry)||(variant==="B"&&fromRegularSignup)){
          window.clarity?.("event","onboarding_ab_started");
        }
      }
    }
  }, [clarityId, consent, experimentActive, locale, measurementId, pathname]);

  useEffect(() => {
    if (consent !== "granted") return;
    const onProductEvent = (event: Event) => {
      const detail = (event as CustomEvent<ProductEventDetail>).detail;
      if (!detail?.name) return;
      const paywallVariant = paywallExperimentVariant();
      const properties = Object.fromEntries(
        Object.entries({...(paywallVariant ? {paywall_variant: paywallVariant} : {}), ...(detail.properties ?? {})})
          .filter(([, value]) => value !== undefined),
      );
      if (measurementId) window.gtag?.("event", detail.name, properties);
      if (clarityId) {
        if (paywallVariant) window.clarity?.("set", PAYWALL_EXPERIMENT, paywallVariant);
        for (const [key, value] of Object.entries(properties)) {
          window.clarity?.("set", `event_${key}`, String(value));
        }
        window.clarity?.("event", detail.name);
        if(experimentActive&&detail.name==="onboarding_completed"){
          const variant=browserExperimentVariant();
          if((variant==="A"&&pathname===experimentEntry+"/complete")||(variant==="B"&&pathname==="/onboarding")){
            window.clarity?.("set",experimentTag,variant);
            window.clarity?.("event","onboarding_ab_profile_saved");
          }
        }
      }
    };
    window.addEventListener(PRODUCT_EVENT_NAME, onProductEvent);
    window.__landeoAnalyticsReady = true;
    const queued = window.__landeoProductEvents ?? [];
    window.__landeoProductEvents = [];
    for (const detail of queued) {
      window.dispatchEvent(new CustomEvent(PRODUCT_EVENT_NAME, { detail }));
    }
    return () => {
      window.__landeoAnalyticsReady = false;
      window.removeEventListener(PRODUCT_EVENT_NAME, onProductEvent);
    };
  }, [clarityId, consent, experimentActive, measurementId, pathname]);

  useEffect(() => {
    // The dashboard on phones hides the floating pill and opens these settings from its menu.
    const open = () => setPreferencesOpen(true);
    window.addEventListener("landeo:cookie-settings", open);
    return () => window.removeEventListener("landeo:cookie-settings", open);
  }, []);
  if (!measurementId && !clarityId) return null;

  const copy = locale === "es"
    ? {
        title: "Tu privacidad, bajo tu control",
        body: "Usamos Google Analytics y Microsoft Clarity para entender qué partes de Landeo resultan útiles mediante estadísticas y grabaciones protegidas. No cargaremos estas herramientas hasta que lo aceptes.",
        accept: "Aceptar analítica",
        reject: "Rechazar",
        privacy: "Política de privacidad",
        settings: "Cookies",
      }
    : {
        title: "Your privacy, under your control",
        body: "We use Google Analytics and Microsoft Clarity to understand which parts of Landeo are useful through statistics and privacy-masked recordings. These tools will not load until you accept.",
        accept: "Accept analytics",
        reject: "Reject",
        privacy: "Privacy policy",
        settings: "Cookies",
      };

  function choose(nextConsent: AnalyticsConsent) {
    window.localStorage.setItem(CONSENT_KEY, nextConsent);
    setConsent(nextConsent);
    setPreferencesOpen(false);
    if (nextConsent === "denied") {
      if (measurementId) stopAnalytics(measurementId);
      if (clarityId) stopClarity();
    }
  }

  const showBanner = consent === null || preferencesOpen;

  return (
    <>
      {showBanner && (
        <section className="analytics-consent" role="dialog" aria-label={copy.title} aria-live="polite">
          <div>
            <strong>{copy.title}</strong>
            <p>{copy.body} <Link href="/privacy">{copy.privacy}</Link>.</p>
          </div>
          <div className="analytics-consent-actions">
            <button type="button" className="analytics-reject" onClick={() => choose("denied")}>{copy.reject}</button>
            <button type="button" className="analytics-accept" onClick={() => choose("granted")}>{copy.accept}</button>
          </div>
        </section>
      )}
      {consent !== null && !showBanner && (
        <button type="button" className="analytics-settings" onClick={() => setPreferencesOpen(true)}>{copy.settings}</button>
      )}
    </>
  );
}
