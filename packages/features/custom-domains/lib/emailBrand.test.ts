import { describe, expect, it, vi } from "vitest";
import type { CustomDomainBrandingDto } from "../repositories/CustomDomainRepository";
import {
  buildEmailBrand,
  FALLBACK_BRAND_COLOR,
  getEmailBrandForEvent,
  readableBrandColor,
  senderDomainFor,
} from "./emailBrand";

const nightingale: CustomDomainBrandingDto = {
  hostname: "book.nightingalesolution.com",
  name: "Nightingale",
  logoUrl: "data:image/png;base64,AAAA",
  brandColor: null,
};

function deps(branding: CustomDomainBrandingDto | null, paid = true, logoColor: string | null = "#2a1f5b") {
  return {
    repository: { findActiveBranding: vi.fn(async () => branding) },
    hasPaidPlan: vi.fn(async () => paid),
    senderDomains: ["nightingalesolution.com", "studiko.app"],
    readLogoColor: vi.fn(async () => logoColor),
  };
}

describe("senderDomainFor", () => {
  it("finds the listed domain a booking host belongs to", () => {
    expect(senderDomainFor("book.nightingalesolution.com", ["studiko.app", "nightingalesolution.com"])).toBe(
      "nightingalesolution.com"
    );
    expect(senderDomainFor("book.acme.com", ["studiko.app", ""])).toBeNull();
    expect(senderDomainFor("book.notstudiko.app", ["studiko.app"])).toBeNull();
  });
});

describe("readableBrandColor", () => {
  it("keeps colors that read on white and replaces pale or invalid ones", () => {
    expect(readableBrandColor("#2A1F5B")).toBe("#2a1f5b");
    expect(readableBrandColor("#f5f5f5")).toBe(FALLBACK_BRAND_COLOR);
    expect(readableBrandColor("red")).toBe(FALLBACK_BRAND_COLOR);
    expect(readableBrandColor(null)).toBe(FALLBACK_BRAND_COLOR);
  });
});

describe("buildEmailBrand", () => {
  it("brands a paid team's emails from its custom domain, logo color and sending domain", async () => {
    const brand = await buildEmailBrand({ teamId: 3 }, deps(nightingale));
    expect(brand).toEqual({
      name: "Nightingale",
      hostname: "book.nightingalesolution.com",
      bookerUrl: "https://book.nightingalesolution.com",
      logoUrl: "https://book.nightingalesolution.com/api/logo?type=apple-touch-icon",
      color: "#2a1f5b",
      fromAddress: "calendar@nightingalesolution.com",
    });
  });

  it("prefers a brand color the owner chose over the logo's", async () => {
    const d = deps({ ...nightingale, brandColor: "#0055aa" });
    expect((await buildEmailBrand({ teamId: 3 }, d))?.color).toBe("#0055aa");
    expect(d.readLogoColor).not.toHaveBeenCalled();
  });

  it("keeps Calla's address for a domain that can't send yet", async () => {
    const brand = await buildEmailBrand({ userId: 7 }, deps({ ...nightingale, hostname: "book.acme.com" }));
    expect(brand?.fromAddress).toBeNull();
    expect(brand?.bookerUrl).toBe("https://book.acme.com");
  });

  it("gives no branding without a paid plan or an active domain", async () => {
    expect(await buildEmailBrand({ teamId: 3 }, deps(nightingale, false))).toBeNull();
    expect(await buildEmailBrand({ teamId: 3 }, deps(null))).toBeNull();
  });

  it("skips a logo Calla must not fetch and falls back to a readable color", async () => {
    const d = deps({ ...nightingale, logoUrl: "http://10.0.0.5/logo.png" }, true, "#ffffff");
    const brand = await buildEmailBrand({ teamId: 3 }, d);
    expect(brand?.logoUrl).toBeNull();
    expect(brand?.color).toBe(FALLBACK_BRAND_COLOR);
    expect(d.readLogoColor).not.toHaveBeenCalled();
  });
});

describe("getEmailBrandForEvent", () => {
  it("finds a team event's branding from its event type when the event carries no team", async () => {
    const repository = {
      findEventTypeTeamId: vi.fn(async () => 42),
      findActiveBranding: vi.fn(async () => null),
    };
    await getEmailBrandForEvent({ organizer: { id: 7 }, eventTypeId: 5 }, repository);
    expect(repository.findEventTypeTeamId).toHaveBeenCalledWith(5);
    expect(repository.findActiveBranding).toHaveBeenCalledWith({ teamId: 42 });
  });

  it("uses the organizer for a personal event and never throws", async () => {
    const repository = {
      findEventTypeTeamId: vi.fn(async () => null),
      findActiveBranding: vi.fn(async () => {
        throw new Error("db down");
      }),
    };
    expect(await getEmailBrandForEvent({ organizer: { id: 8 }, eventTypeId: 6 }, repository)).toBeNull();
    expect(repository.findActiveBranding).toHaveBeenCalledWith({ userId: 8 });
  });
});
