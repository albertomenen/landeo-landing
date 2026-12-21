// Landeo moved from the shared "CV builder" Stripe account (branded Haired) to its
// own Getlandeo account. Existing subscriptions cannot be moved between Stripe
// accounts, so they keep billing on the old one until they end. "current" is the
// Getlandeo account (STRIPE_SECRET_KEY); "legacy" is the old one
// (STRIPE_LEGACY_SECRET_KEY), used only for customers and subscriptions that
// still live there. Without the legacy secrets everything behaves as before.
export type StripeAccount = "current" | "legacy";

function secret(name: string) {
  return Deno.env.get(name)?.trim() || "";
}

export function hasLegacyStripeAccount() {
  return Boolean(secret("STRIPE_LEGACY_SECRET_KEY"));
}

export function stripeSecretKey(account: StripeAccount = "current") {
  const name = account === "legacy" ? "STRIPE_LEGACY_SECRET_KEY" : "STRIPE_SECRET_KEY";
  const value = secret(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
}

// Webhook signing secrets to try, current account first.
export function stripeWebhookSecrets(): Array<{ account: StripeAccount; secret: string }> {
  const list: Array<{ account: StripeAccount; secret: string }> = [];
  const current = secret("STRIPE_WEBHOOK_SECRET");
  const legacy = secret("STRIPE_LEGACY_WEBHOOK_SECRET");
  if (current) list.push({ account: "current", secret: current });
  if (legacy) list.push({ account: "legacy", secret: legacy });
  if (!list.length) throw new Error("Falta el secreto STRIPE_WEBHOOK_SECRET");
  return list;
}

async function customerExists(customerId: string, account: StripeAccount) {
  const response = await fetch(
    `https://api.stripe.com/v1/customers/${encodeURIComponent(customerId)}`,
    { headers: { Authorization: `Bearer ${stripeSecretKey(account)}` } },
  );
  const payload = await response.json().catch(() => null) as
    | { deleted?: boolean; error?: { message?: string; code?: string } }
    | null;
  if (response.ok) return !payload?.deleted;
  if (response.status === 404 || payload?.error?.code === "resource_missing") return false;
  throw new Error(payload?.error?.message || `Stripe respondió ${response.status}`);
}

// Which account a stored customer id belongs to, or null when neither has it
// (or it was deleted). Customer ids are unique per account, so at most one matches.
export async function stripeAccountForCustomer(customerId: string): Promise<StripeAccount | null> {
  if (await customerExists(customerId, "current")) return "current";
  if (hasLegacyStripeAccount() && await customerExists(customerId, "legacy")) return "legacy";
  return null;
}
