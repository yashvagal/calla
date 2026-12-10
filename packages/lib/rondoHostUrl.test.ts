import { describe, expect, it } from "vitest";

import { getRondoHostUrl } from "./rondoHostUrl";

describe("getRondoHostUrl", () => {
  it("turns a Rondo guest link into the host link", () => {
    expect(getRondoHostUrl("https://rondo.studiko.app/r/c-zqd3kibzzff3")).toBe(
      "https://rondo.studiko.app/h/c-zqd3kibzzff3"
    );
  });

  it("gives nothing for other meeting links", () => {
    expect(getRondoHostUrl("https://meet.google.com/abc-defg-hij")).toBeNull();
    expect(getRondoHostUrl("https://calla.daily.co/abc123")).toBeNull();
    expect(getRondoHostUrl(undefined)).toBeNull();
  });
});
