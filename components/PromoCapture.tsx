"use client";
import {useEffect} from "react";

// Campaign links carry the code (getlandeo.com/?promo=LANDEO25). Signup and
// the auth redirect drop the query string, so it is kept here until the
// onboarding's promo step reads it and fills the field. Stripe still checks
// the code (active, plans, first order only) when Landeo Pro is activated.
export const PROMO_STORAGE_KEY = "landeo-promo";

export function readStoredPromo(): string {
  try { return localStorage.getItem(PROMO_STORAGE_KEY) ?? ""; } catch { return ""; }
}

export default function PromoCapture() {
  useEffect(() => {
    const code = (new URLSearchParams(window.location.search).get("promo") ?? "")
      .toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);
    if (!code) return;
    try { localStorage.setItem(PROMO_STORAGE_KEY, code); } catch { /* Storage restrictions: the code can still be typed. */ }
  }, []);
  return null;
}
