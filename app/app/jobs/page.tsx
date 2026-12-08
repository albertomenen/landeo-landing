import {redirect} from "next/navigation";
import ProductApp from "../../../components/ProductApp";

export default async function JobsPage({searchParams}:{searchParams:Promise<{checkout?:string;lang?:string;session_id?:string}>}){
  const {checkout,lang,session_id}=await searchParams;
  if(checkout==="success"){
    const explicitLocale=lang==="en"||lang==="es"?lang:undefined;
    if(session_id)redirect(`/app/jobs?checkout=success${explicitLocale?"&lang="+explicitLocale:""}`);
    return <ProductApp view="jobs" initialLocale={explicitLocale} checkoutTour/>;
  }
  return <ProductApp view="jobs"/>;
}
