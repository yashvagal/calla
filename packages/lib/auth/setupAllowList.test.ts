import { describe, expect, it } from "vitest";

import { isAllowedSetupEmail } from "./setupAllowList";

describe("isAllowedSetupEmail", () => {
  it("allows any address when no list is set", () => {
    expect(isAllowedSetupEmail("anyone@example.com", undefined)).toBe(true);
    expect(isAllowedSetupEmail("anyone@example.com", "  ")).toBe(true);
  });

  it("only allows listed addresses, ignoring case and spaces", () => {
    const list = "owner@example.com, Second@Example.com";
    expect(isAllowedSetupEmail("OWNER@example.com", list)).toBe(true);
    expect(isAllowedSetupEmail(" second@example.com ", list)).toBe(true);
    expect(isAllowedSetupEmail("stranger@example.com", list)).toBe(false);
  });
});
