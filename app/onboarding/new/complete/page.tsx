import CompleteExperimentOnboarding from "../../../../components/onboarding-preview/CompleteExperimentOnboarding";

export default async function ExperimentComplete({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const {lang}=await searchParams;
  return <CompleteExperimentOnboarding locale={lang==="en"?"en":"es"}/>;
}
