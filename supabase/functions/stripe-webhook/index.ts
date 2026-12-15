import { createClient } from "npm:@supabase/supabase-js@2";
import { paywallVariant } from "../_shared/paywall-experiment.ts";
import { json } from "../_shared/http.ts";
import {sendBillingConfirmation} from "../_shared/billing-confirmation.ts";

const required = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secreto ${name}`);
  return value;
};

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function safeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let result = 0;
  for (let index = 0; index < left.length; index += 1) {
    result |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return result === 0;
}

async function verifyStripeSignature(payload: string, header: string) {
  const fields = header.split(",").map((part) => part.trim().split("="));
  const timestamp = fields.find(([key]) => key === "t")?.[1];
  const signatures = fields.filter(([key]) => key === "v1").map(([, value]) =>
    value
  );
  if (
    !timestamp || !signatures.length ||
    Math.abs(Date.now() / 1000 - Number(timestamp)) > 300
  ) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(required("STRIPE_WEBHOOK_SECRET")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = hex(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${timestamp}.${payload}`),
    ),
  );
  return signatures.some((signature) => safeEqual(signature, digest));
}

async function retrieveSubscription(subscriptionId: string) {
  const response = await fetch(
    `https://api.stripe.com/v1/subscriptions/${
      encodeURIComponent(subscriptionId)
    }`,
    {
      headers: { Authorization: `Bearer ${required("STRIPE_SECRET_KEY")}` },
    },
  );
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(
      payload.error?.message || `Stripe respondió ${response.status}`,
    );
  }
  return payload;
}

function id(value: unknown) {
  return typeof value === "string"
    ? value
    : value && typeof value === "object" && "id" in value
    ? String((value as { id: unknown }).id)
    : null;
}

async function syncSubscription(
  admin: any,
  subscription: any,
  fallbackUserId?: string | null,
) {
  const customerId = id(subscription.customer);
  const subscriptionId = id(subscription);
  if (!customerId || !subscriptionId) {
    throw new Error("Suscripción de Stripe incompleta.");
  }
  const { data: customer } = await admin.from("stripe_customers").select(
    "user_id",
  ).eq("stripe_customer_id", customerId).maybeSingle();
  const userId = subscription.metadata?.supabase_user_id || fallbackUserId ||
    customer?.user_id;
  if (!userId) {
    throw new Error("No se pudo asociar la suscripción con un usuario.");
  }
  const item = subscription.items?.data?.[0];
  const periodEnd = subscription.current_period_end ?? item?.current_period_end;
  const { error } = await admin.from("stripe_subscriptions").upsert({
    user_id: userId,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscriptionId,
    price_id: id(item?.price),
    status: subscription.status,
    current_period_end: periodEnd
      ? new Date(periodEnd * 1000).toISOString()
      : null,
    cancel_at_period_end: Boolean(subscription.cancel_at_period_end),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw error;
}

const LANDEO_PLANS: Record<string, string> = {
  starter: "Landeo Starter",
  pro: "Landeo Pro",
  sprint: "Landeo Sprint",
};

/**
 * Sends the purchase to GA4 through the Measurement Protocol. Only Landeo
 * sessions started with analytics consent carry metadata.ga_client_id, so
 * sessions from other products on this Stripe account are ignored. Never
 * throws: analytics must not make Stripe retry the webhook.
 */
async function sendGaPurchase(session: any, admin: any, userId?: string | null) {
  try {
    const measurementId = Deno.env.get("GA_MEASUREMENT_ID");
    const apiSecret = Deno.env.get("GA_API_SECRET");
    const clientId = session.metadata?.ga_client_id;
    const plan = session.metadata?.plan;
    if (!measurementId || !apiSecret || !clientId || !LANDEO_PLANS[plan]) return;
    if (Deno.env.get("STRIPE_SECRET_KEY")?.startsWith("sk_test_")) return;
    const value = Number(session.amount_total ?? 0) / 100;
    const currency = String(session.currency ?? "eur").toUpperCase();
    const sessionId = Number(session.metadata?.ga_session_id);
    // Paywall A/B test arm (free5 / free0 / legacy), so GA can compare purchases.
    let variant = "unknown";
    if (userId) {
      const { data } = await admin.auth.admin.getUserById(userId);
      if (data?.user) variant = paywallVariant(data.user.id, data.user.created_at);
    }
    const response = await fetch(
      `https://www.google-analytics.com/mp/collect?measurement_id=${encodeURIComponent(measurementId)}&api_secret=${encodeURIComponent(apiSecret)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_id: clientId,
          non_personalized_ads: true,
          events: [{
            name: "purchase",
            params: {
              transaction_id: session.id,
              value,
              currency,
              plan,
              paywall_variant: variant,
              ...(Number.isFinite(sessionId) && sessionId > 0 ? { session_id: sessionId } : {}),
              engagement_time_msec: 1,
              items: [{ item_id: plan, item_name: LANDEO_PLANS[plan], price: value, quantity: 1 }],
            },
          }],
        }),
      },
    );
    if (!response.ok) console.error("ga purchase failed", response.status);
  } catch (error) {
    console.error("ga purchase failed", error);
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return json({ message: "Método no permitido." }, 405);
  }
  try {
    const payload = await request.text();
    const signature = request.headers.get("Stripe-Signature") || "";
    if (!await verifyStripeSignature(payload, signature)) {
      return json({ message: "Firma no válida." }, 400);
    }
    const event = JSON.parse(payload) as {
      id: string;
      type: string;
      data: { object: any };
    };
    const admin = createClient(
      required("SUPABASE_URL"),
      required("SUPABASE_SERVICE_ROLE_KEY"),
    );
    const { data: duplicate } = await admin.from("stripe_webhook_events")
      .select("event_id").eq("event_id", event.id).maybeSingle();
    if (duplicate) return json({ received: true, duplicate: true });

    const object = event.data.object;
    if (["checkout.session.completed","checkout.session.async_payment_succeeded"].includes(event.type)) {
      const userId = object.client_reference_id ||
        object.metadata?.supabase_user_id;
      const customerId = id(object.customer);
      // Local testing with sk_test_ keys must not overwrite the user's live customer mapping.
      if (userId && customerId && !required("STRIPE_SECRET_KEY").startsWith("sk_test_")) {
        await admin.from("stripe_customers").upsert({
          user_id: userId,
          stripe_customer_id: customerId,
          updated_at: new Date().toISOString(),
        });
      }
      const subscriptionId = id(object.subscription);
      if (subscriptionId) {
        const subscription=await retrieveSubscription(subscriptionId);
        await syncSubscription(
          admin,
          subscription,
          userId,
        );
        await sendBillingConfirmation(admin,object,subscription);
      }
      // checkout.session.completed can arrive unpaid for delayed methods; those send it on async_payment_succeeded.
      if (object.payment_status === "paid" || event.type === "checkout.session.async_payment_succeeded") {
        await sendGaPurchase(object, admin, userId);
      }
    } else if (
      [
        "customer.subscription.created",
        "customer.subscription.updated",
        "customer.subscription.deleted",
        "customer.subscription.paused",
        "customer.subscription.resumed",
      ].includes(event.type)
    ) {
      await syncSubscription(admin, object);
    } else if (
      ["invoice.paid", "invoice.payment_failed"].includes(event.type)
    ) {
      const subscriptionId = id(object.subscription);
      if (subscriptionId) {
        await syncSubscription(
          admin,
          await retrieveSubscription(subscriptionId),
        );
      }
    }

    const { error } = await admin.from("stripe_webhook_events").insert({
      event_id: event.id,
      event_type: event.type,
    });
    if (error && error.code !== "23505") throw error;
    return json({ received: true });
  } catch (error) {
    // Without this the 500 leaves no trace in the Edge Function logs.
    console.error("stripe-webhook failed", error);
    return json({
      message: error instanceof Error
        ? error.message
        : "No se pudo procesar el webhook.",
    }, 500);
  }
});
