/**
 * Regional pricing shown on the web. Stripe picks the charged currency itself
 * from the buyer's IP, using the currency_options on each live Price, so this
 * table MUST match those options: add a country here only after its currency
 * is on the Stripe prices, or the page would promise a price Stripe won't charge.
 *
 * Current test (from 2026-12-10): Mexico and Colombia only.
 */

export type PlanId = "starter" | "pro" | "sprint";
export type PriceRegion = "default" | "MX" | "CO";

type RegionPrices = { currency: "EUR" | "MXN" | "COP"; minor: Record<PlanId, number> };

const regions: Record<PriceRegion, RegionPrices> = {
  default: { currency: "EUR", minor: { starter: 1499, pro: 3499, sprint: 8999 } },
  MX: { currency: "MXN", minor: { starter: 17900, pro: 39900, sprint: 99900 } },
  CO: { currency: "COP", minor: { starter: 2490000, pro: 5990000, sprint: 14990000 } },
};

export const planApplications: Record<PlanId, number> = { starter: 50, pro: 200, sprint: 600 };

export function priceRegion(country: string | null | undefined): PriceRegion {
  const code = (country ?? "").toUpperCase();
  return code === "MX" || code === "CO" ? code : "default";
}

/** Formats an amount in minor units the way each market expects: 14,99 € · MX$179 · COP 24.900. */
export function formatRegionalPrice(region: PriceRegion, minor: number, locale: "es" | "en", { cents = false } = {}) {
  const { currency } = regions[region];
  const value = minor / 100;
  if (currency === "MXN") {
    // Plan prices are whole pesos (MX$179); per-unit amounts keep cents (MX$2.00, not MX$2).
    const whole = Number.isInteger(value) && !cents;
    return "MX$" + new Intl.NumberFormat("es-MX", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(value);
  }
  if (currency === "COP") {
    return "COP " + new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 }).format(Math.round(value));
  }
  return new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-IE", { style: "currency", currency: "EUR" }).format(value);
}

export type RegionalPlan = {
  id: PlanId;
  minor: number;
  price: string;
  perApplication: string;
};

export function regionalPlans(region: PriceRegion, locale: "es" | "en") {
  const { minor } = regions[region];
  const fmt = (amount: number) => formatRegionalPrice(region, amount, locale);
  const plans = (Object.keys(minor) as PlanId[]).map<RegionalPlan>((id) => ({
    id,
    minor: minor[id],
    price: fmt(minor[id]),
    perApplication: formatRegionalPrice(region, Math.round(minor[id] / planApplications[id]), locale, { cents: true }),
  }));
  const starterUnit = minor.starter / planApplications.starter;
  const proUnit = minor.pro / planApplications.pro;
  return {
    region,
    currency: regions[region].currency,
    plans,
    byId: Object.fromEntries(plans.map((plan) => [plan.id, plan])) as Record<PlanId, RegionalPlan>,
    /** How much cheaper each Pro application is than a Starter one, in %. */
    proDiscountPercent: Math.round((1 - proUnit / starterUnit) * 100),
    /** Three months of Pro, and what Sprint saves against it. */
    sprintWas: fmt(minor.pro * 3),
    sprintSaving: fmt(minor.pro * 3 - minor.sprint),
    /** Sprint spread over its three months: 89,99 € → 29,99 €, MX$333, COP 50.000. */
    sprintMonthly: fmt(regions[region].currency === "COP" ? Math.round(minor.sprint / 3 / 100000) * 100000 : Math.floor(minor.sprint / 3)),
  };
}
