import PreviewPlans from "../../../../components/onboarding-preview/PreviewPlans";

export default async function ExperimentPlans({searchParams}:{searchParams:Promise<{lang?:string}>}) {
  const {lang}=await searchParams;
  return <PreviewPlans locale={lang==="en"?"en":"es"} demo={false} experiment />;
}
