import { describe, expect, it } from "vitest";
import { CONNECT_TTL_MS, ConnectRequestStore } from "./ConnectRequestStore";

describe("ConnectRequestStore", () => {
  it("hands the key out once after the code is approved", () => {
    const store = new ConnectRequestStore(() => 1000);
    const started = store.start();
    if (!started) throw new Error("start failed");
    expect(started.code).toMatch(/^[A-Z2-9]{8}$/);
    expect(store.poll(started.pollToken)).toEqual({ status: "pending" });
    expect(store.approve(started.code.toLowerCase(), "cal_key", "Yash")).toBe(true);
    expect(store.poll(started.pollToken)).toEqual({
      status: "approved",
      apiKey: "cal_key",
      userLabel: "Yash",
    });
    expect(store.poll(started.pollToken)).toEqual({ status: "expired" });
  });

  it("accepts codes typed with spaces or dashes", () => {
    const store = new ConnectRequestStore(() => 0);
    const started = store.start();
    if (!started) throw new Error("start failed");
    const typed = `${started.code.slice(0, 4)}-${started.code.slice(4)} `;
    expect(store.isWaiting(typed)).toBe(true);
  });

  it("refuses a second approval and an unknown code", () => {
    const store = new ConnectRequestStore(() => 0);
    const started = store.start();
    if (!started) throw new Error("start failed");
    expect(store.approve(started.code, "a", "x")).toBe(true);
    expect(store.approve(started.code, "b", "y")).toBe(false);
    expect(store.approve("ZZZZZZZZ", "c", "z")).toBe(false);
  });

  it("expires codes after ten minutes", () => {
    let now = 0;
    const store = new ConnectRequestStore(() => now);
    const started = store.start();
    if (!started) throw new Error("start failed");
    now = CONNECT_TTL_MS + 1;
    expect(store.isWaiting(started.code)).toBe(false);
    expect(store.approve(started.code, "k", "u")).toBe(false);
    expect(store.poll(started.pollToken)).toEqual({ status: "expired" });
  });

  it("stops handing out codes when too many are waiting", () => {
    const store = new ConnectRequestStore(() => 0);
    for (let i = 0; i < 500; i++) expect(store.start()).not.toBeNull();
    expect(store.start()).toBeNull();
  });
});
