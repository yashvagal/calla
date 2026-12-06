import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// `yarn start` runs next-server through turbo, which hands the server only the env vars turbo.json names.
// These are read at request time so one image can run the Scheduler and Calla; unlisted, they silently vanish.
const RUNTIME_SWITCHES = [
  "SIGNUP_DISABLED",
  "SIGNUP_DISABLED_REDIRECT",
  "SETUP_ADMIN_EMAILS",
  "BILLING_ENABLED",
  "BILLING_COMP_EMAILS",
  "BILLING_STRIPE_SECRET_KEY",
  "BILLING_STRIPE_WEBHOOK_SECRET",
  "BILLING_PRICE_PERSONAL_MONTH",
  "BILLING_PRICE_PERSONAL_YEAR",
  "BILLING_PRICE_TEAM_MONTH",
  "BILLING_PRICE_TEAM_YEAR",
];

describe("turbo.json globalEnv", () => {
  it("passes every per-deployment switch through to the web server", () => {
    const turbo = JSON.parse(readFileSync(join(__dirname, "../../turbo.json"), "utf8")) as { globalEnv: string[] };
    const missing = RUNTIME_SWITCHES.filter((name) => !turbo.globalEnv.includes(name));
    expect(missing).toEqual([]);
  });
});
