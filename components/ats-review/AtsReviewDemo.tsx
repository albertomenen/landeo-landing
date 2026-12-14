"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { reviewResume, sampleDocument, projectedScore, needsTailoringOnly, type AtsLocale, type AtsReview } from "../../lib/ats-review";
import styles from "./ats-review.module.css";
import { AtsFindings, AtsScanning, COPY, scoreTone } from "./AtsReviewParts";

type Phase = "intro" | "scanning" | "result" | "fixed";


function fixList(items: string[], and: string) {
  const text = items.length > 1 ? `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}` : items[0] ?? "";
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
}

function FixedResume({ locale }: { locale: AtsLocale }) {
  const es = locale === "es";
  return (
    <div className={styles.paper} aria-label={es ? "CV optimizado de ejemplo" : "Example optimised résumé"}>
      <strong className={styles.paperName}>Lucía Martín Ruiz</strong>
      <span className={styles.paperMeta}>{es ? "Responsable de Marketing Digital · Sevilla" : "Digital Marketing Manager · Seville"}</span>
      <span className={styles.paperMeta}>lucia.martin.mk@gmail.com · +34 600 000 000 · linkedin.com/in/luciamartin</span>
      <b className={styles.paperHead}>{es ? "Resumen" : "Summary"}</b>
      <p>{es ? "Responsable de marketing con 6 años en campañas de pago y redes sociales para marcas de consumo." : "Marketing manager with 6 years running paid campaigns and social media for consumer brands."}</p>
      <b className={styles.paperHead}>{es ? "Experiencia" : "Experience"}</b>
      <p><b>{es ? "Responsable de marketing" : "Marketing Manager"}</b> · Grupo Alba · 2021 – {es ? "Actualidad" : "Present"}</p>
      <ul>
        <li>{es ? "Gestioné un presupuesto de 120.000 € en Meta y Google Ads." : "Managed a €120,000 budget across Meta and Google Ads."}</li>
        <li>{es ? "Reduje un 32 % el coste por lead en 9 meses." : "Cut cost per lead by 32% in 9 months."}</li>
      </ul>
      <p><b>{es ? "Ejecutiva de cuentas" : "Account Executive"}</b> · Agencia Norte · 2018 – 2021</p>
      <ul><li>{es ? "Llevé 14 cuentas de clientes con una renovación del 90 %." : "Ran 14 client accounts with a 90% renewal rate."}</li></ul>
      <b className={styles.paperHead}>{es ? "Educación" : "Education"}</b>
      <p>{es ? "Grado en Publicidad y RR. PP. · Universidad de Sevilla · 2018" : "BA in Advertising and PR · University of Seville · 2018"}</p>
      <b className={styles.paperHead}>{es ? "Habilidades" : "Skills"}</b>
      <p>Meta Ads, Google Ads, HubSpot, SEO/SEM, Excel · {es ? "Inglés C1, francés B2" : "English C1, French B2"}</p>
    </div>
  );
}

function YourResume({ review, title, help, sections }: { review: AtsReview; title: string; help: string; sections: readonly string[] }) {
  return (
    <div className={styles.paper}>
      <strong className={styles.paperName}>{review.header.name ?? "—"}</strong>
      {review.header.contact && <span className={styles.paperMeta}>{review.header.contact}</span>}
      {sections.map((section, index) => (
        <div key={section} className={styles.blurred} aria-hidden="true">
          <b className={styles.paperHead}>{section}</b>
          {Array.from({ length: [2, 4, 1, 2][index] }, (_, line) => <i key={line} style={{ width: `${[92, 78, 85, 64][(index + line) % 4]}%` }} />)}
        </div>
      ))}
      <div className={styles.lock}>
        <span aria-hidden="true">🔒</span>
        <strong>{title}</strong>
        <small>{help}</small>
      </div>
    </div>
  );
}

export default function AtsReviewDemo({ initialLocale = "es" }: { initialLocale?: AtsLocale }) {
  const [locale, setLocale] = useState<AtsLocale>(initialLocale);
  const [phase, setPhase] = useState<Phase>("intro");
  const [review, setReview] = useState<AtsReview | null>(null);
  const [isSample, setIsSample] = useState(true);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const run = useRef(0);
  const copy = COPY[locale];
  // A sample review follows the language toggle; an uploaded one keeps its own text.
  const shown = isSample && review ? reviewResume(sampleDocument(locale), locale) : review;
  const tailor = shown ? needsTailoringOnly(shown) : false;

  useEffect(() => {
    if (phase !== "scanning") return;
    const timers = [700, 1400, 2100].map((ms, index) => window.setTimeout(() => setStage(index + 1), ms));
    return () => timers.forEach(window.clearTimeout);
  }, [phase]);

  async function start(source: File | null) {
    const id = ++run.current;
    setError(""); setStage(0); setPhase("scanning"); setIsSample(!source);
    const minimum = new Promise(resolve => window.setTimeout(resolve, 2600));
    try {
      const doc = source ? await (await import("./extract")).extractForAts(source, locale) : sampleDocument(locale);
      const result = reviewResume(doc, locale);
      await minimum;
      if (id !== run.current) return;
      setReview(result);
      setPhase("result");
    } catch {
      if (id !== run.current) return;
      setError(copy.error);
      setPhase("intro");
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault(); setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void start(file);
  }

  return (
    <main className={styles.shell}>
      <header className={styles.top}>
        <strong>Landeo</strong>
        <span className={styles.demoNote}>{copy.demoNote}</span>
        <div className={styles.languages}>
          {(["es", "en"] as const).map(code => (
            <button key={code} type="button" aria-pressed={locale === code} onClick={() => setLocale(code)}>{code.toUpperCase()}</button>
          ))}
        </div>
      </header>

      {phase === "intro" && (
        <section className={styles.content}>
          <span className={styles.eyebrow}>{copy.eyebrow}</span>
          <h1>{copy.title}</h1>
          <p className={styles.lead}>{copy.lead}</p>
          <label className={styles.dropzone} data-dragging={dragging} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
            <input type="file" accept=".pdf,.docx" onChange={event => { const file = event.target.files?.[0]; if (file) void start(file); event.target.value = ""; }} />
            <span className={styles.dropIcon} aria-hidden="true">↑</span>
            <strong>{copy.drop}</strong>
            <small>{copy.dropHelp}</small>
          </label>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button type="button" className={styles.textButton} onClick={() => void start(null)}>{copy.sample} →</button>
        </section>
      )}

      {phase === "scanning" && (
        <section className={styles.content}>
          <AtsScanning locale={locale} stage={stage} />
        </section>
      )}

      {phase === "result" && shown && (
        <section className={styles.content}>
          <AtsFindings key={shown.robotView.join("|")} review={shown} locale={locale} />

          <div className={styles.ctaBar}>
            <button type="button" className={styles.primary} onClick={() => setPhase("fixed")}>{tailor ? copy.tailorCta : copy.cta}</button>
            <small>{tailor ? copy.tailorCtaHelp : copy.ctaHelp}</small>
            <button type="button" className={styles.textButton} onClick={() => { setReview(null); setPhase("intro"); }}>{copy.again}</button>
          </div>
        </section>
      )}

      {phase === "fixed" && shown && tailor && (
        <section className={styles.content}>
          <span className={styles.eyebrow}>{copy.tailorEyebrow}</span>
          <h1>{copy.tailorTitle}</h1>
          <p className={styles.lead}>{copy.tailorLead}</p>
          <div className={styles.compare}>
            <figure>
              <figcaption><span>{copy.tailorNow}</span><b data-tone={scoreTone(shown.score)}>{shown.score}/100</b></figcaption>
              <pre className={styles.beforeText}>{shown.robotView.join("\n")}</pre>
            </figure>
            <figure className={styles.afterFigure}>
              <figcaption><span>{copy.tailorPer}</span></figcaption>
              <div className={styles.tailor}>
                <ol>{copy.tailorSteps.map(step => <li key={step}>{step}</li>)}</ol>
                {shown.keywords.length > 0 && (
                  <div>
                    <b>{copy.tailorKeywords}</b>
                    <div className={styles.chips}>{shown.keywords.map(keyword => <span key={keyword}>{keyword}</span>)}</div>
                  </div>
                )}
                <small>{copy.tailorNote}</small>
              </div>
            </figure>
          </div>
          <div className={styles.ctaBar}>
            <a className={styles.primary} href="/pricing">{copy.tailorUnlock}</a>
            <small>{copy.unlockHelp}</small>
            <button type="button" className={styles.textButton} onClick={() => setPhase("result")}>← {copy.back}</button>
          </div>
        </section>
      )}

      {phase === "fixed" && shown && !tailor && (
        <section className={styles.content}>
          <span className={styles.eyebrow}>{isSample ? copy.exampleNote : copy.yoursNote}</span>
          <h1>{copy.fixedTitle}</h1>
          <p className={styles.lead}>{shown.issues.length ? fixList(shown.issues.map(issue => copy.fixes[issue.id] ?? issue.title), copy.and) : copy.alreadyGood}</p>
          <div className={styles.compare}>
            <figure>
              <figcaption><span>{copy.before}</span><b data-tone={scoreTone(shown.score)}>{shown.score}/100</b></figcaption>
              <pre className={styles.beforeText}>{shown.robotView.join("\n")}</pre>
            </figure>
            <figure className={styles.afterFigure}>
              <figcaption><span>{copy.after}</span><b data-tone="high">{projectedScore(shown)}/100</b></figcaption>
              <div className={styles.locked}>
                {isSample ? <FixedResume locale={locale} /> : <YourResume review={shown} title={copy.lockTitle} help={copy.lockHelp} sections={copy.sections} />}
              </div>
            </figure>
          </div>
          <div className={styles.ctaBar}>
            <a className={styles.primary} href="/pricing">{copy.unlock}</a>
            <small>{copy.unlockHelp}</small>
            <button type="button" className={styles.textButton} onClick={() => setPhase("result")}>← {copy.back}</button>
          </div>
        </section>
      )}
    </main>
  );
}
