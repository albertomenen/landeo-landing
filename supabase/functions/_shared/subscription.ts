import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

type SubscriptionRow = { status: string; current_period_end: string | null };

// A user can briefly hold more than one live row (upgrade, trial plus paid
// plan). `.maybeSingle()` errors in that case, so read every live row and
// grant access when any of them is still current. Query errors are thrown so
// a transient failure is never mistaken for "no subscription".
export async function hasActiveStripeSubscription(admin: SupabaseClient, userId: string) {
  const { data, error } = await admin.from("stripe_subscriptions")
    .select("status,current_period_end").eq("user_id", userId)
    .in("status", ["active", "trialing"]);
  if (error) throw error;
  const now = Date.now();
  return ((data ?? []) as SubscriptionRow[]).some((row) => !row.current_period_end || Date.parse(row.current_period_end) > now);
}

// Starter subscribers can Auto Apply at most 3 times a day; Pro and Sprint up
// to 10 (the auto_apply_settings column's ceiling). Older Starter prices still
// have live subscribers: the pre-regional one and the regional one on the old
// shared Stripe account (before the move to the Getlandeo account).
const LEGACY_STARTER_PRICE_IDS = ["price_1UBtPfIQH5QsDzFdbIdSQ47W", "price_1Ul5INIQH5QsDzFdXd0vKIFo"];
export const STARTER_DAILY_AUTO_APPLY_CAP = 3;

export async function autoApplyDailyCap(admin: SupabaseClient, userId: string) {
  const starterIds = new Set([Deno.env.get("STRIPE_PRICE_STARTER_ID") ?? "", ...LEGACY_STARTER_PRICE_IDS].filter(Boolean));
  const { data, error } = await admin.from("stripe_subscriptions")
    .select("price_id,status,current_period_end").eq("user_id", userId)
    .in("status", ["active", "trialing"]);
  if (error) throw error;
  const now = Date.now();
  const live = ((data ?? []) as Array<SubscriptionRow & { price_id: string | null }>)
    .filter((row) => !row.current_period_end || Date.parse(row.current_period_end) > now);
  // Any live non-Starter subscription unlocks the higher cap.
  return live.some((row) => !starterIds.has(row.price_id ?? "")) ? 10 : STARTER_DAILY_AUTO_APPLY_CAP;
}
