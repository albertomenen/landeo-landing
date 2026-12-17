import type {Metadata} from "next";
import {headers} from "next/headers";
import {detectLandingLocale} from "../../lib/locale";
import PricingPage from "./PricingPage";
import PromoAutoCheckout from "../../components/PromoAutoCheckout";
import {priceRegion} from "../../lib/regional-pricing";
import {countryFromHeaders} from "../../lib/geo-country";

export async function generateMetadata():Promise<Metadata>{
  const locale=detectLandingLocale(await headers());
  const title=locale==="es"?"Precios de Landeo":"Landeo pricing";
  const description=locale==="es"?"Planes sencillos de candidaturas automáticas, con todas las funciones incluidas.":"Simple application plans with every Landeo feature included.";
  return {title,description,openGraph:{title,description,images:[]},twitter:{title,description,images:[]}};
}

export default async function Pricing(){
  const requestHeaders=await headers();
  const locale=detectLandingLocale(requestHeaders);
  const region=priceRegion(countryFromHeaders(requestHeaders));
  return <><PricingPage initialLocale={locale} initialRegion={region}/><PromoAutoCheckout/></>;
}
