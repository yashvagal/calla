import { describe, expect, it } from "vitest";
import { alwaysInviteEmails, parseAlwaysInvite } from "./alwaysInvite";

const raw = "nightingale=Copy@Example.com+second@example.com; studiko=ops@example.org ;broken=not-an-email;=x@y.com";

describe("parseAlwaysInvite", () => {
  it("reads team slugs and their guests, skipping bad entries", () => {
    const parsed = parseAlwaysInvite(raw);
    expect(parsed.get("nightingale")).toEqual(["copy@example.com", "second@example.com"]);
    expect(parsed.get("studiko")).toEqual(["ops@example.org"]);
    expect(parsed.has("broken")).toBe(false);
    expect(parseAlwaysInvite(undefined).size).toBe(0);
  });
});

describe("alwaysInviteEmails", () => {
  it("adds the team's guests that aren't on the booking yet", () => {
    expect(alwaysInviteEmails("Nightingale", ["booker@example.net", "SECOND@example.com"], raw)).toEqual([
      "copy@example.com",
    ]);
  });

  it("adds nobody for personal events or teams without a list", () => {
    expect(alwaysInviteEmails(null, [], raw)).toEqual([]);
    expect(alwaysInviteEmails("acme", [], raw)).toEqual([]);
  });
});
