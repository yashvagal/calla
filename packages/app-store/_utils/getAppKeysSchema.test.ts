import { describe, expect, it } from "vitest";
import { appKeysSchemas } from "../apps.keys-schemas.generated";
import { getAppKeysSchema } from "./getAppKeysSchema";

describe("getAppKeysSchema", () => {
  it("finds Stripe's key schema by its directory name", () => {
    expect(getAppKeysSchema("stripepayment")).toBe(appKeysSchemas.stripe);
  });

  it("looks up other apps by directory name as before", () => {
    expect(getAppKeysSchema("paypal")).toBe(appKeysSchemas.paypal);
  });

  it("returns nothing for an app without keys", () => {
    expect(getAppKeysSchema("no-such-app")).toBeUndefined();
  });
});
