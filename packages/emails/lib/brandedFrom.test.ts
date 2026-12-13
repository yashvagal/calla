import { describe, expect, it } from "vitest";
import { brandedFrom } from "./brandedFrom";

const brand = {
  name: "Nightingale",
  hostname: "book.nightingalesolution.com",
  bookerUrl: "https://book.nightingalesolution.com",
  logoUrl: null,
  color: "#2a1f5b",
  fromAddress: "calendar@nightingalesolution.com",
};

describe("brandedFrom", () => {
  it("leaves the sender alone without a brand", () => {
    expect(brandedFrom("Calla <calla@studiko.app>", null, ["Calla"])).toBe("Calla <calla@studiko.app>");
  });

  it("swaps Calla's name and address for the brand's", () => {
    expect(brandedFrom("Calla <calla@studiko.app>", brand, ["Calla"])).toBe(
      "Nightingale <calendar@nightingalesolution.com>"
    );
  });

  it("keeps a person's name and only changes the address", () => {
    expect(brandedFrom("Yash Vagal <calla@studiko.app>", brand, ["Calla"])).toBe(
      "Yash Vagal <calendar@nightingalesolution.com>"
    );
  });

  it("keeps Calla's address until the brand's domain can send", () => {
    expect(brandedFrom("Calla <calla@studiko.app>", { ...brand, fromAddress: null }, ["Calla"])).toBe(
      "Nightingale <calla@studiko.app>"
    );
  });
});
