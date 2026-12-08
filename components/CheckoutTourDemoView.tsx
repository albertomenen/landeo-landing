import { useEffect, useState } from "react";
import { checkoutSections } from "../lib/checkout-tour";
import type { DashboardLocale } from "../lib/dashboard-i18n";
import { marketingDemoJobs } from "../lib/marketing-demo";
import type { ProductView } from "./ProductApp";

const sampleMatches = marketingDemoJobs.filter(job => /product designer/i.test(job.title)).slice(0, 2);

function AutoApplyDemo({locale}:{locale:DashboardLocale}){
  const [search,setSearch]=useState<"idle"|"running"|"finished">("idle");
  const t=(es:string,en:string)=>locale==="es"?es:en;

  useEffect(()=>{
    if(search!=="running")return;
    const timeout=window.setTimeout(()=>setSearch("finished"),650);
    return ()=>window.clearTimeout(timeout);
  },[search]);

  return <div className="auto-apply-view">
    <header className="view-header">
      <div>
        <span className="overline">{t("DATOS DE EJEMPLO","SAMPLE DATA")}</span>
        <h1>Auto Apply</h1>
        <p>{t("Prueba cómo se buscan ofertas a partir de tus preferencias.","See how Auto Apply finds jobs based on your preferences.")}</p>
      </div>
    </header>
    <div className="auto-apply-quick-actions">
      <button type="button" className="button button-primary" disabled={search==="running"} onClick={()=>setSearch("running")}>
        {search==="running"?t("Buscando…","Searching…"):search==="finished"?t("Repetir búsqueda de prueba","Run demo search again"):t("Probar búsqueda","Try a search")}
      </button>
      <a className="button button-ghost" href="#auto-apply-results">{t("Ver resultados","View results")}</a>
    </div>
    <section id="auto-apply-results" className="content-narrow checkout-demo-content auto-apply-results" aria-labelledby="auto-apply-results-title" tabIndex={-1}>
      <h2 id="auto-apply-results-title">{t("Resultados de ejemplo","Sample results")}</h2>
      <p role="status">{search==="finished"
        ? t(`${sampleMatches.length} ofertas compatibles de ejemplo · 0 candidaturas enviadas`,`${sampleMatches.length} sample matches · 0 applications sent`)
        : search==="running"?t("Buscando coincidencias de ejemplo…","Looking for sample matches…"):t("Pulsa «Probar búsqueda» para ver las coincidencias.","Select “Try a search” to see the matches.")}</p>
      {search==="finished"&&<div className="saved-grid">
        {sampleMatches.map(job=><article className="saved-card" key={job.id}>
          <small>{job.company}</small><h3>{job.title}</h3><p>{job.location}</p>
        </article>)}
      </div>}
    </section>
    <div className="content-narrow checkout-demo-content">
      <section className="auto-apply-form-card">
        <div className="auto-apply-section-heading"><h2>{t("Preferencias de ejemplo","Sample preferences")}</h2></div>
        <div className="auto-apply-fields">
          <label>{t("Puestos objetivo","Target roles")}<input value="Product Designer" readOnly /></label>
          <label>{t("Modalidad","Work setup")}<input value={t("Híbrido","Hybrid")} readOnly /></label>
          <label>{t("Empresas excluidas","Excluded companies")}<input value="" readOnly /></label>
        </div>
      </section>
    </div>
  </div>;
}

export function CheckoutTourDemoView({view,locale}:{view:ProductView;locale:DashboardLocale}){
  if(view==="auto-apply")return <AutoApplyDemo locale={locale} />;
  const es=locale==="es";
  const t=(spanish:string,english:string)=>es?spanish:english;
  const section=checkoutSections.find(item=>item.view===view || (item.view==="universal" && view==="profile"));
  if(!section)return null;

  const fields=[[t("Nombre","Name"),"Alex Rivera"],[t("Puesto objetivo","Target role"),"Product Designer"],[t("CV","Résumé"),"alex-rivera-cv.pdf"]];

  return <>
    <header className="view-header">
      <div>
        <span className="overline">{t("DATOS DE EJEMPLO","SAMPLE DATA")}</span>
        <h1>{section.name[es?0:1]}</h1>
        <p>{section.where[es?0:1]}</p>
      </div>
    </header>
    <div className="content-narrow checkout-demo-content">
      {view==="saved" ? <div className="saved-grid">
        {marketingDemoJobs.slice(0,3).map(job=><article className="saved-card" key={job.id}>
          <small>{job.company}</small><h2>{job.title}</h2><p>{job.location}</p>
        </article>)}
      </div> : view==="notifications" ? <section className="notification-list">
        <div className="empty-state compact"><span>✓</span><h2>{t("Candidatura enviada","Application sent")}</h2><p>{marketingDemoJobs[0].title} · {marketingDemoJobs[0].company}</p></div>
      </section> : <section className="auto-apply-form-card">
        {view==="cover-letter" ? <>
          <h2>{t("Tu borrador","Your draft")}</h2>
          <p>{t("Hola, equipo. Me interesa el puesto de Product Designer. He trabajado en diseño de producto desde la investigación hasta la entrega y me gustaría compartir algunos ejemplos.","Hello, team. I’m interested in the Product Designer role. I’ve worked on product design from research through delivery and would like to share a few examples.")}</p>
        </> : <>
          <div className="auto-apply-section-heading"><h2>{t("Perfil universal","Universal profile")}</h2></div>
          <div className="auto-apply-fields">
            {fields.map(([label,value])=><label key={label}>{label}<input value={value} readOnly /></label>)}
          </div>
        </>}
      </section>}
    </div>
  </>;
}
