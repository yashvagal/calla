import { describe, expect, it } from "vitest";
import { appKeysSchema } from "./zod";

const keys = {
  client_id: "ca_test",
  public_key: "pk_live_test",
  webhook_secret: "whsec_test",
};

describe("Stripe app keys", () => {
  it("accepts a standard or a limited-permission secret key", () => {
    expect(appKeysSchema.safeParse({ ...keys, client_secret: "sk_live_x" }).success).toBe(true);
    expect(appKeysSchema.safeParse({ ...keys, client_secret: "rk_live_x" }).success).toBe(true);
  });

  it("refuses a publishable key in the secret field", () => {
    expect(appKeysSchema.safeParse({ ...keys, client_secret: "pk_live_x" }).success).toBe(false);
  });
});
