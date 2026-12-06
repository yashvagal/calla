import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { durationToMs, LocalRatelimit } from "./localRateLimit";

describe("durationToMs", () => {
  it("parses seconds, minutes, hours and days", () => {
    expect(durationToMs("30s")).toBe(30_000);
    expect(durationToMs("10m")).toBe(600_000);
    expect(durationToMs("2h")).toBe(7_200_000);
    expect(durationToMs("30d")).toBe(2_592_000_000);
  });

  it("rejects formats it doesn't know", () => {
    expect(() => durationToMs("1w")).toThrow("Unsupported rate limit duration");
    expect(() => durationToMs("abc")).toThrow();
  });
});

describe("LocalRatelimit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-23T00:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows up to the limit, then blocks until the window resets", async () => {
    const limiter = new LocalRatelimit("core", 2, "60s");
    expect((await limiter.limit("ip-1")).success).toBe(true);
    const second = await limiter.limit("ip-1");
    expect(second.success).toBe(true);
    expect(second.remaining).toBe(0);

    const blocked = await limiter.limit("ip-1");
    expect(blocked.success).toBe(false);
    expect(blocked.reset).toBe(Date.now() + 60_000);

    vi.advanceTimersByTime(60_000);
    expect((await limiter.limit("ip-1")).success).toBe(true);
  });

  it("counts each identifier separately", async () => {
    const limiter = new LocalRatelimit("core", 1, "60s");
    expect((await limiter.limit("a")).success).toBe(true);
    expect((await limiter.limit("b")).success).toBe(true);
    expect((await limiter.limit("a")).success).toBe(false);
  });

  it("honors a per-call limit and cost", async () => {
    const limiter = new LocalRatelimit("core", 10, "60s");
    expect((await limiter.limit("x", { cost: 3, limit: { limit: 5, duration: "60s" } })).success).toBe(true);
    expect((await limiter.limit("x", { cost: 3, limit: { limit: 5, duration: "60s" } })).success).toBe(false);
  });
});
