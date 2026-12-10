"use client";

import {useEffect,useState,type AnchorHTMLAttributes,type ReactNode} from "react";

// Campaign parameters worth carrying from a landing page into signup, so the
// visit stays attributed to its channel even when analytics is rejected.
const CARRIED=/^(utm_[a-z_]+|gclid|fbclid|ttclid|msclkid)$/;

export function carriedCampaignQuery(search:string){
  const kept=new URLSearchParams([...new URLSearchParams(search)].filter(([key,value])=>CARRIED.test(key)&&value!==""));
  const query=kept.toString();
  return query?"?"+query:"";
}

type Props=Omit<AnchorHTMLAttributes<HTMLAnchorElement>,"href">&{href?:string;children:ReactNode};

/** A link to /signup that keeps the visitor's utm_* and click ids. */
export default function SignupLink({href="/signup",children,...props}:Props){
  const[target,setTarget]=useState(href);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- The query string is only known in the browser.
  useEffect(()=>setTarget(href+carriedCampaignQuery(window.location.search)),[href]);
  return <a href={target} {...props}>{children}</a>;
}
