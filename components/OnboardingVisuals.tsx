"use client";

import type { CSSProperties } from "react";
import styles from "./onboarding-visuals.module.css";

type Locale = "es" | "en";

/** Briefcase whose padlock shakes, breaks and lets the documents out. */
export function UnlockedBriefcase({ className = "" }: { className?: string }) {
  return (
    <svg className={`${styles.briefcase} ${className}`.trim()} viewBox="0 0 200 170" aria-hidden="true">
      <g className={styles.caseLid}><rect x="70" y="18" width="60" height="26" rx="9" fill="none" stroke="#173b2e" strokeWidth="9"/></g>
      <g className={styles.papers}><rect x="46" y="30" width="44" height="56" rx="5" fill="#fff" stroke="#d4e3d8" strokeWidth="2"/><rect x="110" y="24" width="44" height="56" rx="5" fill="#d4f378"/><rect x="54" y="40" width="26" height="4" rx="2" fill="#245d42"/><rect x="54" y="50" width="20" height="4" rx="2" fill="#245d42" opacity=".5"/></g>
      <rect x="20" y="40" width="160" height="112" rx="16" fill="#245d42"/>
      <rect x="20" y="80" width="160" height="10" fill="#173b2e" opacity=".35"/>
      <g className={styles.lockBody}><rect x="80" y="74" width="40" height="34" rx="7" fill="#d4f378" stroke="#173b2e" strokeWidth="4"/><circle cx="100" cy="88" r="4.5" fill="#173b2e"/><rect x="98" y="90" width="4" height="10" rx="2" fill="#173b2e"/></g>
      <path className={styles.shackle} d="M87 76v-10a13 13 0 0 1 26 0v10" fill="none" stroke="#173b2e" strokeWidth="6" strokeLinecap="round"/>
      <g className={styles.sparks} stroke="#d4f378" strokeWidth="5" strokeLinecap="round"><path d="M100 30v-16"/><path d="M60 46l-12-12"/><path d="M140 46l12-12"/></g>
    </svg>
  );
}

/** Four-week path of what Landeo does after sign-up; no performance figures. */
export function FirstMonthRoadmap({ locale, intro = true }: { locale: Locale; intro?: boolean }) {
  const t = (es: string, en: string) => (locale === "es" ? es : en);
  const weeks: [string, string, string][] = [
    ["🎯", t("Semana 1", "Week 1"), t("Tu perfil queda listo y te enseñamos las ofertas que encajan contigo.", "Your profile is ready and we show you the jobs that fit you.")],
    ["🚀", t("Semana 2", "Week 2"), t("Landeo se postula por ti cada día, sin formularios.", "Landeo applies for you every day, no forms.")],
    ["📬", t("Semana 3", "Week 3"), t("Empiezan a llegar respuestas de las empresas.", "Replies from companies start to arrive.")],
    ["📅", t("Semana 4", "Week 4"), t("Tus entrevistas, organizadas en tu calendario.", "Your interviews, organised in your calendar.")],
  ];
  return (
    <div className={styles.roadmap}>
      {intro && <p>{t("Esto es lo que hace Landeo por ti, semana a semana.", "Here’s what Landeo does for you, week by week.")}</p>}
      <ol>
        {weeks.map(([icon, week, text], index) => (
          <li key={week} style={{ "--i": index } as CSSProperties}>
            <span aria-hidden="true">{icon}</span>
            <div><strong>{week}</strong><p>{text}</p></div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const visualStyles = styles;
