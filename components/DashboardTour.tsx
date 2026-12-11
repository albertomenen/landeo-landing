"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "motion/react";
import type { DashboardLocale } from "../lib/dashboard-i18n";
import { createSupabaseBrowserClient } from "../lib/supabase/client";
import { checkoutSections } from "../lib/checkout-tour";

type TourRect = {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

type TourStep = {
  selector?: string;
  icon: string;
  eyebrow: string;
  title: string;
  body: string;
};

type CheckoutTour = {
  onStep: (view: typeof checkoutSections[number]["view"] | "jobs") => void;
  onFinish: () => void;
};

function checkoutSteps(locale: DashboardLocale): TourStep[] {
  const es = locale === "es";
  return [{
    icon: "✦",
    eyebrow: es ? "TE DAMOS LA BIENVENIDA" : "WELCOME TO LANDEO",
    title: es ? "Tu próximo trabajo está cerca" : "Your next job is closer",
    body: es ? "Recorre tu panel y descubre cómo usar cada herramienta." : "Take a tour of your dashboard and see how to use each tool.",
  }, ...checkoutSections.map(section => ({
    selector: `[data-checkout-nav="${section.view === "universal" ? "profile" : section.view}"]${["cover-letter","notifications"].includes(section.view) ? ', [data-checkout-menu]' : ''}`,
    icon: section.icon,
    eyebrow: section.where[es ? 0 : 1],
    title: section.name[es ? 0 : 1],
    body: section.instruction[es ? 0 : 1],
  }))];
}

// v2 (Dec 2026): 5 plain-language steps; shown once to everyone, including v1 viewers.
const TOUR_VERSION = "landeo-dashboard-tour-v2";
const subscribeToClient = () => () => undefined;
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

const tourCopy = {
  es: {
    guide: "Guía",
    guideLabel: "Abrir guía del dashboard",
    close: "Cerrar guía",
    skip: "Saltar guía",
    previous: "Anterior",
    next: "Siguiente",
    finish: "Empezar",
    progress: (current: number, total: number) =>
      `Paso ${current} de ${total}`,
    steps: [
      {
        icon: "✦",
        eyebrow: "ASÍ FUNCIONA LANDEO",
        title: "Tú eliges las ofertas. Landeo se postula por ti.",
        body: "Te lo enseñamos en 30 segundos.",
      },
      {
        selector: '[data-tour="job-card"]',
        icon: "↔",
        eyebrow: "1 · ELIGE",
        title: "Una oferta cada vez",
        body: "Mira puesto, salario y encaje. ¿No te convence? Pulsa Pasar y verás la siguiente. Con los filtros de la izquierda eliges país, modalidad y tipo de envío.",
      },
      {
        selector: '[data-tour="application-channel"]',
        icon: "✓",
        eyebrow: "2 · QUIÉN LA ENVÍA",
        title: "Aquí ves qué hará Landeo",
        body: "Envío directo y Auto Apply: Landeo envía la candidatura por ti y te avisa. Último clic tuyo: te preparamos la carta y tú pulsas enviar en la web de la empresa.",
      },
      {
        selector: '[data-tour="apply-action"]',
        icon: "→",
        eyebrow: "3 · POSTÚLATE",
        title: "Un toque y listo",
        body: "Pulsa Postularme (o Enter). Landeo adapta tu carta a la oferta, envía la candidatura y te enseña la siguiente.",
      },
      {
        selector: '[data-tour="applications-nav"]',
        icon: "↗",
        eyebrow: "4 · SIGUE TUS CANDIDATURAS",
        title: "Todo en un sitio",
        body: "En Candidaturas ves cuáles se han enviado, cuáles esperan tu último clic y cuándo te responde una empresa.",
      },
    ] satisfies TourStep[],
  },
  en: {
    guide: "Guide",
    guideLabel: "Open dashboard guide",
    close: "Close guide",
    skip: "Skip guide",
    previous: "Back",
    next: "Next",
    finish: "Get started",
    progress: (current: number, total: number) =>
      `Step ${current} of ${total}`,
    steps: [
      {
        icon: "✦",
        eyebrow: "HOW LANDEO WORKS",
        title: "You pick the jobs. Landeo applies for you.",
        body: "Here's how, in 30 seconds.",
      },
      {
        selector: '[data-tour="job-card"]',
        icon: "↔",
        eyebrow: "1 · PICK",
        title: "One job at a time",
        body: "Check the role, salary and match. Not for you? Tap Pass to see the next one. Use the filters on the left for country, work setup and how it's sent.",
      },
      {
        selector: '[data-tour="application-channel"]',
        icon: "✓",
        eyebrow: "2 · WHO SENDS IT",
        title: "This tells you what Landeo will do",
        body: "Direct send and Auto Apply: Landeo submits it for you and lets you know. Your final click: we prepare your letter and you hit submit on the company's site.",
      },
      {
        selector: '[data-tour="apply-action"]',
        icon: "→",
        eyebrow: "3 · APPLY",
        title: "One tap and done",
        body: "Tap Apply (or press Enter). Landeo tailors your letter to the job, sends the application and shows you the next one.",
      },
      {
        selector: '[data-tour="applications-nav"]',
        icon: "↗",
        eyebrow: "4 · TRACK IT",
        title: "Everything in one place",
        body: "Applications shows what's been sent, what's waiting for your final click and when a company replies.",
      },
    ] satisfies TourStep[],
  },
};

function visibleTarget(selector?: string) {
  if (!selector) return null;
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) => {
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        rect.right > 0 &&
        rect.bottom > 0 &&
        rect.left < window.innerWidth &&
        rect.top < window.innerHeight &&
        style.visibility !== "hidden"
      );
    },
  );
}

export function DashboardTour({
  locale,
  enabled,
  identityKey,
  autoStart = true,
  checkout,
}: {
  locale: DashboardLocale;
  enabled: boolean;
  identityKey: string;
  autoStart?: boolean;
  checkout?: CheckoutTour;
}) {
  const copy = tourCopy[locale];
  const steps = checkout ? checkoutSteps(locale) : copy.steps;
  const storageKey = `${TOUR_VERSION}-seen:${identityKey}`;
  const mounted = useSyncExternalStore(
    subscribeToClient,
    getClientSnapshot,
    getServerSnapshot,
  );
  const [open, setOpen] = useState(Boolean(checkout));
  const [index, setIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const checkedKey = useRef("");
  const panelRef = useRef<HTMLDivElement>(null);
  const step = steps[index];

  useEffect(() => {
    if (checkout || !autoStart || !mounted || !enabled || checkedKey.current === storageKey) return;
    checkedKey.current = storageKey;
    try {
      if (window.localStorage.getItem(storageKey) === "complete" ||
          window.localStorage.getItem(`${TOUR_VERSION}:${identityKey}`) === "complete") return;
    } catch { /* Account metadata also persists completion. */ }
    let cancelled = false;
    let timer: number | undefined;
    async function checkAccountCompletion() {
      if (identityKey !== "guest") {
        const { data, error } = await createSupabaseBrowserClient().auth.getUser();
        if (error || !data.user || data.user.id !== identityKey) return;
        if (data.user.user_metadata?.dashboard_tour_version === TOUR_VERSION) {
          try { window.localStorage.setItem(storageKey, "complete"); } catch { /* Optional cache. */ }
          return;
        }
      }
      if (!cancelled) timer = window.setTimeout(() => {
        setIndex(0);
        setOpen(true);
        try { window.localStorage.setItem(storageKey, "complete"); } catch { /* Optional cache. */ }
        if (identityKey !== "guest") void createSupabaseBrowserClient().auth.updateUser({
          data: { dashboard_tour_version: TOUR_VERSION, dashboard_tour_seen_at: new Date().toISOString() },
        }).catch(() => { /* Retry persistence when the guide is closed. */ });
      }, 550);
    }
    void checkAccountCompletion();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [autoStart, checkout, enabled, identityKey, mounted, storageKey]);

  useEffect(() => {
    checkout?.onStep(checkoutSections[index - 1]?.view ?? "jobs");
  }, [checkout, index]);

  const measure = useCallback(() => {
    const target = visibleTarget(step.selector);
    if (!target) {
      setTargetRect(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    setTargetRect({
      top: rect.top,
      left: rect.left,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height,
    });
  }, [step.selector]);

  useEffect(() => {
    if (!open) return;
    const target = visibleTarget(step.selector);
    if (!checkout) target?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center",
      inline: "center",
    });
    const firstMeasure = window.requestAnimationFrame(measure);
    const delayedMeasure = window.setTimeout(measure, 320);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      window.cancelAnimationFrame(firstMeasure);
      window.clearTimeout(delayedMeasure);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [checkout, measure, open, step.selector]);

  const complete = useCallback(() => {
    if (checkout) {
      checkout.onFinish();
      return;
    }
    try { window.localStorage.setItem(storageKey, "complete"); } catch { /* Optional cache. */ }
    if (identityKey !== "guest") {
      void createSupabaseBrowserClient().auth.updateUser({
        data: { dashboard_tour_version: TOUR_VERSION, dashboard_tour_seen_at: new Date().toISOString() },
      }).catch(() => { /* Local completion still prevents a repeat on this device. */ });
    }
    setOpen(false);
  }, [checkout, identityKey, storageKey]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (checkout && event.key === "Tab") {
        const buttons = panelRef.current?.querySelectorAll<HTMLButtonElement>("button");
        if (!buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === panelRef.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
      if (event.key === "Escape") complete();
      if (event.key === "ArrowRight")
        setIndex((current) => Math.min(current + 1, steps.length - 1));
      if (event.key === "ArrowLeft")
        setIndex((current) => Math.max(current - 1, 0));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [checkout, complete, open, steps.length]);

  const panelPosition = useMemo(() => {
    if (!targetRect) return undefined;
    const width = Math.min(370, window.innerWidth - 32);
    if (checkout) return {
      "--tour-left": `${Math.min(window.innerWidth - width - 16, targetRect.right + 22)}px`,
      "--tour-top": `${Math.max(16, Math.min(targetRect.top - 20, window.innerHeight - 320))}px`,
      "--tour-width": `${width}px`,
    } as CSSProperties;
    const left = Math.max(
      16,
      Math.min(targetRect.left + targetRect.width / 2 - width / 2, window.innerWidth - width - 16),
    );
    const placeAbove = targetRect.bottom + 300 > window.innerHeight && targetRect.top > 300;
    return {
      "--tour-left": `${left}px`,
      "--tour-top": placeAbove
        ? `${Math.max(16, targetRect.top - 274)}px`
        : `${Math.min(window.innerHeight - 274, targetRect.bottom + 16)}px`,
      "--tour-width": `${width}px`,
    } as CSSProperties;
  }, [checkout, targetRect]);

  if (!mounted || !enabled) return null;

  return createPortal(
    <>
      <AnimatePresence>
        {!open && (
          <m.button
            className="dashboard-tour-help"
            type="button"
            aria-label={copy.guideLabel}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => {
              setIndex(0);
              setOpen(true);
            }}
          >
            <span>?</span>
            {copy.guide}
          </m.button>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <div className={`dashboard-tour-layer${checkout ? " checkout-dashboard-tour" : ""}`}>
            <div className={`dashboard-tour-guard ${targetRect ? "" : "is-full"}`} />
            {targetRect && (
              <m.div
                className="dashboard-tour-spotlight"
                aria-hidden="true"
                initial={checkout ? false : { opacity: 0 }}
                animate={{
                  opacity: 1,
                  top: Math.max(8, targetRect.top - 7),
                  left: Math.max(8, targetRect.left - 7),
                  width: Math.min(window.innerWidth - 16, targetRect.width + 14),
                  height: targetRect.height + 14,
                }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 30 }}
              />
            )}
            <m.div
              key={index}
              ref={panelRef}
              className={`dashboard-tour-card ${targetRect ? "is-anchored" : "is-centered"}`}
              style={panelPosition}
              role="dialog"
              aria-modal="true"
              aria-labelledby="dashboard-tour-title"
              tabIndex={-1}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="dashboard-tour-top">
                <m.span
                  key={step.icon}
                  initial={{ rotate: -14, scale: 0.75 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 16 }}
                >
                  {step.icon}
                </m.span>
                <div>
                  <small>{step.eyebrow}</small>
                  <strong>{checkout ? (index > 0 ? copy.progress(index, steps.length - 1) : "") : copy.progress(index + 1, steps.length)}</strong>
                </div>
                <button type="button" aria-label={copy.close} onClick={complete}>
                  ×
                </button>
              </div>
              <div className="dashboard-tour-progress" aria-hidden="true">
                {steps.map((_, position) => (
                  <m.i
                    key={position}
                    animate={{
                      scaleX: position <= index ? 1 : 0.3,
                      opacity: position <= index ? 1 : 0.36,
                    }}
                  />
                ))}
              </div>
              <h2 id="dashboard-tour-title">{step.title}</h2>
              <p>{step.body}</p>
              <div className="dashboard-tour-actions">
                <button type="button" className="tour-skip" onClick={complete}>
                  {copy.skip}
                </button>
                <div>
                  {index > 0 && (
                    <button
                      type="button"
                      className="tour-back"
                      onClick={() => setIndex((current) => current - 1)}
                    >
                      ← {copy.previous}
                    </button>
                  )}
                  <button
                    type="button"
                    className="tour-next"
                    onClick={() => {
                      if (index === steps.length - 1) complete();
                      else setIndex((current) => current + 1);
                    }}
                  >
                  {index === steps.length - 1 ? (checkout ? (locale === "es" ? "Ir a Empleos" : "Go to Jobs") : copy.finish) : (checkout && index === 0 ? (locale === "es" ? "Empezar recorrido" : "Start tour") : copy.next)} →
                  </button>
                </div>
              </div>
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </>,
    document.body,
  );
}
