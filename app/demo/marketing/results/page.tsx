import type { Metadata } from "next";
import ProductApp from "../../../../components/ProductApp";

export const metadata: Metadata = {
  title: "Landeo — Results (marketing)",
  description: "Sample results screen with fictional data for Landeo marketing.",
  robots: { index: false, follow: false },
};

export default function MarketingResultsDemoPage() {
  return <ProductApp view="results" demo initialLocale="en" />;
}
