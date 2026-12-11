"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { resumeFormat } from "../../lib/cv-upload";
import { normalize, previewLocationRank } from "./geography";
import { blankDraft, readDraft, storeDraft, type Draft } from "./draft";
import { readResume, type ResumeSummary } from "./resume";
import { countries, label, questions, type Locale } from "./questions";
import { previewJobs, type PreviewJob } from "./catalogue";
import styles from "./preview.module.css";
import SwipeCard from "./SwipeCard";

const sections = [[1,6],[7,12],[13,21],[22,26],[27,29]];
const modeKey:Record<string,string> = {remote:"Remoto",hybrid:"Híbrido",onsite:"Presencial"};
const emptyResume:ResumeSummary = {titles:[],skills:[],years:[]};
const noCv = (draft:Draft) => draft.answers[6] === "no" || draft.analysisSkipped;
const short = (s:string) => s.trim().replace(/\s+/g," ").slice(0,100);
function rankedJobs(draft:Draft) {
  const words = [...new Set(draft.titles.flatMap(title => normalize(title).split(/[^\p{L}\p{N}]+/u)).filter(word=>word.length>2 && !["senior","junior","lead","the","and","para"].includes(word)))];
  const selectedMode = modeKey[draft.answers[16]];
  const exclusions = normalize(draft.excluded).split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean);
  const withScore = previewJobs.filter(job=>{
    return previewLocationRank(job,draft)>=0&&!exclusions.some(name=>normalize(job.company).includes(name));
  }).map(job=>{
    const title=normalize(job.title);
    const isRole=words.some(word=>title.split(/[^\p{L}\p{N}]+/u).includes(word));
    const isMode=Boolean(selectedMode&&job.work_mode===selectedMode);
    const isIndustry=Boolean(draft.industry&&normalize(job.industry??"").includes(normalize(draft.industry)));
    return { job, region:previewLocationRank(job,draft), score:4*Number(isRole)+2*Number(isMode)+Number(isIndustry) };
  }).sort((a,b)=>b.region-a.region||b.score-a.score);
  const picked:PreviewJob[]=[];
  for(const {job} of withScore) if(!picked.some(previous=>previous.company===job.company)) picked.push(job);
  return picked;
}

export default function OnboardingPreview({experiment=false}:{experiment?:boolean}) {
  const [locale,setLocale]=useState<Locale>("es");
  const [step,setStep]=useState(1);
  const [draft,setDraft]=useState<Draft>(blankDraft);
  const [ready,setReady]=useState(false);
  const [resume,setResume]=useState<ResumeSummary>(emptyResume);
  const [file,setFile]=useState<File|null>(null);
  const [cvError,setCvError]=useState("");
  const [storageError,setStorageError]=useState(false);
  const [busy,setBusy]=useState(false);
  const [phase,setPhase]=useState(0);
  const [entry,setEntry]=useState("");
  const [authorizationOther,setAuthorizationOther]=useState(false);
  const [count,setCount]=useState(0);
  const t=(es:string,en:string)=>locale==="es"?es:en;
  const question=questions[step];
  const heading=question?.title[locale==="es"?0:1] ?? ({
    4:t("Tu primer mes con Landeo","Your first month with Landeo"),
    5:t("Lo que cambia una búsqueda","What changes a job search"),
    7:t("Sube tu CV","Upload your résumé"),
    8:phase===2?t("¡Listo! Ya hemos leído tu CV","Done! We’ve read your résumé"):t("Estamos leyendo tu CV","Reading your résumé"),
    10:t("Esta es la historia que cuenta tu CV","Here’s the story your résumé tells"),
    11:t("¿Qué títulos de empleo te interesan?","Which job titles interest you?"),
    13:t("Tu mapa de objetivos está listo","Your career goals at a glance"),
    14:t("¿Qué rango salarial te interesa?","What salary range works for you?"),
    18:t("¿Desde qué países te gustaría trabajar en remoto?","Which countries would you work remotely from?"),
    20:t("¿Qué industria te interesa?","Which industry interests you?"),
    21:t("Tus preferencias de trabajo","Your work preferences"),
    23:t("¿Qué empresas debemos evitar?","Are there companies we should avoid?"),
    24:t("Así quieres gestionar tus candidaturas","How you want to handle applications"),
    25:t("De un catálogo amplio a una selección pequeña","From a broad catalogue to a shortlist"),
    26:t("Estamos preparando tu selección","Preparing your shortlist"),
    27:t("¿Te postularías a este puesto?","Would you apply for this role?"),
    28:t("Por qué aparece esta oportunidad","Why this opportunity appeared"),
    29:t("¿Esto suena como algo que dirías?","Does this sound like something you’d say?"),
  } as Record<number,string>)[step];
  const patch=(change:Partial<Draft>)=>setDraft(current=>({...current,...change}));
  const go=(next:number)=>{
    setEntry("");setAuthorizationOther(false);setStep(Math.min(29,Math.max(1,next)));
    window.scrollTo({top:0,behavior:"instant"});
  };
  const money=(amount:number,currency=draft.currency)=>new Intl.NumberFormat(locale,{style:"currency",currency,maximumFractionDigits:0}).format(amount);
  useEffect(()=>{
    let alive=true;
    const params=new URLSearchParams(window.location.search);
    const lang=params.get("lang");
    if(lang==="en"||lang==="es")setLocale(lang);
    else if(navigator.language.toLowerCase().startsWith("en"))setLocale("en");
    void readDraft(experiment).then(value=>{
      if (!alive || !value) return;
      setDraft({...blankDraft,...value.draft});
      if(experiment)setFile(value.resume??null);
      // A running résumé analysis returns to the file selection step.
      setStep(value.step===8?7:value.step===18?19:Math.min(29,Math.max(1,value.step)));
    }).catch(()=>{if(alive)setStorageError(true)}).finally(()=>{if(alive)setReady(true)});
    return ()=>{alive=false};
  },[experiment]);
  useEffect(()=>{if(ready)void storeDraft(draft,step,experiment,file).catch(()=>setStorageError(true))},[ready,draft,step,experiment,file]);
  useEffect(()=>{
    if (step!==25) return;
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const began=performance.now();
    let frame=0;
    const animate=(time:number)=>{
      const ratio=reduce?1:Math.min(1,(time-began)/1100);
      setCount(Math.round(previewJobs.length*(1-(1-ratio)**3)));
      if(ratio<1)frame=requestAnimationFrame(animate);
    };
    frame=requestAnimationFrame(animate);
    return ()=>cancelAnimationFrame(frame);
  },[step]);
  useEffect(()=>{
    if(step!==26)return;
    const timer=window.setTimeout(()=>setStep(27),window.matchMedia("(prefers-reduced-motion: reduce)").matches?250:850);
    return ()=>window.clearTimeout(timer);
  },[step]);
  const [readingStage,setReadingStage]=useState(0);
  useEffect(()=>{
    if(!busy)return;
    const timers=[1200,3200,7000].map((delay,index)=>window.setTimeout(()=>setReadingStage(index+1),delay));
    return ()=>timers.forEach(timer=>window.clearTimeout(timer));
  },[busy]);
  const ranked=rankedJobs(draft);
  const deck=ranked.slice(0,3);
  const jobIndex=Math.min(draft.jobIndex,Math.max(0,deck.length-1));
  const card=deck[jobIndex];
  const selected=ranked.find(job=>job.id===draft.reviewedJobId);
  const countryLabel=(code:string)=>countries.find(country=>country[0]===code)?.[locale==="es"?1:2]??code;
  const answer=(stepNumber:number)=>label(stepNumber,draft.answers[stepNumber],locale);
  const beginDeck=()=>{
    patch({jobIndex:0,reviewedJobId:null,decision:null});
    go(26);
  };
  const advance=async()=>{
    if(step===6)go(noCv(draft)?9:7);
    else if(step===25)beginDeck();
    else if(step===29){
      try{
        let savedFile=noCv(draft)?null:file;
        if(experiment&&savedFile)savedFile=new File([await savedFile.arrayBuffer()],savedFile.name,{type:savedFile.type,lastModified:savedFile.lastModified});
        await storeDraft(draft,29,experiment,savedFile);
      }catch{setStorageError(true);return}
      window.location.assign((experiment?"/onboarding/new/access":"/onboarding-preview/access")+"?lang="+locale);
    }
    else go(step+1);
  };
  const back=()=>{
    if(step===9&&noCv(draft))go(draft.answers[6]==="no"?6:7);
    else if(step===9)go(7);
    else if(step===27)go(25);
    else if(step===28){patch({reviewedJobId:null,decision:null});go(27);}
    else go(step===19?17:step-1);
  };
  function choose(value:string){
    if(step===19&&value==="other"){setAuthorizationOther(true);return;}
    const update={...draft.answers,[step]:value};
    patch({answers:update,...(step===6?{analysisSkipped:false}:{}),...(step===19?{authorizationDetail:""}:{})});
    go(step===6&&value==="no"?9:step===17?19:step+1);
  }
  async function parse(){
    if (!file || busy) return;
    setCvError("");setReadingStage(0);setBusy(true);setPhase(0);go(8);
    let limit:number|undefined;
    try {
      // The limit also covers loading the PDF reader, so a stalled download can't leave the screen spinning forever.
      const result=await Promise.race([readResume(file,locale),new Promise<never>((_,reject)=>{limit=window.setTimeout(()=>reject(new Error("timeout")),20_000)})]);
      setResume(result);setPhase(2);
      // Show the success state briefly, then move on by itself so the screen never looks stuck.
      window.setTimeout(()=>setStep(current=>current===8?9:current),1100);
    } catch(error) {
      const message=error instanceof Error?error.message:"";
      setCvError(message==="timeout"||/timeout|worker/i.test(message)
        ?t("Tu CV está tardando demasiado en leerse. Prueba otra vez, usa otro archivo o sigue sin CV: podrás añadirlo después.","Your résumé is taking too long to read. Try again, use another file or continue without it: you can add it later.")
        :message&&message.length<230?message:t("No pudimos leer el CV.","We couldn’t read the résumé."));
    } finally {window.clearTimeout(limit);setBusy(false);}
  }
  const skipCv=()=>{patch({analysisSkipped:true});setResume(emptyResume);go(9);};
  const add=(event:FormEvent,type:"titles"|"countries")=>{
    event.preventDefault();
    const value=short(entry);
    if(value&&!draft[type].some(current=>normalize(current)===normalize(value)))patch({[type]:[...draft[type],value].slice(0,12)});
    setEntry("");
  };
  const reactToJob=(decision:"like"|"maybe"|"none")=>{
    if(decision==="none"&&jobIndex+1<deck.length){
      patch({jobIndex:jobIndex+1});return;
    }
    patch({decision,reviewedJobId:decision==="none"?null:card?.id??null});go(28);
  };
  const reasons=(job:PreviewJob)=>{
    const notes:string[]=[];
    if(draft.titles.some(title=>normalize(title).split(/\s+/).some(word=>word.length>3&&normalize(job.title).split(/[^\p{L}\p{N}]+/u).includes(word))))notes.push(t("Comparte términos con tus puestos objetivo","Shares terms with your target roles"));
    if(modeKey[draft.answers[16]]===job.work_mode)notes.push(t("Coincide con tu modalidad elegida","Matches your preferred work mode"));
    if(draft.industry&&normalize(job.industry??"").includes(normalize(draft.industry)))notes.push(t("Coincide con tu industria de interés","Matches your chosen industry"));
    return notes;
  };
  function jobCard(job:PreviewJob, compact=false){
    const salary=job.currency&&/^[A-Z]{3}$/.test(job.currency)&&job.salary_min!=null
      ? money(job.salary_min,job.currency)+(job.salary_max&&job.salary_max!==job.salary_min?" – "+money(job.salary_max,job.currency):"")
      : t("Salario no publicado","Salary not listed");
    return <article key={job.id} className={styles.job}>
      <div className={styles.jobHeading}><span aria-hidden="true">{job.company.slice(0,2).toUpperCase()}</span><div><strong>{job.company}</strong><h3>{job.title}</h3></div></div>
      <p>{job.location || t("Ubicación no indicada","Location not listed")}{job.work_mode?(" · "+(locale==="en"?({Remoto:"Remote","Híbrido":"Hybrid",Presencial:"On-site"} as Record<string,string>)[job.work_mode]??job.work_mode:job.work_mode)):""}</p>
      {!compact&&<><p className={styles.jobSalary}>{salary}</p>{reasons(job).length>0&&<ul>{reasons(job).map(reason=><li key={reason}>{reason}</li>)}</ul>}</>}
    </article>;
  }
  function summary(items:[string,string][]){
    return <dl className={styles.summary}>{items.filter(([,value])=>value).map(([title,value])=><div key={title}><dt>{title}</dt><dd>{value}</dd></div>)}</dl>;
  }
  function chips(values:string[],onToggle?:(value:string)=>void,name=(v:string)=>v,selectedValues=values){
    return <div className={styles.chips}>{values.map(value=>onToggle
      ? <button type="button" key={value} onClick={()=>onToggle(value)} aria-pressed={selectedValues.includes(value)}>{name(value)}</button>
      : <span key={value}>{name(value)}</span>)}</div>;
  }
  const sampleLetter=selected ? t(
    `Hola, equipo de ${selected.company}. Me interesa el puesto de ${selected.title} y me gustaría contarles cómo podría contribuir. Quedo a su disposición para conversar sobre lo que necesita el equipo y compartir ejemplos relevantes de mi trabajo.`,
    `Hello ${selected.company} team, I’m interested in the ${selected.title} role and would like to share how I could contribute. I’d welcome a conversation about your team’s needs and the opportunity to share relevant examples of my work.`,
  ) : t(
    "Hola, equipo de selección. Me interesa conocer más sobre esta oportunidad y cómo podría contribuir. Me encantaría conversar sobre lo que necesita el equipo y compartir ejemplos relevantes de mi trabajo.",
    "Hello hiring team, I’m interested in learning more about this opportunity and how I could contribute. I’d welcome a conversation about your team’s needs and the opportunity to share relevant examples of my work.",
  );
  const canAdvance = (!question || Boolean(draft.answers[step])) && step!==26 && step!==27 && (step!==8||(!busy&&!cvError&&phase===2));
  let content:ReactNode;
  if(step===6) content=<SwipeCard key="cv" label={heading} left={t("No tengo mi CV","I don’t have my résumé")} right={t("Tengo mi CV","I have my résumé")}
    hint={t("Desliza la tarjeta o elige una opción.","Swipe the card or choose an option.")}
    onChoice={direction=>choose(direction==="right"?"yes":"no")}>
    <article className={styles.cvSwipeCard}>
      <span className={styles.cvSheet} aria-hidden="true"><i/><i/><i/></span>
      <strong>{t("Tu CV","Your résumé")}</strong>
      <p>{t("¿Lo tienes listo para seleccionar?","Do you have it ready to select?")}</p>
    </article>
  </SwipeCard>;
  else if (question) content=<>
    {step===19&&<p className={styles.lead}>{t("Lo usaremos para orientar la búsqueda. Puedes editarlo más adelante.","We’ll use this to guide your search. You can edit it later.")}</p>}
    <div className={styles.options}>{question.options.map(([key,es,en])=><button type="button" key={key} data-selected={draft.answers[step]===key} onClick={()=>choose(key)} aria-pressed={draft.answers[step]===key}><span>{t(es,en)}</span><span aria-hidden="true">›</span></button>)}</div>
    {step===19&&authorizationOther&&<form className={styles.add} onSubmit={event=>{event.preventDefault();if(!draft.authorizationDetail.trim())return;patch({answers:{...draft.answers,19:"other"}});go(20)}}>
      <label>{t("País y tipo de autorización","Country and authorization type")}<input autoFocus value={draft.authorizationDetail} onChange={event=>patch({authorizationDetail:event.target.value})} required maxLength={180}/></label>
      <button type="submit">{t("Guardar y continuar","Save and continue")}</button>
    </form>}
  </>;
  else switch (step) {
    case 4: content=<div className={styles.roadmap}>
      <p className={styles.lead}>{t("Esto es lo que hace Landeo por ti, semana a semana.","Here’s what Landeo does for you, week by week.")}</p>
      <ol>{[
        ["🎯",t("Semana 1","Week 1"),t("Tu perfil queda listo y te enseñamos las ofertas que encajan contigo.","Your profile is ready and we show you the jobs that fit you.")],
        ["🚀",t("Semana 2","Week 2"),t("Landeo se postula por ti cada día, sin formularios.","Landeo applies for you every day, no forms.")],
        ["📬",t("Semana 3","Week 3"),t("Empiezan a llegar respuestas de las empresas.","Replies from companies start to arrive.")],
        ["📅",t("Semana 4","Week 4"),t("Tus entrevistas, organizadas en tu calendario.","Your interviews, organised in your calendar.")],
      ].map(([icon,week,text],index)=><li key={week} style={{"--i":index} as React.CSSProperties}><span aria-hidden="true">{icon}</span><div><strong>{week}</strong><p>{text}</p></div></li>)}</ol>
    </div>;break;
    case 5: content=<div className={styles.secret}>
      <svg className={styles.briefcase} viewBox="0 0 200 170" aria-hidden="true">
        <g className={styles.caseLid}><rect x="70" y="18" width="60" height="26" rx="9" fill="none" stroke="#173b2e" strokeWidth="9"/></g>
        <g className={styles.papers}><rect x="46" y="30" width="44" height="56" rx="5" fill="#fff" stroke="#d4e3d8" strokeWidth="2"/><rect x="110" y="24" width="44" height="56" rx="5" fill="#d4f378"/><rect x="54" y="40" width="26" height="4" rx="2" fill="#245d42"/><rect x="54" y="50" width="20" height="4" rx="2" fill="#245d42" opacity=".5"/></g>
        <rect x="20" y="40" width="160" height="112" rx="16" fill="#245d42"/>
        <rect x="20" y="80" width="160" height="10" fill="#173b2e" opacity=".35"/>
        <g className={styles.lockBody}><rect x="80" y="74" width="40" height="34" rx="7" fill="#d4f378" stroke="#173b2e" strokeWidth="4"/><circle cx="100" cy="88" r="4.5" fill="#173b2e"/><rect x="98" y="90" width="4" height="10" rx="2" fill="#173b2e"/></g>
        <path className={styles.shackle} d="M87 76v-10a13 13 0 0 1 26 0v10" fill="none" stroke="#173b2e" strokeWidth="6" strokeLinecap="round"/>
        <g className={styles.sparks} stroke="#d4f378" strokeWidth="5" strokeLinecap="round"><path d="M100 30v-16"/><path d="M60 46l-12-12"/><path d="M140 46l12-12"/></g>
      </svg>
      <div className={styles.secretText}>
        <h2>{t("Hemos descubierto el truco que los reclutadores no te cuentan","The job search insight recruiters rarely share")}</h2>
        <p>{t("Comparamos lo que sabes hacer, lo que buscas y los requisitos de cada oferta para proponerte puestos relevantes.","We compare your skills, preferences, and role requirements to find opportunities relevant to you.")}</p>
      </div>
    </div>;break;
    case 7: {
      const pick=(next:File|null)=>{setCvError("");setFile(null);if(next)try{resumeFormat(next,locale);setFile(next)}catch(error){setCvError((error as Error).message)}};
      content=<div className={styles.uploadFlow}>
        <ol className={styles.uploadSteps}>
          <li data-done={Boolean(file)}><span>1</span>{t("Elige tu CV","Choose your résumé")}</li>
          <li><span>2</span>{t("Pulsa «Leer mi CV»","Tap “Read my résumé”")}</li>
          <li><span>3</span>{t("Revisa lo que encontramos","Check what we found")}</li>
        </ol>
        <label className={styles.dropzone} data-ready={Boolean(file)} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();pick(event.dataTransfer.files?.[0]??null)}}>
          <input type="file" accept=".pdf,.doc,.docx" onChange={event=>pick(event.target.files?.[0]??null)}/>
          <span className={styles.dropIcon} aria-hidden="true">{file?"✓":"↑"}</span>
          <strong>{file?file.name:t("Pulsa aquí para elegir tu CV","Tap here to choose your résumé")}</strong>
          <small>{file?t("Listo. Pulsa «Leer mi CV» abajo, o toca aquí para cambiarlo.","Ready. Tap “Read my résumé” below, or tap here to change it."):t("o arrástralo aquí · PDF o DOCX · hasta 10 MB","or drag it here · PDF or DOCX · up to 10 MB")}</small>
        </label>
        {cvError&&<p role="alert" className={styles.error}>{cvError}</p>}
        <label className={styles.check}><input type="checkbox" checked={draft.offerEmails} onChange={event=>patch({offerEmails:event.target.checked,offerDecisionAt:new Date().toISOString()})}/>{t("Quiero recibir ofertas de empleo por correo","I want to receive job offers by email")}</label>
        <button type="button" className={styles.textButton} onClick={skipCv}>{t("Ahora no tengo mi CV · continuar sin él","I don’t have it now · continue without it")}</button>
      </div>;break;
    }
    case 8: content=<div className={styles.panel}>{phase===2?<span className={styles.readDone} aria-hidden="true">✓</span>:<div className={styles.scan} aria-hidden="true"><i/><i/><i/><b/></div>}
      <p role="status">{busy?[
        t("Abriendo tu CV…","Opening your résumé…"),
        t("Leyendo tu experiencia…","Reading your experience…"),
        t("Buscando tus puestos y palabras clave…","Finding your roles and keywords…"),
        t("Casi listo. Algunos CV tardan un poco más…","Almost there. Some résumés take a little longer…"),
      ][readingStage]:phase===2?t("Pasamos al siguiente paso…","Moving to the next step…"):""}</p>
      {busy&&readingStage>=3&&<button type="button" className={styles.textButton} onClick={skipCv}>{t("Continuar sin CV","Continue without a résumé")}</button>}
      {cvError&&<><p role="alert" className={styles.error}>{cvError}</p><div className={styles.chips}><button onClick={parse}>{t("Reintentar","Retry")}</button><button onClick={()=>go(7)}>{t("Cambiar archivo","Change file")}</button><button onClick={skipCv}>{t("Continuar sin CV","Continue without a résumé")}</button></div></>}
    </div>;break;
    case 10: content=<>{resume.titles.length+resume.skills.length+resume.years.length>0?<>
      {summary([[t("Puestos detectados","Detected roles"),resume.titles.join(", ")],[t("Años mencionados","Years mentioned"),resume.years.join(", ")]])}
      {resume.skills.length>0&&<div className={styles.panel}><h2>{t("Palabras clave","Keywords")}</h2>{chips(resume.skills)}</div>}
    </>:<p className={styles.lead}>{t("No hay datos extraídos para mostrar. Puedes escribir tus puestos objetivo en el próximo paso.","There are no extracted details to show. You can add target titles in the next step.")}</p>}</>;break;
    case 11: {
      const together=[...new Set([...resume.titles,...draft.titles])];
      const toggle=(value:string)=>patch({titles:draft.titles.includes(value)?draft.titles.filter(item=>item!==value):[...draft.titles,value].slice(0,12)});
      content=<>
        <div className={styles.panel}>
          <label className={styles.field}>{t("Tu ciudad o región","Your city or region")}<input value={draft.city} onChange={event=>patch({city:event.target.value})} maxLength={100} placeholder={t("Por ejemplo, Barcelona","For example, Barcelona")}/></label>
          <label className={styles.field}>{t("Tu país","Your country")}<input value={draft.country} onChange={event=>patch({country:event.target.value})} maxLength={100} placeholder={t("Por ejemplo, España","For example, Spain")}/></label>
          <p>{t("Usamos tu ubicación para ordenar las ofertas cercanas y las remotas de tu país.","We use your location to rank nearby jobs and remote jobs open to your country.")}</p>
        </div>
        {together.length>0&&chips(together,toggle,value=>value,draft.titles)}
        <form className={styles.add} onSubmit={event=>add(event,"titles")}><label>{t("Añade un puesto","Add a title")}<input value={entry} onChange={event=>setEntry(event.target.value)} maxLength={100}/></label><button type="submit">{t("Añadir","Add")}</button></form>
      </>;break;
    }
    case 13: content=<>{summary([[t("Prioridad","Priority"),answer(9)],[t("Puestos objetivo","Target roles"),draft.titles.join(", ")],[t("Nivel objetivo","Target level"),answer(12)]])}<h2>{t("Ejemplos del catálogo","Examples from the catalogue")}</h2><div className={styles.jobGrid}>{ranked.slice(0,2).map(job=>jobCard(job,true))}</div></>;break;
    case 14: content=<div className={styles.panel}><p>{t("Salario anual bruto. Puedes cambiarlo después.","Annual gross salary. You can change it later.")}</p><label>{t("Moneda","Currency")}<select value={draft.currency} onChange={event=>patch({currency:event.target.value})}>{["EUR","USD","GBP","MXN"].map(currency=><option key={currency}>{currency}</option>)}</select></label>
      <label>{t("Mínimo","Minimum")}<output>{money(draft.salaryMin)}</output><input type="range" min={0} max={300000} step={1000} value={draft.salaryMin} onChange={event=>patch({salaryMin:Math.min(Number(event.target.value),draft.salaryMax)})}/></label>
      <label>{t("Máximo","Maximum")}<output>{money(draft.salaryMax)}</output><input type="range" min={0} max={300000} step={1000} value={draft.salaryMax} onChange={event=>patch({salaryMax:Math.max(Number(event.target.value),draft.salaryMin)})}/></label></div>;break;
    case 20: content=<label className={styles.field}>{t("Industria (opcional)","Industry (optional)")}<input value={draft.industry} maxLength={140} onChange={event=>patch({industry:event.target.value})} placeholder={t("Por ejemplo, salud o tecnología","For example, healthcare or technology")}/></label>;break;
    case 21: content=<>{summary([[t("Rango salarial","Salary range"),money(draft.salaryMin)+" – "+money(draft.salaryMax)],[t("Tipo de empleo","Employment type"),answer(15)],[t("Modalidad","Work mode"),answer(16)],[t("Mudanza","Relocation"),answer(17)],[t("Tu ubicación","Your location"),[draft.city,draft.country].filter(Boolean).join(", ")],[t("Países para remoto","Remote locations"),draft.countries.map(countryLabel).join(", ")],[t("Autorización","Work authorization"),draft.answers[19]==="other"?draft.authorizationDetail:answer(19)],[t("Industria","Industry"),draft.industry]])}<div className={styles.jobGrid}>{ranked.slice(0,2).map(job=>jobCard(job,true))}</div></>;break;
    case 23: content=<>
      <label className={styles.field}>{t("Empresas, separadas por comas","Companies, separated by commas")}<textarea rows={4} maxLength={700} value={draft.excluded} onChange={event=>patch({excluded:event.target.value})} placeholder={t("Por ejemplo, tu empresa actual","For example, your current employer")}/></label>
      <button type="button" className={styles.none} onClick={()=>{patch({excluded:""});go(24)}}>{t("Ninguna, continuar","None, continue")} <span aria-hidden="true">›</span></button>
    </>;break;
    case 24: content=<>{summary([[t("Modo de candidatura","Application mode"),answer(22)],[t("Empresas excluidas","Excluded companies"),draft.excluded||t("Ninguna","None")],[t("Ofertas por correo","Job offers by email"),draft.offerEmails?t("Sí","Yes"):t("No","No")]])}<p className={styles.lead}>{t("Esta selección guarda una preferencia para la vista previa.","This selection saves a preference for the preview.")}</p></>;break;
    case 25: content=<div className={styles.stat}><strong>{count}</strong><p>{t("ofertas en la muestra del catálogo","jobs in the catalogue sample")}</p><small>{t("La cifra propuesta de 20.000 empleos analizados al día está pendiente de validación.","The proposed figure of 20,000 jobs analysed per day is pending verification.")}</small></div>;break;
    case 26: content=<div className={styles.panel}><div className={styles.scan} aria-hidden="true"><i/><i/><i/><b/></div><p role="status">{t("Ordenando vacantes según tus preferencias.","Ordering vacancies based on your preferences.")}</p></div>;break;
    case 27: content=card?<><SwipeCard key={card.id} label={card.title} left={t("No es para mí","Not for me")} right={t("Me interesa","I’m interested")} maybe={t("Tal vez","Maybe")}
      hint={t("Desliza la tarjeta o elige una opción.","Swipe the card or choose an option.")}
      onChoice={direction=>reactToJob(direction==="right"?"like":direction==="left"?"none":"maybe")}>
      {jobCard(card)}
    </SwipeCard><p className={styles.lead}>{t("Vista previa de ofertas","Job preview")} · {jobIndex+1}/{deck.length}</p></>:<div className={styles.panel}><p>{t("No hay ofertas en esta muestra después de aplicar tus exclusiones.","No listings remain in this sample after applying your exclusions.")}</p><button type="button" onClick={()=>reactToJob("none")}>{t("Continuar","Continue")}</button></div>;break;
    case 28: content=selected?<>{jobCard(selected)}<p className={styles.lead}>{draft.decision==="maybe"?t("Marcaste esta vacante como «Tal vez».","You marked this role as Maybe."):t("Marcaste esta vacante como «Me interesa».","You marked this role as interesting.")} {t("Landeo ordena las oportunidades según tu perfil y preferencias.","Landeo ranks opportunities based on your profile and preferences.")}</p></>:<p className={styles.lead}>{t("Seguiremos buscando oportunidades que encajen mejor con tus preferencias.","We’ll keep looking for opportunities that better fit your preferences.")}</p>;break;
    case 29: content=<label className={styles.field}>{selected?selected.title+" · "+selected.company:t("Borrador de carta de presentación","Cover letter draft")}<textarea rows={9} maxLength={5000} value={draft.letters[locale]??sampleLetter} onChange={event=>patch({letters:{...draft.letters,[locale]:event.target.value}})}/></label>;break;
  }
  return <main className={styles.shell} lang={locale}>
    <header className={styles.top}><strong>Landeo</strong><div role="group" aria-label={t("Idioma","Language")} className={styles.languages}>
      <button type="button" aria-pressed={locale==="es"} onClick={()=>setLocale("es")}>ES</button><button type="button" aria-pressed={locale==="en"} onClick={()=>setLocale("en")}>EN</button>
    </div></header>
    <div className={styles.progress} role="progressbar" aria-label={t("Progreso","Progress")} aria-valuemin={0} aria-valuemax={29} aria-valuenow={step}>
      {sections.map(([start,end])=><span key={start} style={{"--progress":Math.max(0,Math.min(100,(step-start+1)/(end-start+1)*100))+"%"} as React.CSSProperties}/>)}
    </div>
    <div className={styles.content}>
      <p className={styles.step}>{experiment?t("Tu perfil","Your profile"):t("Vista previa","Preview")} · {step}/29</p>
      <h1 key={heading}>{heading}</h1>
      {storageError&&<p role="alert" className={styles.error}>{t("Este navegador no pudo guardar el borrador local.","This browser couldn’t save the local draft.")}</p>}
      {content}
    </div>
    {(step>1||canAdvance)&&<footer className={styles.footer}>
      {step>1&&<button className={styles.back} onClick={back} disabled={busy}>{t("Atrás","Back")}</button>}
      {(!question||Boolean(draft.answers[step]))&&step!==26&&step!==27&&<button className={styles.primary} disabled={step===7?!file||busy:!canAdvance} onClick={step===7?parse:advance}>
        {step===7?(file?t("Leer mi CV","Read my résumé"):t("Primero elige tu CV","Choose your résumé first")):step===10?t("Sí, soy yo","Yes, that’s me"):step===29?t("Acceder a Landeo","Continue to sign in"):t("Continuar","Continue")}
      </button>}
    </footer>}
  </main>;
}

