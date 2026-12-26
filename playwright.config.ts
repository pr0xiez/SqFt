import { defineConfig, devices } from "@playwright/test";

// When BASE_URL is set, point tests at that deployment and skip the local
// dev server. Otherwise default to http://localhost:3000 with a local server.
const localPort = process.env.E2E_LOCAL_PORT;
const baseURL = process.env.BASE_URL ?? `http://localhost:${localPort ?? 3000}`;
const useExternalServer = !!process.env.BASE_URL;

export default defineConfig({
  testDir: "./tests/e2e",
  // The deposit spec owns a loopback Stripe server. CI runs it in the
  // disposable app even when the other specs run against a Vercel preview.
  testIgnore:
    localPort && !useExternalServer ? [] : ["**/invoice-deposit.spec.ts"],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    baseURL,
    trace: "on-first-retry",
    launchOptions: { args: ["--mute-audio"] },
    actionTimeout: 10_000,
    extraHTTPHeaders:
      useExternalServer && process.env.VERCEL_AUTOMATION_BYPASS_SECRET
        ? {
            "x-vercel-protection-bypass":
              process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
            "x-vercel-set-bypass-cookie": "samesitenone",
          }
        : undefined,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: useExternalServer
    ? undefined
    : {
        command: localPort
          ? "npm run start -- --hostname 127.0.0.1"
          : "npm run dev",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // Pass the resolved env to the spawned dev server process so
        // AUTH_SECRET and DATABASE_URL are available even without a local .env.
        // RESEND_API_KEY is force-cleared so lib/email/client.ts takes the
        // in-memory recordEmail path — out-of-process Playwright can't read
        // that buffer, but tests assert on sentAt / status, not email body.
        env: {
          ...(process.env as Record<string, string>),
          ...(localPort
            ? {
                PORT: localPort,
                STRIPE_SECRET_KEY: "sqft-local-fixture",
                STRIPE_WEBHOOK_SECRET: process.env.E2E_SIGNING_FIXTURE ?? "",
              }
            : {}),
          RESEND_API_KEY: "",
        },
      },
});
