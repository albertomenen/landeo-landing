"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";
import type { AtsLocale, AtsReview } from "../../lib/ats-review";
import styles from "./ats-review.module.css";

export const COPY = {
  es: {
    eyebrow: "Revisión ATS gratuita",
    title: "¿Tu CV pasa los filtros automáticos?",
    lead: "La mayoría de empresas usa un ATS que lee tu CV antes que una persona. Te decimos qué ve y qué te está frenando.",
    drop: "Pulsa aquí para elegir tu CV",
    dropHelp: "o arrástralo aquí · PDF o DOCX",
    sample: "Ver un ejemplo",
    scanning: ["Leyendo tu CV como lo lee un ATS…", "Buscando columnas, tablas e imágenes…", "Comprobando tus datos de contacto…", "Calculando tu nota…"],
    scoreLabel: "Tu nota ATS",
    verdict: (score: number) => score < 50 ? "Los filtros te descartan a menudo" : score < 75 ? "Pasas algunos filtros, pero pierdes oportunidades" : "Tu CV pasa bien los filtros",
    problems: (n: number) => n === 1 ? "Hemos encontrado 1 problema" : `Hemos encontrado ${n} problemas`,
    potential: "Arreglando lo de abajo, tu CV pasaría la mayoría de filtros.",
    perfect: "No hemos encontrado problemas importantes.",
    problemsLead: "Ordenados de más a menos grave. Toca cada uno para ver cómo arreglarlo.",
    why: "Por qué importa",
    fix: "Cómo arreglarlo",
    good: "Lo que está bien",
    robot: "Así lee tu CV el filtro",
    robotLead: "Las primeras líneas, tal cual las recibe el ATS.",
    cta: "Arreglar mi CV",
    tailorCta: "Adaptarlo a cada oferta",
    tailorCtaHelp: "Tu CV ya pasa los filtros. Ahora toca destacar lo que pide cada empresa.",
    tailorEyebrow: "Siguiente nivel",
    tailorTitle: "Tu CV, adaptado a cada oferta",
    tailorLead: "Tu CV ya pasa los filtros. Lo que marca la diferencia ahora es que cada empresa vea, a la primera, lo que busca.",
    tailorNow: "Tu CV hoy",
    tailorSteps: ["Leemos la oferta y sacamos las palabras clave que busca", "Reordenamos tu experiencia para destacar lo que piden", "Te pedimos las cifras que falten para tus logros", "Enviamos esa versión con tu candidatura"],
    tailorPer: "Para cada oferta",
    tailorKeywords: "Palabras clave que ya tienes",
    tailorNote: "Sin inventar nada: solo usamos lo que ya está en tu CV o nos cuentas.",
    tailorUnlock: "Adaptar mi CV a cada oferta",
    ctaHelp: "Landeo lo reescribe en formato ATS. Sin inventar nada.",
    again: "Revisar otro CV",
    severity: { high: "Grave", medium: "Importante", low: "Mejora" },
    fixedTitle: "Así quedaría tu CV",
    fixedLead: "Una columna, una página, apartados estándar y tus logros con cifras.",
    before: "Antes",
    after: "Con Landeo",
    unlock: "Desbloquear mi CV optimizado",
    unlockHelp: "Incluido en todos los planes. Es el CV que Landeo envía en tus candidaturas.",
    exampleNote: "Vista previa de ejemplo",
    yoursNote: "Tu CV optimizado",
    fixes: {
      scanned: "lo convertimos en texto que el filtro puede leer", columns: "lo pasamos a una columna", tables: "sacamos el texto de las tablas",
      email: "añadimos tu email", headings: "ponemos apartados estándar", length: "lo dejamos en una página", personal: "quitamos los datos personales",
      images: "quitamos la foto y los iconos", numbers: "te pedimos cifras para tus logros", summary: "añadimos un resumen", phone: "añadimos tu teléfono",
    } as Record<string, string>,
    and: "y",
    alreadyGood: "Tu CV ya pasa bien los filtros. Al desbloquearlo, lo adaptamos a cada oferta con sus palabras clave.",
    lockTitle: "Lo generamos con tu información",
    lockHelp: "Mismo contenido, sin inventar nada, en formato ATS. Las cifras que falten te las preguntamos.",
    sections: ["Resumen", "Experiencia", "Educación", "Habilidades"],
    back: "Volver a mi revisión",
    error: "No hemos podido leer ese archivo. Prueba con otro PDF o DOCX.",
    demoNote: "Prototipo · datos de ejemplo",
  },
  en: {
    eyebrow: "Free ATS review",
    title: "Does your résumé pass the automatic filters?",
    lead: "Most companies use an ATS that reads your résumé before a person does. We show you what it sees and what's holding you back.",
    drop: "Click here to choose your résumé",
    dropHelp: "or drag it here · PDF or DOCX",
    sample: "See an example",
    scanning: ["Reading your résumé like an ATS…", "Looking for columns, tables and images…", "Checking your contact details…", "Calculating your score…"],
    scoreLabel: "Your ATS score",
    verdict: (score: number) => score < 50 ? "Filters often reject you" : score < 75 ? "You pass some filters but lose opportunities" : "Your résumé passes filters well",
    problems: (n: number) => n === 1 ? "We found 1 problem" : `We found ${n} problems`,
    potential: "Fix what's below and your résumé would pass most filters.",
    perfect: "We didn't find any major problems.",
    problemsLead: "From most to least serious. Tap each one to see how to fix it.",
    why: "Why it matters",
    fix: "How to fix it",
    good: "What's working",
    robot: "How the filter reads your résumé",
    robotLead: "The first lines, exactly as the ATS receives them.",
    cta: "Fix my résumé",
    tailorCta: "Tailor it to each job",
    tailorCtaHelp: "Your résumé already passes filters. Now it's about showing what each company wants.",
    tailorEyebrow: "Next level",
    tailorTitle: "Your résumé, tailored to each job",
    tailorLead: "Your résumé already passes filters. What makes the difference now is that each company sees what it wants at first glance.",
    tailorNow: "Your résumé today",
    tailorSteps: ["We read the job and pull out the keywords it asks for", "We reorder your experience to highlight what they want", "We ask you for any numbers your achievements are missing", "We send that version with your application"],
    tailorPer: "For each job",
    tailorKeywords: "Keywords you already have",
    tailorNote: "Nothing made up: we only use what's in your résumé or what you tell us.",
    tailorUnlock: "Tailor my résumé to each job",
    ctaHelp: "Landeo rewrites it in ATS format. Nothing made up.",
    again: "Review another résumé",
    severity: { high: "Critical", medium: "Important", low: "Improve" },
    fixedTitle: "Here's your résumé, fixed",
    fixedLead: "One column, one page, standard sections and your achievements with numbers.",
    before: "Before",
    after: "With Landeo",
    unlock: "Unlock my optimised résumé",
    unlockHelp: "Included in every plan. It's the résumé Landeo sends with your applications.",
    exampleNote: "Example preview",
    yoursNote: "Your optimised résumé",
    fixes: {
      scanned: "turn it into text the filter can read", columns: "move it to one column", tables: "take the text out of tables",
      email: "add your email", headings: "use standard sections", length: "fit it on one page", personal: "remove personal data",
      images: "remove the photo and icons", numbers: "ask you for numbers for your achievements", summary: "add a summary", phone: "add your phone",
    } as Record<string, string>,
    and: "and",
    alreadyGood: "Your résumé already passes filters well. Once unlocked, we tailor it to each job with its keywords.",
    lockTitle: "We build it from your information",
    lockHelp: "Same content, nothing made up, in ATS format. We'll ask you for any missing numbers.",
    sections: ["Summary", "Experience", "Education", "Skills"],
    back: "Back to my review",
    error: "We couldn't read that file. Try another PDF or DOCX.",
    demoNote: "Prototype · sample data",
  },
} as const;

export function scoreTone(score: number) {
  return score < 50 ? "low" : score < 75 ? "mid" : "high";
}

export function ScoreGauge({ score, label }: { score: number; label: string }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(reduce ? score : 0);
  const from = useRef(0);
  useEffect(() => {
    if (reduce) { from.current = score; return; }
    const controls = animate(from.current, score, { duration: 1.3, ease: [0.22, 1, 0.36, 1], onUpdate: value => setShown(Math.round(value)) });
    from.current = score;
    return () => controls.stop();
  }, [score, reduce]);
  const value = reduce ? score : shown;
  const radius = 54, circumference = 2 * Math.PI * radius;
  return (
    <div className={styles.gauge} data-tone={scoreTone(value)} role="img" aria-label={`${label}: ${score}/100`}>
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle className={styles.gaugeTrack} cx="64" cy="64" r={radius} />
        <circle className={styles.gaugeFill} cx="64" cy="64" r={radius} strokeDasharray={circumference} strokeDashoffset={circumference * (1 - value / 100)} />
      </svg>
      <div className={styles.gaugeValue} aria-hidden="true"><strong>{value}</strong><span>/100</span></div>
    </div>
  );
}


/** The scanning animation while a résumé is analysed. */
export function AtsScanning({ locale, stage }: { locale: AtsLocale; stage: number }) {
  const copy = COPY[locale];
  return (
    <div className={styles.scanning} aria-live="polite">
      <div className={styles.scanDoc} aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => <i key={index} style={{ width: `${[70, 45, 88, 62, 80, 54, 92, 40, 74][index]}%` }} />)}
        <span className={styles.scanLine} />
      </div>
      <p className={styles.scanText}>{copy.scanning[Math.min(stage, copy.scanning.length - 1)]}</p>
      <ol className={styles.scanSteps}>
        {copy.scanning.map((label, index) => <li key={label} data-state={index < stage ? "done" : index === stage ? "current" : "todo"}>{label.replace("…", "")}</li>)}
      </ol>
    </div>
  );
}

/** Score, what the parser reads, problems and strengths. */
export function AtsFindings({ review, locale }: { review: AtsReview; locale: AtsLocale }) {
  const copy = COPY[locale];
  const shown = review;
  const [open, setOpen] = useState<string | null>(review.issues[0]?.id ?? null);
  return (
    <>
      <div className={styles.scoreCard} data-tone={scoreTone(shown.score)}>
        <ScoreGauge score={shown.score} label={copy.scoreLabel} />
        <div>
          <span className={styles.eyebrow}>{copy.scoreLabel}</span>
          <h1 className={styles.verdict}>{copy.verdict(shown.score)}</h1>
          <p className={styles.lead}>{shown.issues.length ? copy.potential : copy.perfect}</p>
        </div>
      </div>

      {shown.robotView.length > 0 && (
        <div className={styles.robot}>
          <h2>{copy.robot}</h2>
          <p className={styles.muted}>{copy.robotLead}</p>
          <pre>{shown.robotView.join("\n")}</pre>
        </div>
      )}

      {shown.issues.length > 0 && (
        <>
          <h2>{copy.problems(shown.issues.length)}</h2>
          <p className={styles.muted}>{copy.problemsLead}</p>
          <ul className={styles.issues}>
            {shown.issues.map((issue, index) => (
              <li key={issue.id} className={styles.issue} data-severity={issue.severity} data-open={open === issue.id} style={{ animationDelay: `${0.25 + index * 0.08}s` }}>
                <button type="button" aria-expanded={open === issue.id} onClick={() => setOpen(open === issue.id ? null : issue.id)}>
                  <span className={styles.badge}>{copy.severity[issue.severity]}</span>
                  <span className={styles.issueTitle}>{issue.title}</span>
                  <span className={styles.points}>−{issue.penalty}</span>
                </button>
                {open === issue.id && (
                  <div className={styles.issueBody}>
                    <p><b>{copy.why}:</b> {issue.why}</p>
                    <p><b>{copy.fix}:</b> {issue.fix}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {shown.strengths.length > 0 && (
        <div className={styles.good}>
          <h2>{copy.good}</h2>
          <ul>{shown.strengths.map(item => <li key={item}>✓ {item}</li>)}</ul>
        </div>
      )}

    </>
  );
}

export { styles as atsStyles };
