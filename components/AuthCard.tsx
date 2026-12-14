"use client";

import Link from "./SafeLink";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {Session} from "@supabase/supabase-js";
import {Brand} from "./Brand";
import {createSupabaseBrowserClient,getOAuthProviderAvailability,type OAuthProviderAvailability} from "../lib/supabase/client";
import {AUTH_EMAIL_CODE_LENGTH,AUTH_LEGACY_CODE_LENGTH,AUTH_MAX_CODE_LENGTH,AUTH_PENDING_KEY,AUTH_RESEND_SECONDS,isValidAuthCode,withTimeout,authDestination,authErrorCategory,parsePendingCode,readableAuthError,safeAuthNext} from "../lib/auth-flow";
import {trackProductEvent} from "../lib/analytics";
import {safeErrorCode} from "../lib/onboarding-operation";
import {SelectedPlanNote} from "./SelectedPlanNote";

const OAUTH_REDIRECT_TIMEOUT_MS=10_000;

export default function AuthCard({mode,preview=false,onboardingExperiment=false,locale="es"}:{mode:"login"|"signup";preview?:boolean;onboardingExperiment?:boolean;locale?:"es"|"en"}){
  const t=(es:string,en:string)=>locale==="en"?en:es;
  const[email,setEmail]=useState("");const[requestedEmail,setRequestedEmail]=useState("");
  const[code,setCode]=useState("");const[sent,setSent]=useState(false);
  const[loading,setLoading]=useState(false);const[error,setError]=useState("");
  const[resendIn,setResendIn]=useState(0);const[inAppBrowser,setInAppBrowser]=useState(false);
  // Google is verified for this project: show it at once instead of after the settings round-trip (slow networks saw an email-only form). The check still hides it if Supabase reports it disabled.
  const[oauthProviders,setOauthProviders]=useState<OAuthProviderAvailability>({google:true,apple:false});
  const redirectTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const operation=useRef(false);
  const codeForm=useRef<HTMLFormElement|null>(null);
  const autoSubmit=useRef<ReturnType<typeof setTimeout>|null>(null);
  // requestSubmit is missing in older Safari and some in-app browsers.
  const submitCode=()=>{const form=codeForm.current;if(!form)return;if(typeof form.requestSubmit==="function")form.requestSubmit();else form.dispatchEvent(new Event("submit",{cancelable:true,bubbles:true}))};
  const rememberPending=(address:string)=>{try{window.sessionStorage.setItem(AUTH_PENDING_KEY,JSON.stringify({email:address,mode,at:Date.now()}))}catch{/* Private mode: the screen simply will not survive a refresh. */}};
  const forgetPending=()=>{try{window.sessionStorage.removeItem(AUTH_PENDING_KEY)}catch{/* Nothing to clear. */}};
  const nextPath=()=>onboardingExperiment?"/onboarding/new/complete?lang="+locale:preview?"/onboarding-preview/plans?lang="+locale:safeAuthNext(new URLSearchParams(window.location.search).get("next"),mode==="signup"?"/onboarding":"/app/jobs");
  const callback=()=>`${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`;
  async function finishAccess(userId:string){
    if(preview&&process.env.NODE_ENV==="development"){window.location.replace(nextPath());return}
    let completed:boolean|null=null;
    try{
      const{data,error:profileError}=await withTimeout(Promise.resolve(createSupabaseBrowserClient().from("profiles").select("onboarding_completed_at").eq("id",userId).maybeSingle()),6_000,"profile");
      if(!profileError)completed=Boolean(data?.onboarding_completed_at);
    }catch{/* A profile outage must not invalidate a successful sign-in. */}
    if(onboardingExperiment){window.location.replace(completed===true?"/app/jobs":nextPath());return}
    window.location.replace(authDestination(nextPath(),completed));
  }
  useEffect(()=>{
    let active=true;
    const authError=new URLSearchParams(window.location.search).get("error");
    trackProductEvent("auth_viewed",{mode,has_error:Boolean(authError)});
    try{
      const pending=parsePendingCode(window.sessionStorage.getItem(AUTH_PENDING_KEY),mode);
      if(pending){setEmail(pending.email);setRequestedEmail(pending.email);setSent(true);setResendIn(pending.resendIn);trackProductEvent("auth_code_step_restored",{mode})}
    }catch{/* Storage can be unavailable; the form starts empty. */}
    if(authError){setError(readableAuthError(authError,locale));trackProductEvent("auth_error_shown",{mode,reason:authErrorCategory(authError)})}
    setInAppBrowser(/Instagram|FBAN|FBAV|MicroMessenger|TikTok|LinkedInApp|\bLine\//i.test(navigator.userAgent));
    try{
      void createSupabaseBrowserClient().auth.getSession().then(({data}:{data:{session:Session|null}})=>{
        if(active&&data.session){trackProductEvent("auth_existing_session",{mode});void finishAccess(data.session.user.id)}
      }).catch(()=>{/* The form remains available for retry. */});
    }catch{/* Configuration errors surface when submitting. */}
    const onPageShow=()=>{if(redirectTimer.current)clearTimeout(redirectTimer.current);operation.current=false;setLoading(false)};
    window.addEventListener("pageshow",onPageShow);
    return()=>{active=false;window.removeEventListener("pageshow",onPageShow);if(redirectTimer.current)clearTimeout(redirectTimer.current)};
    // eslint-disable-next-line react-hooks/exhaustive-deps -- This effect only initializes each auth page.
  },[mode]);
  useEffect(()=>{let active=true;void getOAuthProviderAvailability().then(value=>{if(active)setOauthProviders(value)});return()=>{active=false}},[]);
  useEffect(()=>{if(resendIn<=0)return;const timer=window.setTimeout(()=>setResendIn(value=>Math.max(0,value-1)),1000);return()=>window.clearTimeout(timer)},[resendIn]);
  async function sendEmailCode(){
    if(operation.current||resendIn>0)return;
    operation.current=true;setLoading(true);setError("");
    const address=(sent?requestedEmail:email).trim().toLowerCase();
    trackProductEvent("auth_email_submitted",{mode});
    try{
      const{error:authError}=await withTimeout(Promise.resolve(createSupabaseBrowserClient().auth.signInWithOtp({email:address,options:{emailRedirectTo:callback(),shouldCreateUser:mode==="signup"}})),20_000,"send");
      if(authError)throw authError;
      setRequestedEmail(address);setSent(true);setCode("");setResendIn(AUTH_RESEND_SECONDS);rememberPending(address);
      trackProductEvent("auth_link_sent",{mode});trackProductEvent("auth_code_sent",{mode});
    }catch(authError){
      const reason=authErrorCategory(authError);if(reason==="rate_limited")setResendIn(60);
      trackProductEvent("auth_submit_failed",{mode,reason,error_code:safeErrorCode(authError)});setError(readableAuthError(authError,locale));
    }finally{operation.current=false;setLoading(false)}
  }
  async function verifyEmailCode(event:FormEvent){
    event.preventDefault();if(operation.current)return;
    if(!isValidAuthCode(code)){setError(t("Introduce el código completo del último correo (son 6 u 8 dígitos).","Enter the full code from the latest email (6 or 8 digits)."));return}
    operation.current=true;setLoading(true);setError("");trackProductEvent("auth_code_submitted",{mode});
    try{
      const{data,error:authError}=await withTimeout(Promise.resolve(createSupabaseBrowserClient().auth.verifyOtp({email:requestedEmail,token:code,type:"email"})),20_000,"verify");
      if(authError)throw authError;
      if(!data.session||!data.user)throw new Error("No se pudo establecer la sesión.");
      trackProductEvent("auth_code_verified",{mode});forgetPending();await finishAccess(data.user.id);
    }catch(authError){trackProductEvent("auth_code_failed",{mode,reason:authErrorCategory(authError),error_code:safeErrorCode(authError)});setError(readableAuthError(authError,locale))}
    finally{operation.current=false;setLoading(false)}
  }
  async function emailLogin(event:FormEvent){event.preventDefault();await sendEmailCode()}
  async function oauth(provider:"google"|"apple"){
    if(operation.current)return;operation.current=true;setLoading(true);setError("");
    try{
      trackProductEvent("auth_oauth_started",{mode,provider});
      const{data,error:authError}=await createSupabaseBrowserClient().auth.signInWithOAuth({provider,options:{redirectTo:callback(),skipBrowserRedirect:true}});
      if(authError)throw authError;if(!data.url)throw new Error("No hemos podido abrir el proveedor de acceso.");
      redirectTimer.current=setTimeout(()=>{operation.current=false;setLoading(false);setError(t("El proveedor está tardando en abrirse. Prueba en Chrome o Safari, o continúa con un código por email.","The sign-in provider is taking longer than expected. Try Chrome or Safari, or continue with an email code."))},OAUTH_REDIRECT_TIMEOUT_MS);
      window.location.assign(data.url);
    }catch(authError){trackProductEvent("auth_oauth_failed",{mode,provider,reason:authErrorCategory(authError)});operation.current=false;setLoading(false);setError(readableAuthError(authError,locale))}
  }
  const hasOAuth=oauthProviders.google||oauthProviders.apple;
  return <main className="auth-page" lang={locale}><header><Brand/><Link href={onboardingExperiment?"/onboarding/new?lang="+locale:preview?"/onboarding-preview?lang="+locale:"/"}>{preview||onboardingExperiment?t("Volver a la carta","Back to your letter"):t("Volver a inicio","Back to home")}</Link></header><section className="auth-card">
    <span className="auth-icon">{mode==="login"?"↗":"✦"}</span><p className="overline">{preview||onboardingExperiment?t("TU CUENTA LANDEO","YOUR LANDEO ACCOUNT"):mode==="login"?"TE DAMOS LA BIENVENIDA":"EMPIEZA GRATIS"}</p>
    <h1>{preview||onboardingExperiment?t("Accede para continuar","Sign in to continue"):mode==="login"?"Vuelve a tus oportunidades.":"Crea tu perfil universal."}</h1>
    <p>{preview||onboardingExperiment?t("Entra o crea tu cuenta con Google o con un código por correo.","Sign in or create an account with Google or an email code."):mode==="login"?"Accede con Google o con un código por email, sin contraseña.":"Explora y guarda empleos gratis. Solo pagarás si decides postularte."}</p>
    {mode==="signup"&&!preview&&!onboardingExperiment&&<SelectedPlanNote locale={locale}/>}
    {inAppBrowser&&<p className="auth-browser-hint">{t("Estás dentro del navegador de otra aplicación. Para usar Google, abre Landeo en Chrome o Safari desde el menú ⋮. También puedes acceder aquí con tu código por email.","You are using an in-app browser. To use Google, open Landeo in Chrome or Safari from the ⋮ menu, or sign in here with an email code.")}</p>}
    {sent?<div className="magic-sent" data-clarity-mask="true"><h2>{t("Revisa tu correo","Check your email")}</h2>
      <p role="status">{t("Introduce el código que te hemos enviado a","Enter the code we sent to")} <strong>{requestedEmail}</strong>. {t("Puedes consultar el correo en otra aplicación y volver aquí.","You can check your email in another app and return here.")}</p>
      <form ref={codeForm} onSubmit={verifyEmailCode} aria-busy={loading}>
        <label htmlFor="auth-email-code">{t("Código de acceso","Sign-in code")}</label>
        <input id="auth-email-code" className="auth-code-input" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}|[0-9]{8}" maxLength={AUTH_MAX_CODE_LENGTH} value={code} onChange={event=>{const next=event.target.value.replace(/\D/g,"").slice(0,AUTH_MAX_CODE_LENGTH);setCode(next);if(autoSubmit.current)clearTimeout(autoSubmit.current);if(next.length===AUTH_LEGACY_CODE_LENGTH)autoSubmit.current=setTimeout(submitCode,0);else if(next.length===AUTH_EMAIL_CODE_LENGTH)autoSubmit.current=setTimeout(submitCode,900)}} placeholder="000000" required autoFocus disabled={loading} aria-describedby="auth-code-help"/>
        <small className="auth-code-count" aria-live="polite">{code.length?t(`${code.length} dígitos`,`${code.length} digits`):t("Escribe o pega el código del correo","Type or paste the code from your email")}</small>
        <button className="button button-primary" type="submit" disabled={loading}>{loading?t("Verificando…","Verifying…"):t("Verificar y continuar →","Verify and continue →")}</button>
      </form>
      <p id="auth-code-help">{t("Usa el código del último correo. Revisa también la carpeta de spam. Si prefieres el enlace del correo, ábrelo en el navegador donde lo solicitaste.","Use the code from the latest email. Check your spam folder too. If you use the email link, open it in the browser where you requested it.")}</p>
      <button className="button button-ghost" type="button" disabled={loading||resendIn>0} onClick={sendEmailCode}>{resendIn>0?t(`Reenviar en ${resendIn}s`,`Resend in ${resendIn}s`):t("Reenviar código","Resend code")}</button>
      <button className="text-button" type="button" disabled={loading} onClick={()=>{setSent(false);setCode("");setError("");setResendIn(0);forgetPending()}}>{t("Usar otro email","Use another email")}</button>
    </div>:<>
    {hasOAuth&&<>{oauthProviders.google&&<button className="social-button social-button-primary" type="button" disabled={loading} onClick={()=>oauth("google")}><b>G</b>{t("Continuar con Google","Continue with Google")}</button>}{oauthProviders.apple&&<button className="social-button" type="button" disabled={loading} onClick={()=>oauth("apple")}><b></b>{t("Continuar con Apple","Continue with Apple")}</button>}<div className="or"><span/>{t("o con tu email","or use your email")}<span/></div></>}
    <form onSubmit={emailLogin} aria-busy={loading}>
      <label htmlFor="auth-email">Email</label><input id="auth-email" type="email" required autoComplete="email" disabled={loading} value={email} onChange={event=>setEmail(event.target.value)} placeholder={t("tu@email.com","you@example.com")}/>
      <button className="button button-primary" type="submit" disabled={loading||resendIn>0}>{loading?t("Enviando…","Sending…"):resendIn>0?t(`Espera ${resendIn}s`,`Wait ${resendIn}s`):t("Recibir código por email →","Get a code by email →")}</button>
      <button className="text-button" type="button" disabled={loading} onClick={()=>{const address=email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)){setError(t("Escribe tu email y pulsa de nuevo «Ya tengo un código».","Enter your email and select “I already have a code” again."));return}setError("");setRequestedEmail(address);setSent(true);setCode("");rememberPending(address);trackProductEvent("auth_has_code_clicked",{mode})}}>{t("Ya tengo un código","I already have a code")}</button>
    </form></>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {sent&&hasOAuth&&<><div className="or"><span/>{t("o","or")}<span/></div>{oauthProviders.google&&<button className="social-button" type="button" disabled={loading} onClick={()=>oauth("google")}><b>G</b>{t("Continuar con Google","Continue with Google")}</button>}{oauthProviders.apple&&<button className="social-button" type="button" disabled={loading} onClick={()=>oauth("apple")}><b></b>{t("Continuar con Apple","Continue with Apple")}</button>}</>}
    <small>{t("Al continuar aceptas los","By continuing, you agree to the")} <Link href="/terms">{t("Términos","Terms")}</Link> {t("y la","and")} <Link href="/privacy">{t("Política de privacidad","Privacy Policy")}</Link>.</small>
    {preview?<p className="auth-switch"><Link href={"/onboarding-preview/plans?demo=1&lang="+locale}>{t("Ver los planes de prueba","Preview the plans")}</Link></p>:!onboardingExperiment&&<p className="auth-switch">{mode==="login"?"¿Aún no tienes cuenta?":"¿Ya tienes cuenta?"} <Link href={mode==="login"?"/signup":"/login"}>{mode==="login"?"Crear perfil":"Entrar"}</Link></p>}
  </section></main>;
}
