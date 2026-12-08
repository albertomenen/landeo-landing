import type { Metadata } from "next";
import ProductApp from "../../../components/ProductApp";

export const metadata: Metadata = {
  title: "Landeo — Marketing",
  description:
    "Entorno aislado con datos ficticios para demostraciones de Landeo.",
  robots: { index: false, follow: false },
};

export default async function MarketingDemoPage({searchParams}:{searchParams:Promise<{lang?:string;paywall?:string}>}) {
  const {lang,paywall}=await searchParams;
  return <ProductApp view="jobs" demo initialLocale={lang==="es"||lang==="en"?lang:undefined} paywallPreview={process.env.NODE_ENV==="development"&&paywall==="1"} />;
}
