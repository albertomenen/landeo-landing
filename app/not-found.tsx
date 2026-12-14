import type {Metadata} from "next";
import {headers} from "next/headers";
import Link from "../components/SafeLink";
import {Brand} from "../components/Brand";
import {detectLandingLocale} from "../lib/locale";

export const metadata:Metadata={title:"Página no encontrada · Landeo",robots:{index:false,follow:true}};

export default async function NotFound(){
  const es=detectLandingLocale(await headers())==="es";
  const t=(spanish:string,english:string)=>es?spanish:english;
  return <main className="auth-page" lang={es?"es":"en"}>
    <header><Brand/><Link href="/">{t("Volver a inicio","Back to home")}</Link></header>
    <section className="auth-card">
      <span className="auth-icon">?</span>
      <p className="overline">{t("ERROR 404","ERROR 404")}</p>
      <h1>{t("Esta página no existe.","This page doesn't exist.")}</h1>
      <p>{t("Puede que el enlace esté mal escrito o que la página se haya movido.","The link may be mistyped or the page may have moved.")}</p>
      <Link className="button button-primary" href="/">{t("Ir al inicio","Go to the home page")} <span>→</span></Link>
      <p className="auth-switch">{t("¿Buscas trabajo?","Looking for a job?")} <Link href="/signup">{t("Crea tu perfil gratis","Create your free profile")}</Link> · {t("¿Ya tienes cuenta?","Have an account?")} <Link href="/app/jobs">{t("Ver mis ofertas","See my jobs")}</Link></p>
    </section>
  </main>;
}
