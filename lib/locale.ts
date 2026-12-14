import {countryFromHeaders} from "./geo-country";

export type LandingLocale="es"|"en";

const spanishSpeakingCountries=new Set([
  "AR","BO","CL","CO","CR","CU","DO","EC","SV","GQ","GT","HN","MX","NI","PA","PY","PE","PR","ES","UY","VE",
]);

export const LOCALE_COOKIE="landeo-locale";

/** The language the visitor picked earlier (cookie set by rememberLocale), if any. */
export function savedLocaleFromCookie(cookieHeader:string|null|undefined):LandingLocale|null{
  const match=/(?:^|;\s*)landeo-locale=(es|en)(?:;|$)/.exec(cookieHeader??"");
  return match?match[1] as LandingLocale:null;
}

/** Saves the chosen language for the browser and, via a cookie, for the server's first render. */
export function rememberLocale(next:LandingLocale){
  try{window.localStorage.setItem(LOCALE_COOKIE,next)}catch{/* Optional storage. */}
  try{document.cookie=`${LOCALE_COOKIE}=${next}; Path=/; Max-Age=31536000; SameSite=Lax`}catch{/* Optional. */}
}

export function detectLandingLocale(requestHeaders:{get(name:string):string|null}):LandingLocale{
  const saved=savedLocaleFromCookie(requestHeaders.get("cookie"));
  if(saved) return saved;
  const country=countryFromHeaders(requestHeaders)??"";
  if(spanishSpeakingCountries.has(country)) return "es";
  const accepted=requestHeaders.get("accept-language")??"";
  if(/(^|,)\s*es(?:-|;|,|$)/i.test(accepted)) return "es";
  if(country||accepted) return "en";
  return "es";
}
