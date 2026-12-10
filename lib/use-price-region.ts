"use client";

import {useEffect,useState} from "react";
import type {PriceRegion} from "./regional-pricing";

let pending:Promise<PriceRegion>|null=null;

/** Fetches the visitor's price region once per page load and shares it. */
export function loadPriceRegion():Promise<PriceRegion>{
  if(!pending){
    // Local testing: add ?price_country=MX (or CO) to the page URL.
    const override=process.env.NODE_ENV==="development"?new URLSearchParams(window.location.search).get("price_country"):null;
    pending=fetch("/api/pricing-region"+(override?"?country="+encodeURIComponent(override):""),{cache:"no-store"})
      .then(async response=>(response.ok?await response.json():{}) as {region?:PriceRegion})
      .then((data):PriceRegion=>data.region==="MX"||data.region==="CO"?data.region:"default")
      .catch(()=>"default" as const);
  }
  return pending;
}

export function usePriceRegion(initial:PriceRegion="default"){
  const[region,setRegion]=useState<PriceRegion>(initial);
  useEffect(()=>{let active=true;void loadPriceRegion().then(value=>{if(active)setRegion(value)});return()=>{active=false}},[]);
  return region;
}
