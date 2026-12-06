import { afterEach, describe, expect, it, vi } from "vitest";
import { isCronAuthorized } from "./isCronAuthorized";

function req(headers: Record<string, string> = {}, query = "") {
  return new Request(`https://calla.example/api/cron/job${query}`, { headers });
}

describe("isCronAuthorized", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects a request without a key even when CRON_API_KEY is unset", () => {
    vi.stubEnv("CRON_API_KEY", "");
    expect(isCronAuthorized(req())).toBe(false);
  });

  it("rejects 'Bearer undefined' when CRON_SECRET is unset", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(isCronAuthorized(req({ authorization: "Bearer undefined" }), ["secret"])).toBe(false);
    expect(isCronAuthorized(req({ authorization: "Bearer " }), ["secret"])).toBe(false);
  });

  it("accepts the API key from the header or the apiKey query", () => {
    vi.stubEnv("CRON_API_KEY", "k-123");
    expect(isCronAuthorized(req({ authorization: "k-123" }))).toBe(true);
    expect(isCronAuthorized(req({}, "?apiKey=k-123"))).toBe(true);
    expect(isCronAuthorized(req({}, "?apiKey=k-124"))).toBe(false);
  });

  it("accepts the secret only as a bearer header and only when allowed", () => {
    vi.stubEnv("CRON_SECRET", "s-456");
    expect(isCronAuthorized(req({ authorization: "Bearer s-456" }))).toBe(false);
    expect(isCronAuthorized(req({ authorization: "Bearer s-456" }), ["secret"])).toBe(true);
    expect(isCronAuthorized(req({}, "?apiKey=Bearer%20s-456"), ["secret"])).toBe(false);
  });

  it("does not accept the API key on a secret-only route", () => {
    vi.stubEnv("CRON_API_KEY", "k-123");
    vi.stubEnv("CRON_SECRET", "s-456");
    expect(isCronAuthorized(req({ authorization: "k-123" }), ["secret"])).toBe(false);
  });
});
