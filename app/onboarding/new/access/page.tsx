import AuthCard from "../../../../components/AuthCard";

export default async function ExperimentAccess({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const {lang}=await searchParams;
  return <AuthCard mode="signup" onboardingExperiment locale={lang==="en"?"en":"es"} />;
}
