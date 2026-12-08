import {notFound} from "next/navigation";
import ProductApp from "../../../components/ProductApp";

export const metadata={title:"Landeo",robots:{index:false,follow:false}};

export default async function WelcomePreview({searchParams}:{searchParams:Promise<{lang?:string}>}){
  if(process.env.NODE_ENV!=="development")notFound();
  const {lang}=await searchParams;
  return <ProductApp view="jobs" initialLocale={lang==="en"?"en":"es"} demo checkoutTour/>;
}
