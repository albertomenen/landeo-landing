import {NextRequest, NextResponse} from "next/server";
import {campaignParams,experimentCookie, experimentEnabled, experimentEntry, experimentVariant} from "../../../../lib/onboarding-experiment";

export function GET(request: NextRequest) {
  const existing=experimentVariant(request.cookies.get(experimentCookie)?.value);
  const enabled=experimentEnabled();
  const variant=existing??(crypto.getRandomValues(new Uint8Array(1))[0]<128?"A":"B");
  const target=new URL(enabled&&variant==="A"?experimentEntry:"/signup",request.url);
  target.search=campaignParams(request.nextUrl.searchParams).toString();
  if(enabled&&variant==="B")target.searchParams.set("ab_routed","1");
  const response=NextResponse.redirect(target,303);
  response.headers.set("Cache-Control","private, no-store");
  if(enabled&&!existing)response.cookies.set(experimentCookie,variant,{
    path:"/",maxAge:60*60*24*30,sameSite:"lax",secure:request.nextUrl.protocol==="https:",
  });
  return response;
}
