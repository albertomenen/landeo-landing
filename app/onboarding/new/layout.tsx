import {cookies} from "next/headers";
import {notFound,redirect} from "next/navigation";
import type {ReactNode} from "react";
import {experimentCookie,experimentEnabled} from "../../../lib/onboarding-experiment";

export const metadata={robots:{index:false,follow:false}};

export default async function ExperimentLayout({children}:{children:ReactNode}) {
  if(!experimentEnabled())notFound();
  if((await cookies()).get(experimentCookie)?.value!=="A")redirect("/signup?ab_routed=1");
  return children;
}
