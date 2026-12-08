import AuthCard from "../../../components/AuthCard";
import {notFound} from "next/navigation";

export const metadata = { title:"Acceso · Landeo", robots:{index:false,follow:false} };

export default async function PreviewAccess({searchParams}:{searchParams:Promise<{lang?:string}>}){
  if(process.env.NODE_ENV!=="development")notFound();
  const {lang}=await searchParams;
  return <AuthCard mode="signup" preview locale={lang==="en"?"en":"es"}/>;
}
