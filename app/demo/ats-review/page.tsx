import type { Metadata } from "next";
import AtsReviewDemo from "../../../components/ats-review/AtsReviewDemo";

export const metadata: Metadata = {
  title: "Landeo — Revisión ATS (prototipo)",
  description: "Prototipo de la revisión ATS del CV.",
  robots: { index: false, follow: false },
};

export default function AtsReviewDemoPage() {
  return <AtsReviewDemo />;
}
