// Paywall A/B test (paywall_ab_v1): how many applications a new web user can
// send before paying. Accounts created from PAYWALL_EXPERIMENT_START on are
// split 50/50 by a hash of their user id, so the browser and the server always
// agree on the variant without storing it anywhere:
//   free5: 5 free applications, then the paywall.
//   free0: no free applications; the first "Apply" opens the paywall.
// Older accounts ("legacy") keep the 3 free applications they were promised.
// lib/paywall-experiment.ts and supabase/functions/_shared/paywall-experiment.ts
// must stay identical: the server enforces what the browser shows.
export const PAYWALL_EXPERIMENT = "paywall_ab_v1";
export const PAYWALL_EXPERIMENT_COOKIE = "landeo_paywall_ab_v1";
export const PAYWALL_EXPERIMENT_START = "2026-12-15T12:30:00Z";

export type PaywallVariant = "free5" | "free0" | "legacy";

export function paywallVariant(userId: string, createdAt: string | null | undefined): PaywallVariant {
  const created = Date.parse(createdAt ?? "");
  if (!userId || !Number.isFinite(created) || created < Date.parse(PAYWALL_EXPERIMENT_START)) return "legacy";
  let hash = 2166136261; // FNV-1a
  for (let index = 0; index < userId.length; index++) {
    hash ^= userId.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 2 === 0 ? "free5" : "free0";
}

export function freeApplicationAllowance(variant: PaywallVariant) {
  return variant === "free5" ? 5 : variant === "free0" ? 0 : 3;
}
