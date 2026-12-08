import {createServerClient} from "@supabase/ssr";
import {NextResponse,type NextRequest} from "next/server";
import {authDestination,safeAuthNext} from "../../../lib/auth-flow";

import {experimentCookie,experimentEnabled,experimentFinishPath} from "../../../lib/onboarding-experiment";

export async function GET(request:NextRequest){
  const requestUrl=new URL(request.url);const code=requestUrl.searchParams.get("code");const next=requestUrl.searchParams.get("next")||"/app/jobs";
  const safeNext=safeAuthNext(next);
  const experiment=experimentEnabled()&&request.cookies.get(experimentCookie)?.value==="A"&&experimentFinishPath(safeNext);
  const response=NextResponse.next();
  const providerError=requestUrl.searchParams.get("error_code")||requestUrl.searchParams.get("error");
  const fail=(reason:string)=>{
    const preview=authDestination(safeNext,null).startsWith("/onboarding-preview/plans");
    const target=new URL(experiment?"/onboarding/new/access":preview?"/onboarding-preview/access":"/login",requestUrl.origin);target.searchParams.set("error",reason);target.searchParams.set("next",safeNext);
    if(preview||experiment)target.searchParams.set("lang",safeNext.endsWith("lang=en")?"en":"es");
    const redirect=NextResponse.redirect(target);response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));return redirect;
  };
  if(providerError)return fail(providerError);
  if(!code)return fail("missing_code");
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return fail("configuration");
  try{
  const supabase=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll(items){items.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});
  const{data,error}=await supabase.auth.exchangeCodeForSession(code);
  if(error)return fail(error.code??"callback");
  if(!data.user)return fail("missing_code");
  const{data:profile,error:profileError}=await supabase.from("profiles").select("onboarding_completed_at").eq("id",data.user.id).maybeSingle();
  // A returning account must not be sent back to signup's onboarding destination.
  // On a transient profile failure, the dashboard remains available for retry.
  const destination=experiment?(profile?.onboarding_completed_at?"/app/jobs":safeNext):authDestination(safeNext,profileError?null:Boolean(profile?.onboarding_completed_at));
  const target=new URL(destination,requestUrl.origin);
  // Read once by the analytics bridge (auth_completed) and removed from the address bar.
  const provider=String(data.user.app_metadata?.provider??"email");
  target.searchParams.set("auth_result",profile?.onboarding_completed_at?"login":"signup");
  target.searchParams.set("auth_method",/^[a-z]{1,20}$/.test(provider)?provider:"other");
  const redirect=NextResponse.redirect(target);
  response.cookies.getAll().forEach(cookie=>redirect.cookies.set(cookie));
  return redirect;
  }catch{return fail("network")}
}
