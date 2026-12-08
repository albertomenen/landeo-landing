import { notFound, redirect } from "next/navigation";
import PreviewPlans from "../../../components/onboarding-preview/PreviewPlans";

export const metadata = { title:"Planes · Landeo", robots:{index:false,follow:false} };

export default async function Plans({searchParams}:{searchParams:Promise<{lang?:string;demo?:string;checkout?:string}>}){
  if(process.env.NODE_ENV!=="development")notFound();
  const {lang,demo,checkout}=await searchParams;
  const locale=lang==="en"?"en":"es";
  if(checkout==="success")redirect(`/onboarding-preview/welcome?lang=${locale}`);
  return <PreviewPlans locale={locale} demo={demo==="1"}/>;
}
