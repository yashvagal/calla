import { beforeEach, describe, expect, it, vi } from "vitest";

const { renderOgImage } = vi.hoisted(() => ({
  renderOgImage: vi.fn(async (req: { url: string }) => new Response(`rendered ${req.url}`)),
}));

vi.mock("next/server", () => {
  class NextRequest {
    url: string;
    nextUrl: URL;
    headers: Headers;
    constructor(input: string | URL, init?: { headers?: HeadersInit }) {
      this.url = String(input);
      this.nextUrl = new URL(String(input));
      this.headers = new Headers(init?.headers);
    }
  }
  return { NextRequest };
});
vi.mock("../../image/route", () => ({ GET: renderOgImage }));

import { NextRequest } from "next/server";

import { GET } from "../route";

const call = (query: string) => GET(new NextRequest(`https://calla.studiko.app/api/social/og/i${query}`));

describe("/api/social/og/i", () => {
  beforeEach(() => {
    renderOgImage.mockClear();
  });

  it("renders the encoded og image path", async () => {
    const path = "/api/social/og/image?type=generic&title=Hi&description=There";
    const res = await call(`?url=${encodeURIComponent(path)}`);
    expect(res.status).toBe(200);
    expect(renderOgImage).toHaveBeenCalledTimes(1);
    expect(await res.text()).toBe(`rendered https://calla.studiko.app${path}`);
  });

  it("refuses a missing url", async () => {
    const res = await call("");
    expect(res.status).toBe(400);
    expect(renderOgImage).not.toHaveBeenCalled();
  });

  it("refuses anything but the og image route", async () => {
    for (const bad of [
      "https://evil.example/x.png",
      "//evil.example/api/social/og/image?x=1",
      "/api/auth/session",
    ]) {
      const res = await call(`?url=${encodeURIComponent(bad)}`);
      expect(res.status).toBe(400);
    }
    expect(renderOgImage).not.toHaveBeenCalled();
  });
});
