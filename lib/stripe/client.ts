import Stripe from "stripe";
import { getEnv } from "@/lib/env";

/** Pinned for the whole app; bump deliberately. */
const API_VERSION = "2026-06-24.dahlia";

let _client: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(getEnv().STRIPE_SECRET_KEY);
}

export function stripeMode(): "test" | "live" | "unconfigured" {
  const key = getEnv().STRIPE_SECRET_KEY;
  if (!key) return "unconfigured";
  // rk_test_… / sk_test_… → test; rk_live_… / sk_live_… → live.
  return key.includes("_test_") ? "test" : "live";
}

/** Lazy singleton, mirroring lib/email/client.ts. Throws if unconfigured. */
export function getStripe(): Stripe {
  const key = getEnv().STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY is not set");
  }
  if (!_client) {
    // Only the disposable Playwright server uses this literal placeholder.
    // Never forward a Stripe credential or accept a configurable hostname.
    const local = key === "sqft-local-fixture" && !getEnv().VERCEL_ENV;
    _client = new Stripe(key, {
      ...(local && {
        host: "127.0.0.1",
        protocol: "http" as const,
        port: Number(process.env.E2E_STRIPE_PORT),
      }),
      // biome-ignore lint/suspicious/noExplicitAny: Stripe SDK types don't include all supported versions
      apiVersion: API_VERSION as any,
    });
  }
  return _client;
}
