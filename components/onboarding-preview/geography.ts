import { remoteLocationEligibility, resolveCountryCode } from "../../lib/job-location.ts";
import type { Draft } from "./draft.ts";
import type { PreviewJob } from "./catalogue.ts";

export const normalize = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const cities:Record<string,string>={madrid:"ES",barcelona:"ES",valencia:"ES",sevilla:"ES",bogota:"CO",medellin:"CO",cdmx:"MX","ciudad de mexico":"MX","mexico city":"MX","buenos aires":"AR",lima:"PE",berlin:"DE",london:"GB",lisbon:"PT",santiago:"CL",quito:"EC"};
const countryOf = (country:string,location:string) => resolveCountryCode(country,location) || cities[normalize(location.split(",")[0])] || "";

export function previewLocationRank(job:PreviewJob,draft:Pick<Draft,"city"|"country"|"countries">):number {
  const place=job.location??"";
  const city=normalize(draft.city.split(",")[0]);
  const sameCity=Boolean(city && normalize(place).split(/[·,;]/).some(part=>part.trim()===city));
  const home=countryOf(draft.country,draft.city);
  const remoteCountries=draft.countries.filter(country=>country!=="WORLD").map(country=>countryOf(country,"")).filter(Boolean);
  if(job.work_mode==="Remoto"){
    const markets=[...new Set([home,...remoteCountries].filter(Boolean))];
    if(!markets.length && !city && !draft.countries.length) return 0;
    const remoteJob={location:place,market:"",workMode:"remote" as const};
    if(markets.some(market=>remoteLocationEligibility(remoteJob,"",market)===true))return sameCity?3:1;
    return remoteLocationEligibility(remoteJob,"","")===true?1:-1;
  }
  if(!home&&!city&&!draft.countries.length)return 0;
  const market=countryOf("",place);
  if(home&&market&&home!==market)return -1;
  // Remote destinations do not authorize a move or an on-site preference overseas.
  if(!home&&!city)return -1;
  if(sameCity)return 3;
  return home&&market===home?2:-1;
}
