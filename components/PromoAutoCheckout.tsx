"use client";
import {useEffect, useRef} from "react";
import {currentUser, hasWebPro, startStripe} from "../lib/landeo";
import {PROMO_STORAGE_KEY} from "./PromoCapture";

// Campaign links straight to Stripe: /pricing?promo=LANDEO25&checkout=starter.
// Checkout needs a Landeo account (the subscription belongs to a user), so a
// signed-in visitor goes straight to Stripe with the code applied, and anyone
// else goes to signup with that plan; the code stays stored (PromoCapture) and
// fills the onboarding's promo step on the way to the plans.
export default function PromoAutoCheckout() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    const params = new URLSearchParams(window.location.search);
    const plan = params.get("checkout");
    if (plan !== "starter" && plan !== "pro" && plan !== "sprint") return;
    started.current = true;
    const promo = (params.get("promo") ?? "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);
    try {
      if (promo) localStorage.setItem(PROMO_STORAGE_KEY, promo);
      localStorage.setItem("landeo-selected-plan", plan);
    } catch { /* Storage restrictions: the code can still be typed. */ }
    (async () => {
      const user = await currentUser();
      if (!user) { window.location.assign(`/signup?plan=${plan}`); return; }
      if (await hasWebPro(user)) return; // Already subscribed: just show the pricing.
      await startStripe("checkout", plan);
    })().catch(() => { /* The pricing page stays usable; its buttons start checkout again. */ });
  }, []);
  return null;
}
