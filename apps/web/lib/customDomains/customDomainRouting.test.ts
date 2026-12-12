import { describe, expect, it, vi } from "vitest";
import { cachedResolver, customDomainIconFile, customDomainPath, isFirstPartyHost } from "./customDomainRouting";

describe("isFirstPartyHost", () => {
  it("treats Calla's own and internal hosts as first party", () => {
    for (const host of ["calla.studiko.app", "calla-origin.studiko.app", "web:3000", "localhost:3000", "127.0.0.1", null]) {
      expect(isFirstPartyHost(host)).toBe(true);
    }
  });

  it("treats everything else as a possible custom domain", () => {
    expect(isFirstPartyHost("book.acme.com")).toBe(false);
    expect(isFirstPartyHost("calla.studiko.app.evil.com")).toBe(false);
    expect(isFirstPartyHost("social.studiko.app")).toBe(false);
  });
});

describe("customDomainPath", () => {
  it("maps the root and event slugs onto the owner's booking pages", () => {
    expect(customDomainPath("/", "/yash")).toBe("/yash");
    expect(customDomainPath("/intro", "/yash")).toBe("/yash/intro");
    expect(customDomainPath("/sales", "/team/nightingale")).toBe("/team/nightingale/sales");
  });

  it("leaves shared paths, files and already-prefixed paths alone", () => {
    expect(customDomainPath("/_next/static/chunk.js", "/yash")).toBeNull();
    expect(customDomainPath("/api/trpc/slots", "/yash")).toBeNull();
    expect(customDomainPath("/booking/abc123", "/yash")).toBeNull();
    expect(customDomainPath("/favicon.ico", "/yash")).toBeNull();
    expect(customDomainPath("/yash/intro", "/yash")).toBeNull();
  });
});

describe("customDomainIconFile", () => {
  it("sends fixed-name icon files to the owner's logo and drops Calla's mask shape", () => {
    expect(customDomainIconFile("/favicon.ico")).toEqual({ logoType: "favicon-32" });
    expect(customDomainIconFile("/apple-touch-icon.png")).toEqual({ logoType: "apple-touch-icon" });
    expect(customDomainIconFile("/safari-pinned-tab.svg")).toEqual({ logoType: null });
    expect(customDomainIconFile("/logo.png")).toBeNull();
    expect(customDomainIconFile("/intro")).toBeNull();
    expect(customDomainIconFile("/constructor")).toBeNull();
  });
});

describe("cachedResolver", () => {
  it("looks a host up once while the answer is fresh, ignoring case", async () => {
    const resolve = vi.fn(async (host: string) => (host === "book.acme.com" ? "/yash" : null));
    const cached = cachedResolver(resolve);
    expect(await cached("Book.Acme.com")).toBe("/yash");
    expect(await cached("book.acme.com")).toBe("/yash");
    expect(await cached("nope.acme.com")).toBeNull();
    expect(await cached("nope.acme.com")).toBeNull();
    expect(resolve).toHaveBeenCalledTimes(2);
  });
});
