"use client";

import { useEffect, useRef, useState } from "react";
import Link from "../SafeLink";
import { currentUser, loadProfile, startStripe } from "../../lib/landeo";
import { previewPlans as plans } from "../../lib/onboarding-preview-plans";
import { regionalPlans } from "../../lib/regional-pricing";
import { usePriceRegion } from "../../lib/use-price-region";
import { previewJobs } from "./catalogue";
import { readDraft } from "./draft";
import styles from "./plans.module.css";

const demoCompanies = [
  {company:"Spotify", logo:"spotify.png", brand:"spotify"},
  {company:"HubSpot", logo:"hubspot.png", brand:"hubspot"},
  {company:"Typeform", logo:"typeform.png", brand:"typeform"},
] as const;
const exampleJobs = demoCompanies.flatMap(({company,logo,brand}) => {
  const job = previewJobs.find(example => example.company === company);
  return job ? [{...job,logo,brand}] : [];
});

export default function PreviewPlans({locale,demo,experiment=false}:{locale:"es"|"en";demo:boolean;experiment?:boolean}){
  const t=(es:string,en:string)=>locale==="en"?en:es;
  const [signedIn,setSignedIn]=useState(demo);
  const [selected,setSelected]=useState<(typeof plans)[number]["id"]>("pro");
  const [left,setLeft]=useState(600);
  const [roles,setRoles]=useState<string[]>([]);
  const [message,setMessage]=useState("");
  const [opening,setOpening]=useState(false);
  const [animationStep,setAnimationStep]=useState(0);
  const checkoutPending=useRef(false);
  useEffect(()=>{
    if(demo)return;
    let active=true;
    void currentUser().then(user=>{
      if(!active)return;
      if(!user)window.location.replace((experiment?"/onboarding/new/access":"/onboarding-preview/access")+"?lang="+locale);
      else setSignedIn(true);
    });
    return ()=>{active=false};
  },[demo,experiment,locale]);
  useEffect(()=>{
    if(experiment)void loadProfile().then(profile=>setRoles(profile?.role?.split(", ")??[])).catch(()=>{});
    else void readDraft().then(saved=>setRoles(saved?.draft.titles??[])).catch(()=>{});
  },[experiment]);
  useEffect(()=>{
    if(!signedIn)return;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const interval=window.setInterval(()=>setAnimationStep(step=>(step+1)%(exampleJobs.length+2)),2200);
    return ()=>window.clearInterval(interval);
  },[signedIn]);
  useEffect(()=>{
    if(!signedIn)return;
    const key="landeo-preview-plan-deadline";
    let deadline=Date.now()+600_000;
    try{
      const stored=Number(sessionStorage.getItem(key));
      if(stored>0&&Number.isFinite(stored))deadline=stored;
      else sessionStorage.setItem(key,String(deadline));
    }catch{/* Private browsing can disable session storage. */}
    const tick=()=>setLeft(Math.max(0,Math.ceil((deadline-Date.now())/1000)));
    tick();
    const interval=window.setInterval(tick,1000);
    return ()=>window.clearInterval(interval);
  },[signedIn]);
  const chosen=plans.find(plan=>plan.id===selected)??plans[1];
  // Mexico and Colombia see (and pay) local prices; everyone else sees euros.
  const priceRegion=usePriceRegion();
  const {byId:regional,sprintSaving}=regionalPlans(priceRegion,locale);
  const price=(id:(typeof plans)[number]["id"])=>regional[id].price;
  const period=(months:number)=>months===1?t("al mes","per month"):t("cada 3 meses","every 3 months");
  const sent=Math.min(exampleJobs.length,Math.max(0,animationStep-1));
  const stage=animationStep===0?0:animationStep>exampleJobs.length?2:1;
  const stages=[t("Encuentra vacantes","Finds jobs"),t("Envía candidaturas","Sends applications"),t("Organiza las respuestas","Tracks replies")];
  async function openCheckout(){
    if(checkoutPending.current)return;
    checkoutPending.current=true;
    setOpening(true);
    setMessage("");
    try{
      if(experiment){
        await startStripe("checkout",chosen.id);
        return;
      }
      const endpoint=process.env.NEXT_PUBLIC_LOCAL_CHECKOUT_URL;
      if(!endpoint || !["localhost","127.0.0.1"].includes(new URL(endpoint).hostname))throw new Error();
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({preview:true,plan:chosen.id,locale})});
      const result=await response.json() as {url?:string};
      const checkoutUrl=new URL(result.url??"");
      if(!response.ok||checkoutUrl.origin!=="https://checkout.stripe.com"||!/^\/(?:c|g)\/pay\/cs_test_/.test(checkoutUrl.pathname))throw new Error();
      window.location.assign(checkoutUrl.href);
    }catch{
      setMessage(experiment?t("No se pudo abrir Stripe. Vuelve a intentarlo.","Could not open Stripe. Try again."):t("No se pudo abrir Stripe de prueba. Vuelve a intentarlo.","Could not open Stripe test checkout. Try again."));
    }finally{
      checkoutPending.current=false;
      setOpening(false);
    }
  }
  const timer=`${Math.floor(left/60).toString().padStart(2,"0")}:${(left%60).toString().padStart(2,"0")}`;
  if(!signedIn)return <main className={styles.wait} role="status">{t("Comprobando tu sesión…","Checking your session…")}</main>;
  return <main className={styles.page} lang={locale}>
    <header className={styles.header}><strong>Landeo</strong><div className={styles.timer}>
      <span>{left?t("Tiempo para revisar","Time to review"):t("Puedes seguir revisando los planes","You can keep reviewing the plans")}</span>
      <span role="timer" aria-live="off">{timer}</span>
    </div></header>
    <div className={styles.grid}>
      <section className={styles.intro}>
        <p className={styles.eyebrow}>{t("TU BÚSQUEDA CON LANDEO","YOUR LANDEO JOB SEARCH")}</p>
        <h1>{t("Postúlate con más foco. Dedica menos tiempo a repetir.","Apply with focus. Spend less time repeating yourself.")}</h1>
        <p>{t("Encuentra vacantes relevantes, prepara tus candidaturas y sigue su estado desde un mismo sitio.","Find relevant openings, prepare your applications, and track their progress in one place.")}</p>
        {!!roles.length&&<p className={styles.roles}>{roles.slice(0,3).join(" · ")}</p>}
        <section className={styles.activity} aria-label={t("Demo de Auto Apply","Auto Apply demo")}>
          <div className={styles.activityHeader}><strong>Auto Apply</strong><span>{t("Simulación","Simulation")}</span></div>
          <p className={styles.demoCount}><strong>{sent}</strong> {sent===1?t("candidatura de ejemplo enviada","example application sent"):t("candidaturas de ejemplo enviadas","example applications sent")}</p>
          <ul className={styles.activityJobs}>
            {exampleJobs.map((job,index)=>{
              const status=animationStep>index+1?"sent":animationStep===index+1?"sending":"queued";
              return <li key={job.id} data-status={status}>
                <span className={styles.company} data-brand={job.brand}>
                  {/* The adjacent label already identifies the company. */}
                  {/* eslint-disable-next-line @next/next/no-img-element -- Small local brand assets. */}
                  <img src={`/company-logos/${job.logo}`} alt="" width={52} height={26}/>
                </span>
                <span className={styles.activityRole}><strong>{job.title}</strong><small>{job.company}</small></span>
                <span className={styles.activityStatus} data-status={status}>{status==="sent"?t("Enviada","Sent"):status==="sending"?t("Postulando","Applying"):t("En cola","Queued")}</span>
              </li>;
            })}
          </ul>
          <ol className={styles.stages}>{stages.map((label,index)=><li key={label} aria-current={stage===index?"step":undefined}>{label}</li>)}</ol>
        </section>
      </section>
      <section className={styles.plans}>
        <fieldset><legend>{t("Elige tu plan","Choose your plan")}</legend>
          {plans.map(plan=><label className={styles.plan} data-selected={selected===plan.id} key={plan.id}>
            <input type="radio" name="preview-plan" value={plan.id} checked={selected===plan.id} disabled={opening} onChange={()=>{setSelected(plan.id);setMessage("")}}/>
            <span><strong>{plan.name}</strong><small>{t(`Hasta ${plan.applications} candidaturas ${period(plan.months)}`,`Up to ${plan.applications} applications ${period(plan.months)}`)}</small>
              <span className={styles.value}>{plan.id==="starter"?t("Menor cuota para empezar","Lowest upfront price"):plan.id==="pro"?t("Cuadruplica las candidaturas de Starter","4× as many applications as Starter"):t(`Ahorra ${sprintSaving} frente a 3 meses de Pro`,`Save ${sprintSaving} versus 3 months of Pro`)}</span>
            </span>
            <span className={styles.price}><strong>{price(plan.id)}</strong><small>{period(plan.months)}</small></span>
          </label>)}
        </fieldset>
        <div className={styles.purchase}>
          <div className={styles.selection}><strong>{chosen.name}</strong><span>{price(chosen.id)} {period(chosen.months)}</span></div>
          <button type="button" disabled={opening} onClick={openCheckout}>{opening?t("Abriendo Stripe…","Opening Stripe…"):t("Continuar a Stripe","Continue to Stripe")}</button>
          {message&&<p role="alert">{message}</p>}
          <p>{t("Renovación automática. Puedes cancelarla desde tu perfil.","Renews automatically. Cancel renewal from your profile.")}</p>
          <p>{experiment?t("Pago seguro con Stripe","Secure checkout with Stripe"):t("Stripe en modo de prueba · Sin cargos reales","Stripe test mode · No real charges")}</p>
        </div>
      </section>
    </div>
    <footer className={styles.footer}><Link href={experiment?"/app/jobs":"/onboarding-preview?lang="+locale}>{experiment?t("Ver empleos","Browse jobs"):t("Volver al onboarding","Back to onboarding")}</Link></footer>
  </main>;
}
