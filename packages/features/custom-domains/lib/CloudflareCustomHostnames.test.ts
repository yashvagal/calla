import { describe, expect, it, vi } from "vitest";
import { CloudflareCustomHostnames } from "./CloudflareCustomHostnames";

function reply(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
}

describe("CloudflareCustomHostnames", () => {
  it("creates a DV hostname validated over HTTP and reads back its state", async () => {
    const fetchImpl = reply(200, {
      success: true,
      result: { id: "cf_1", hostname: "book.acme.com", status: "pending", ssl: { status: "pending_validation", validation_errors: [{ message: "CNAME missing" }] } },
    });
    const state = await new CloudflareCustomHostnames("tok", "zone1", fetchImpl).create("book.acme.com");
    expect(state).toEqual({ id: "cf_1", hostname: "book.acme.com", status: "pending", sslStatus: "pending_validation", errors: ["CNAME missing"] });
    const [url, init] = (fetchImpl as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0];
    expect(url).toBe("https://api.cloudflare.com/client/v4/zones/zone1/custom_hostnames");
    expect(JSON.parse(init.body as string)).toMatchObject({ hostname: "book.acme.com", ssl: { method: "http", type: "dv" } });
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("surfaces Cloudflare's reason when it refuses a hostname", async () => {
    const client = new CloudflareCustomHostnames("tok", "zone1", reply(400, { success: false, errors: [{ message: "quota exceeded" }] }));
    await expect(client.create("book.acme.com")).rejects.toThrow(/quota exceeded/);
  });

  it("treats a missing hostname as gone, for both lookup and removal", async () => {
    const client = new CloudflareCustomHostnames("tok", "zone1", reply(404, { success: false }));
    expect(await client.get("cf_1")).toBeNull();
    await expect(client.remove("cf_1")).resolves.toBeUndefined();
  });
});
