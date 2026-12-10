"use client";

import {useEffect,useState} from "react";
import {priceRegion,type PriceRegion} from "./regional-pricing";

let pending:Promise<PriceRegion>|null=null;

async function serverRegion(override:string|null):Promise<PriceRegion>{
  const response=await fetch("/api/pricing-region"+(override?"?country="+encodeURIComponent(override):""),{cache:"no-store"});
  const data=(response.ok?await response.json():{}) as {region?:PriceRegion};
  return data.region==="MX"||data.region==="CO"?data.region:"default";
}

/** Cloudflare's own view of the visitor's country (loc=MX), straight from the edge. */
async function edgeRegion():Promise<PriceRegion>{
  const response=await fetch("/cdn-cgi/trace",{cache:"no-store"});
  if(!response.ok)return "default";
  return priceRegion(/^loc=([A-Z]{2})$/m.exec(await response.text())?.[1]);
}

/** Fetches the visitor's price region once per page load and shares it. */
export function loadPriceRegion():Promise<PriceRegion>{
  if(!pending){
    // Local testing: add ?price_country=MX (or CO) to the page URL.
    const override=process.env.NODE_ENV==="development"?new URLSearchParams(window.location.search).get("price_country"):null;
    pending=serverRegion(override)
      .catch(():PriceRegion=>"default")
      // If the server could not see the country, ask the Cloudflare edge directly.
      .then(region=>region!=="default"||override?region:edgeRegion().catch(():PriceRegion=>"default"));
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
