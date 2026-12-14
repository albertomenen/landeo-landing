"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {trackProductEvent} from "../../lib/analytics";
import {completeWebOnboarding, loadProfile} from "../../lib/landeo";
import {getResilientSession} from "../../lib/supabase/client";
import {clearExperimentDraft, readDraft} from "./draft";
import Link from "../SafeLink";
import { rememberLocale } from "../../lib/locale";

const authorization:Record<string,string>={eu:"citizen", resident:"permit", blue:"permit", permit:"permit", authorized:"permit", "not-yet":"sponsorship", other:"unsure"};
const modes:Record<string,string>={remote:"Remoto",hybrid:"Híbrido",onsite:"Presencial"};

export default function CompleteExperimentOnboarding({locale}:{locale:"es"|"en"}){
  const [error,setError]=useState("");
  const working=useRef(false);
  const complete=useCallback(async()=>{
    if(working.current)return;
    working.current=true;
    setError("");
    const es=locale==="es";
    try{
      const session=await getResilientSession();
      if(!session?.user){window.location.replace("/onboarding/new/access?lang="+locale);return}
      if((await loadProfile(session.user))?.onboardingCompletedAt){
        void clearExperimentDraft().catch(()=>{});
        window.location.replace("/app/jobs");return;
      }
      const saved=await readDraft(true);
      if(!saved||saved.step!==29){window.location.replace("/onboarding/new?lang="+locale);return}
      const {draft,resume}=saved;
      const titles=draft.titles;
      const goal=draft.answers[9]??"";
      const updated=await completeWebOnboarding({
        locale,
        resume:resume??null,
        answers:{
          search:draft.answers[2]??"",priorities:draft.answers[16]==="remote"?["remote"]:[],apps:draft.answers[22]??"",
          category:"",categoryLabel:titles[0]??"",specialties:titles,specialtyLabels:titles,
          experience:draft.answers[12]??"",city:[draft.city.trim(),draft.country.trim()].filter(Boolean).join(", "),
          workAuthorization:authorization[draft.answers[19]]??"unsure",currency:draft.currency,salaryMin:draft.salaryMin,salaryMax:draft.salaryMax,
          goal,interviews:0,deadline:"",blocker:"",outcome:"",source:"",promoCode:"",
        },
        experimentDetails:{
          country:draft.country.trim(),
          workModes:modes[draft.answers[16]]?[modes[draft.answers[16]]]:[],
          preferences:{answers:draft.answers,remoteCountries:draft.countries,industry:draft.industry,excludedCompanies:draft.excluded,authorizationDetail:draft.authorizationDetail,offerEmails:draft.offerEmails,offerDecisionAt:draft.offerDecisionAt},
        },
      });
      if(updated)trackProductEvent("onboarding_completed",{total_steps:29});
      rememberLocale(locale);
      await clearExperimentDraft().catch(()=>{});
      window.location.replace(updated?"/onboarding/new/plans?lang="+locale:"/app/jobs");
    }catch(reason){
      setError(reason instanceof Error?reason.message:es?"No pudimos guardar tu perfil.":"We couldn’t save your profile.");
      working.current=false;
    }
  },[locale]);
  useEffect(()=>{void complete()},[complete]);

  return <main className="auth-page" lang={locale}><section className="auth-card">
    <h1>{locale==="es"?"Estamos preparando tu perfil":"We’re getting your profile ready"}</h1>
    {error?<><p role="alert" className="form-error">{error}</p>
      <button type="button" className="button button-primary" onClick={()=>void complete()}>{locale==="es"?"Reintentar":"Try again"}</button>
      <Link href={"/onboarding/new?lang="+locale}>{locale==="es"?"Volver al onboarding":"Back to onboarding"}</Link></>
      :<p role="status">{locale==="es"?"Guardando tus preferencias…":"Saving your preferences…"}</p>}
  </section></main>;
}
