import { describe, expect, it, vi } from "vitest";
import type { CustomHostnameClient, CustomHostnameState } from "../lib/CloudflareCustomHostnames";
import type {
  CustomDomainDto,
  CustomDomainOwner,
  CustomDomainRepository,
  CustomDomainTargetDto,
} from "../repositories/CustomDomainRepository";
import { CustomDomainService, normalizeHostname, statusFromCloudflare } from "./CustomDomainService";

type Row = CustomDomainDto & { owner: CustomDomainOwner; target?: CustomDomainTargetDto; createdAt?: Date };

function sameOwner(a: CustomDomainOwner, b: CustomDomainOwner) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function fakeRepo(rows: Row[] = []) {
  let nextId = rows.length + 1;
  const repo = {
    rows,
    async findByOwner(owner: CustomDomainOwner) {
      return rows.find((row) => sameOwner(row.owner, owner)) ?? null;
    },
    async findByHostname(hostname: string) {
      return rows.find((row) => row.hostname === hostname) ?? null;
    },
    async findActiveTarget(hostname: string) {
      const row = rows.find((r) => r.hostname === hostname && r.status === "ACTIVE");
      return row?.target ?? null;
    },
    async findPendingOwners(limit: number) {
      return rows.filter((row) => row.status === "PENDING").slice(0, limit).map((row) => row.owner);
    },
    async findPendingOwnersCreatedBefore(before: Date, limit: number) {
      return rows
        .filter((row) => row.status !== "ACTIVE" && (row.createdAt ?? new Date()) < before)
        .slice(0, limit)
        .map((row) => row.owner);
    },
    async countCloudflare() {
      return rows.filter((row) => row.cloudflareId).length;
    },
    createOwnHost: vi.fn(async (owner: CustomDomainOwner, hostname: string) => {
      const row: Row = { id: nextId++, owner, hostname, cloudflareId: null, status: "ACTIVE", verifiedAt: new Date() };
      rows.push(row);
      return row;
    }),
    create: vi.fn(async (owner: CustomDomainOwner, data: { hostname: string; cloudflareId: string }) => {
      const row: Row = { id: nextId++, owner, hostname: data.hostname, cloudflareId: data.cloudflareId, status: "PENDING", verifiedAt: null };
      rows.push(row);
      return row;
    }),
    async updateStatus(id: number, status: Row["status"], verifiedAt: Date | null) {
      const row = rows.find((r) => r.id === id)!;
      row.status = status;
      row.verifiedAt = verifiedAt;
      return row;
    },
    async delete(id: number) {
      rows.splice(rows.findIndex((r) => r.id === id), 1);
    },
  };
  return repo;
}

function fakeCloudflare(state: Partial<CustomHostnameState> = {}) {
  return {
    create: vi.fn(async (hostname: string) => ({ id: "cf_1", hostname, status: "pending", sslStatus: "pending_validation", errors: [], ...state })),
    get: vi.fn(async (id: string) => ({ id, hostname: "book.acme.com", status: "pending", sslStatus: "pending_validation", errors: [], ...state })),
    remove: vi.fn(async () => undefined),
  } satisfies CustomHostnameClient;
}

const config = { cnameTarget: "domains.studiko.app", maxDomains: 100, reservedSuffixes: ["studiko.app"] };
const me = { userId: 7 };

function service(repo = fakeRepo(), cf: CustomHostnameClient | null = fakeCloudflare(), cfg = config) {
  return new CustomDomainService(repo as unknown as CustomDomainRepository, cf, cfg);
}

describe("normalizeHostname", () => {
  it("accepts subdomains typed with a scheme, path, port or capitals", () => {
    expect(normalizeHostname(" HTTPS://Book.Acme.com/intro?x=1 ")).toBe("book.acme.com");
    expect(normalizeHostname("book.acme.co.uk.")).toBe("book.acme.co.uk");
    expect(normalizeHostname("book.acme.com:443")).toBe("book.acme.com");
  });

  it("rejects bare domains, IPs and malformed labels", () => {
    expect(normalizeHostname("acme.com")).toBeNull();
    expect(normalizeHostname("10.0.0.1")).toBeNull();
    expect(normalizeHostname("-bad.acme.com")).toBeNull();
    expect(normalizeHostname("bo ok.acme.com")).toBeNull();
    expect(normalizeHostname("")).toBeNull();
  });
});

describe("statusFromCloudflare", () => {
  it("is active only when both the hostname and its certificate are active", () => {
    const base = { id: "x", hostname: "h", errors: [] };
    expect(statusFromCloudflare({ ...base, status: "active", sslStatus: "active" })).toBe("ACTIVE");
    expect(statusFromCloudflare({ ...base, status: "active", sslStatus: "pending_validation" })).toBe("PENDING");
    expect(statusFromCloudflare({ ...base, status: "blocked", sslStatus: null })).toBe("FAILED");
  });
});

describe("CustomDomainService", () => {
  it("creates the Cloudflare hostname and stores it as pending", async () => {
    const repo = fakeRepo();
    const cf = fakeCloudflare();
    const view = await service(repo, cf).add(me, "Book.Acme.com");
    expect(cf.create).toHaveBeenCalledWith("book.acme.com");
    expect(view).toMatchObject({ hostname: "book.acme.com", status: "PENDING", cloudflareId: "cf_1", cnameTarget: "domains.studiko.app" });
  });

  it("refuses new domains at the cap without calling Cloudflare", async () => {
    const repo = fakeRepo([{ id: 1, owner: { userId: 1 }, hostname: "a.b.com", status: "ACTIVE", cloudflareId: "c", verifiedAt: null }]);
    const cf = fakeCloudflare();
    await expect(service(repo, cf, { ...config, maxDomains: 1 }).add(me, "book.acme.com")).rejects.toThrow(/full/);
    expect(cf.create).not.toHaveBeenCalled();
  });

  it("refuses our own domains, taken hostnames and a second domain", async () => {
    const repo = fakeRepo([{ id: 1, owner: { userId: 1 }, hostname: "book.taken.com", status: "ACTIVE", cloudflareId: "c", verifiedAt: null }]);
    const svc = service(repo);
    await expect(svc.add(me, "calla.studiko.app")).rejects.toThrow(/can't be used/);
    await expect(svc.add(me, "book.taken.com")).rejects.toThrow(/already connected/);
    await expect(svc.add({ userId: 1 }, "other.acme.com")).rejects.toThrow(/Remove your current domain/);
  });

  it("removes the Cloudflare hostname again when saving fails", async () => {
    const repo = fakeRepo();
    repo.create.mockRejectedValueOnce(new Error("db down"));
    const cf = fakeCloudflare();
    await expect(service(repo, cf).add(me, "book.acme.com")).rejects.toThrow("db down");
    expect(cf.remove).toHaveBeenCalledWith("cf_1");
  });

  it("marks the domain active once Cloudflare issues the certificate", async () => {
    const repo = fakeRepo([{ id: 1, owner: me, hostname: "book.acme.com", status: "PENDING", cloudflareId: "cf_1", verifiedAt: null }]);
    const view = await service(repo, fakeCloudflare({ status: "active", sslStatus: "active" })).refresh(me);
    expect(view?.status).toBe("ACTIVE");
    expect(view?.verifiedAt).toBeInstanceOf(Date);
  });

  it("deletes from Cloudflare and the database on remove", async () => {
    const repo = fakeRepo([{ id: 1, owner: me, hostname: "book.acme.com", status: "ACTIVE", cloudflareId: "cf_1", verifiedAt: null }]);
    const cf = fakeCloudflare();
    await service(repo, cf).remove(me);
    expect(cf.remove).toHaveBeenCalledWith("cf_1");
    expect(repo.rows).toHaveLength(0);
  });

  it("maps a verified host to the owner's booking path, and nothing else", async () => {
    const repo = fakeRepo([
      { id: 1, owner: me, hostname: "book.acme.com", status: "ACTIVE", cloudflareId: "a", verifiedAt: null, target: { hostname: "book.acme.com", username: "yash", teamSlug: null, logoUrl: null } },
      { id: 2, owner: { teamId: 3 }, hostname: "team.acme.com", status: "ACTIVE", cloudflareId: "b", verifiedAt: null, target: { hostname: "team.acme.com", username: null, teamSlug: "nightingale", logoUrl: "https://example.com/mark.png" } },
      { id: 3, owner: { userId: 9 }, hostname: "wait.acme.com", status: "PENDING", cloudflareId: "c", verifiedAt: null },
    ]);
    const svc = service(repo);
    expect(await svc.resolvePathPrefix("Book.Acme.com")).toBe("/yash");
    expect(await svc.resolvePathPrefix("team.acme.com")).toBe("/team/nightingale");
    expect(await svc.resolvePathPrefix("wait.acme.com")).toBeNull();
    expect(await svc.resolvePathPrefix("calla.studiko.app")).toBeNull();
  });

  it("gives a verified host its owner's logo for the favicon, and nothing for others", async () => {
    const repo = fakeRepo([
      { id: 1, owner: me, hostname: "book.acme.com", status: "ACTIVE", cloudflareId: "a", verifiedAt: null, target: { hostname: "book.acme.com", username: "yash", teamSlug: null, logoUrl: " " } },
      { id: 2, owner: { teamId: 3 }, hostname: "team.acme.com", status: "ACTIVE", cloudflareId: "b", verifiedAt: null, target: { hostname: "team.acme.com", username: null, teamSlug: "nightingale", logoUrl: "https://example.com/mark.png" } },
      { id: 3, owner: { teamId: 4 }, hostname: "wait.acme.com", status: "PENDING", cloudflareId: "c", verifiedAt: null, target: { hostname: "wait.acme.com", username: null, teamSlug: "w", logoUrl: "https://example.com/w.png" } },
    ]);
    const svc = service(repo);
    expect(await svc.resolveLogoUrl("Team.Acme.com")).toBe("https://example.com/mark.png");
    expect(await svc.resolveLogoUrl("book.acme.com")).toBeNull();
    expect(await svc.resolveLogoUrl("wait.acme.com")).toBeNull();
    expect(await svc.resolveLogoUrl("unknown.acme.com")).toBeNull();
  });

  it("re-checks pending domains in the background and counts the ones that went live", async () => {
    const repo = fakeRepo([
      { id: 1, owner: me, hostname: "book.acme.com", status: "PENDING", cloudflareId: "cf_1", verifiedAt: null },
      { id: 2, owner: { userId: 8 }, hostname: "live.acme.com", status: "ACTIVE", cloudflareId: "cf_2", verifiedAt: null },
    ]);
    const cf = fakeCloudflare({ status: "active", sslStatus: "active" });
    expect(await service(repo, cf).refreshPending()).toEqual({ checked: 1, active: 1 });
    expect(cf.get).toHaveBeenCalledTimes(1);
    expect(repo.rows[0].status).toBe("ACTIVE");
  });

  it("releases domains still pending after a week, and keeps newer or live ones", async () => {
    const old = new Date("2026-11-01T00:00:00Z");
    const repo = fakeRepo([
      { id: 1, owner: me, hostname: "parked.acme.com", status: "PENDING", cloudflareId: "cf_1", verifiedAt: null, createdAt: old },
      { id: 2, owner: { userId: 8 }, hostname: "new.acme.com", status: "PENDING", cloudflareId: "cf_2", verifiedAt: null, createdAt: new Date("2026-11-24T00:00:00Z") },
    ]);
    const cf = fakeCloudflare();
    expect(await service(repo, cf).releaseStale(new Date("2026-11-25T00:00:00Z"))).toBe(1);
    expect(cf.remove).toHaveBeenCalledWith("cf_1");
    expect(repo.rows.map((row) => row.hostname)).toEqual(["new.acme.com"]);
  });

  it("gives listed hosts on our own zone straight away, without Cloudflare or the cap", async () => {
    const repo = fakeRepo([{ id: 1, owner: { userId: 1 }, hostname: "a.b.com", status: "ACTIVE", cloudflareId: "c", verifiedAt: null }]);
    const cf = fakeCloudflare();
    const svc = service(repo, cf, { ...config, maxDomains: 1, ownHosts: ["book.studiko.app"] });
    const view = await svc.add({ teamId: 2 }, "book.studiko.app");
    expect(view).toMatchObject({ hostname: "book.studiko.app", status: "ACTIVE", cloudflareId: null });
    expect(cf.create).not.toHaveBeenCalled();
    await expect(svc.add({ teamId: 3 }, "other.studiko.app")).rejects.toThrow(/can't be used/);
  });

  it("says custom domains aren't set up when there is no Cloudflare token", async () => {
    const svc = service(fakeRepo(), null);
    expect(svc.isEnabled()).toBe(false);
    await expect(svc.add(me, "book.acme.com")).rejects.toThrow(/not set up/);
  });
});
