"use client";

import {useEffect,useState} from "react";
import {priceRegion,type PriceRegion} from "./regional-pricing";

let pending:Promise<PriceRegion>|null=null;

async function serverRegion(override:string|null):Promise<PriceRegion>{
  const response=await fetch("/api/pricing-region"+(override?"?country="+encodeURIComponent(override):""),{cache:"no-store",signal:AbortSignal.timeout(2500)});
  const data=(response.ok?await response.json():{}) as {region?:PriceRegion};
  return data.region==="MX"||data.region==="CO"?data.region:"default";
}

/** Cloudflare's own view of the visitor's country (loc=MX), straight from the edge. */
async function edgeRegion():Promise<PriceRegion>{
  const response=await fetch("/cdn-cgi/trace",{cache:"no-store",signal:AbortSignal.timeout(2500)});
  if(!response.ok)throw new Error("trace unavailable");
  const country=/^loc=([A-Z]{2})$/m.exec(await response.text())?.[1];
  if(!country)throw new Error("trace without country");
  return priceRegion(country);
}

/**
 * Fetches the visitor's price region once per page load and shares it.
 * The browser asks Cloudflare first: the hosting proxy in front of the app does not pass
 * the visitor's country to the server, while Cloudflare's trace always has it, and it is
 * the same IP signal Stripe Checkout uses to pick the charged currency.
 */
export function loadPriceRegion():Promise<PriceRegion>{
  if(!pending){
    // Local testing: add ?price_country=MX (or CO) to the page URL.
    const override=process.env.NODE_ENV==="development"?new URLSearchParams(window.location.search).get("price_country"):null;
    pending=override
      ? serverRegion(override).catch(():PriceRegion=>"default")
      : edgeRegion().catch(()=>serverRegion(null)).catch(():PriceRegion=>"default");
  }
  return pending;
}

/** The price region plus whether it has been resolved yet (for analytics). */
export function usePriceRegionState(initial:PriceRegion="default"){
  const[state,setState]=useState<{region:PriceRegion;ready:boolean}>({region:initial,ready:false});
  useEffect(()=>{let active=true;void loadPriceRegion().then(region=>{if(active)setState({region,ready:true})});return()=>{active=false}},[]);
  return state;
}

export function usePriceRegion(initial:PriceRegion="default"){
  return usePriceRegionState(initial).region;
}
