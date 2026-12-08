import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import AuthCard from "../../components/AuthCard";
import {campaignParams,experimentSignupQuery,experimentCookie,experimentEnabled,experimentEntry,experimentVariant} from "../../lib/onboarding-experiment";

export default async function Signup({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const params=await searchParams;
  // Preserve direct invitations, checkout links, recovery, and other targeted signup journeys.
  if(experimentEnabled()&&experimentSignupQuery(Object.keys(params))){
    const variant=experimentVariant((await cookies()).get(experimentCookie)?.value);
    const campaign=campaignParams(Object.entries(params).flatMap(([key,value])=>typeof value==="string"?[[key,value] as [string,string]]:[])).toString();
    const query=campaign?"?"+campaign:"";
    if(!variant&&params.ab_routed!=="1")redirect("/api/onboarding/experiment"+query);
    if(variant==="A")redirect(experimentEntry+query);
  }
  return <AuthCard mode="signup"/>;
}
