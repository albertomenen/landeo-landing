import OnboardingPreview from "../../components/onboarding-preview/OnboardingPreview";

export const metadata = { title: "Onboarding · Landeo", robots: { index: false, follow: false } };

export default function OnboardingPreviewPage() {
  if (process.env.NODE_ENV !== "development" && process.env.LANDEO_ONBOARDING_PREVIEW !== "1") {
    return null;
  }
  return <OnboardingPreview />;
}
