"use client";

import {useEffect,useState} from "react";
import Link from "./SafeLink";
import {planApplications,regionalPlans,type PlanId} from "../lib/regional-pricing";
import {usePriceRegion} from "../lib/use-price-region";

const names:Record<PlanId,string>={starter:"Starter",pro:"Pro",sprint:"Sprint"};

/** On /signup?plan=…, reminds the visitor which plan they picked and its price in their currency. */
export function SelectedPlanNote({locale}:{locale:"es"|"en"}){
  const[plan,setPlan]=useState<PlanId|null>(null);
  const region=usePriceRegion();
  useEffect(()=>{
    const value=new URLSearchParams(window.location.search).get("plan");
    if(value==="starter"||value==="pro"||value==="sprint")queueMicrotask(()=>setPlan(value));
  },[]);
  if(!plan)return null;
  const es=locale==="es";
  const price=regionalPlans(region,locale).byId[plan].price;
  const period=plan==="sprint"?(es?"cada 3 meses":"every 3 months"):(es?"/mes":"/month");
  return <div className="auth-selected-plan" role="note">
    <p><strong>{es?"Has elegido el plan":"You picked the"} {names[plan]}{es?"":" plan"}</strong> · {price}{plan==="sprint"?" ":""}{period} · {planApplications[plan]} {es?"postulaciones":"applications"}</p>
    <p>{es?"Primero crea tu cuenta. Al pagar, este plan ya estará seleccionado.":"Create your account first. When you pay, this plan will already be selected."} <Link href="/pricing">{es?"Cambiar plan":"Change plan"}</Link></p>
  </div>;
}
