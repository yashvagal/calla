import { ErrorWithCode } from "@calcom/lib/errors";
import type { CustomHostnameClient, CustomHostnameState } from "../lib/CloudflareCustomHostnames";
import type {
  CustomDomainDto,
  CustomDomainOwner,
  CustomDomainRepository,
  CustomDomainStatusDto,
} from "../repositories/CustomDomainRepository";

// Cloudflare for SaaS includes 100 custom hostnames on the free plan and bills each one past that,
// so Calla refuses new domains at the cap (Yash, Nov 25: $0 only).
export const DEFAULT_MAX_CUSTOM_DOMAINS = 100;

// A hostname nobody points at us within a week is released, so a stranger can't park someone
// else's domain (and hold a slot under the cap) by typing it in first.
export const PENDING_DOMAIN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CustomDomainConfig {
  cnameTarget: string;
  maxDomains: number;
  reservedSuffixes: string[];
  // Hostnames on our own zone (book.studiko.app) that Yash hands out: no Cloudflare for SaaS hostname is
  // needed because the zone's own certificate covers them, so they go live at once and don't use the cap.
  ownHosts?: string[];
}

export interface CustomDomainView extends CustomDomainDto {
  cnameTarget: string;
  problems: string[];
}

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

export function normalizeHostname(input: string): string | null {
  let value = input.trim().toLowerCase();
  value = value.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  if (!value || value.length > 253) return null;
  const labels = value.split(".");
  // A subdomain is required: most DNS hosts can't point a bare domain at another hostname.
  if (labels.length < 3) return null;
  if (!labels.every((label) => LABEL.test(label))) return null;
  if (/^\d+$/.test(labels[labels.length - 1])) return null;
  return value;
}

export function statusFromCloudflare(state: CustomHostnameState): CustomDomainStatusDto {
  if (state.status === "active" && state.sslStatus === "active") return "ACTIVE";
  if (["blocked", "moved", "deleted"].includes(state.status)) return "FAILED";
  return "PENDING";
}

export class CustomDomainService {
  constructor(
    private readonly repository: CustomDomainRepository,
    private readonly cloudflare: CustomHostnameClient | null,
    private readonly config: CustomDomainConfig
  ) {}

  isEnabled(): boolean {
    return this.cloudflare !== null;
  }

  private client(): CustomHostnameClient {
    if (!this.cloudflare) throw ErrorWithCode.Factory.BadRequest("Custom domains are not set up on this server yet");
    return this.cloudflare;
  }

  private view(domain: CustomDomainDto, problems: string[] = []): CustomDomainView {
    return { ...domain, cnameTarget: this.config.cnameTarget, problems };
  }

  async get(owner: CustomDomainOwner): Promise<CustomDomainView | null> {
    const domain = await this.repository.findByOwner(owner);
    return domain ? this.view(domain) : null;
  }

  async add(owner: CustomDomainOwner, input: string): Promise<CustomDomainView> {
    const client = this.client();
    const hostname = normalizeHostname(input);
    if (!hostname) throw ErrorWithCode.Factory.BadRequest("Enter a subdomain such as book.yoursite.com");
    const ownHost = (this.config.ownHosts ?? []).includes(hostname);
    const reserved = this.config.reservedSuffixes.some((suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`));
    if (reserved && !ownHost) throw ErrorWithCode.Factory.BadRequest(`${hostname} can't be used as a custom domain`);
    if (await this.repository.findByOwner(owner)) {
      throw ErrorWithCode.Factory.BadRequest("Remove your current domain before adding another one");
    }
    if (await this.repository.findByHostname(hostname)) {
      throw ErrorWithCode.Factory.BadRequest(`${hostname} is already connected to another Calla account`);
    }
    if (ownHost) {
      const domain = await this.repository.createOwnHost(owner, hostname);
      return this.view(domain);
    }
    if ((await this.repository.countCloudflare()) >= this.config.maxDomains) {
      throw ErrorWithCode.Factory.BadRequest("Custom domains are full for now. Contact support and we'll add yours.");
    }

    const created = await client.create(hostname);
    try {
      const domain = await this.repository.create(owner, { hostname, cloudflareId: created.id });
      return this.view(domain, created.errors);
    } catch (error) {
      // Keep Cloudflare and the database in step: an orphaned hostname would still count toward the cap.
      await client.remove(created.id).catch(() => undefined);
      throw error;
    }
  }

  async refresh(owner: CustomDomainOwner): Promise<CustomDomainView | null> {
    const domain = await this.repository.findByOwner(owner);
    if (!domain?.cloudflareId) return domain ? this.view(domain) : null;
    const state = await this.client().get(domain.cloudflareId);
    if (!state) {
      const failed = await this.repository.updateStatus(domain.id, "FAILED", null);
      return this.view(failed, ["Cloudflare no longer has this domain. Remove it and add it again."]);
    }
    const status = statusFromCloudflare(state);
    if (status === domain.status) return this.view(domain, state.errors);
    const verifiedAt = status === "ACTIVE" ? domain.verifiedAt ?? new Date() : null;
    return this.view(await this.repository.updateStatus(domain.id, status, verifiedAt), state.errors);
  }

  // Cron: owners rarely come back to press "Check again", so pending domains are re-checked in the background.
  async refreshPending(limit = 25): Promise<{ checked: number; active: number }> {
    if (!this.cloudflare) return { checked: 0, active: 0 };
    const owners = await this.repository.findPendingOwners(limit);
    let active = 0;
    for (const owner of owners) {
      const view = await this.refresh(owner).catch(() => null);
      if (view?.status === "ACTIVE") active += 1;
    }
    return { checked: owners.length, active };
  }

  async releaseStale(now = new Date(), limit = 25): Promise<number> {
    if (!this.cloudflare) return 0;
    const owners = await this.repository.findPendingOwnersCreatedBefore(new Date(now.getTime() - PENDING_DOMAIN_TTL_MS), limit);
    let released = 0;
    for (const owner of owners) {
      // A domain that went live since the query is left alone.
      const fresh = await this.refresh(owner).catch(() => null);
      if (fresh?.status === "ACTIVE") continue;
      await this.remove(owner).then(() => released++).catch(() => undefined);
    }
    return released;
  }

  async remove(owner: CustomDomainOwner): Promise<void> {
    const domain = await this.repository.findByOwner(owner);
    if (!domain) return;
    if (domain.cloudflareId) await this.client().remove(domain.cloudflareId);
    await this.repository.delete(domain.id);
  }

  // Path prefix a verified custom hostname serves, e.g. "/yash" or "/team/nightingale".
  async resolvePathPrefix(host: string): Promise<string | null> {
    const hostname = normalizeHostname(host);
    if (!hostname) return null;
    const target = await this.repository.findActiveTarget(hostname);
    if (!target) return null;
    if (target.username) return `/${target.username}`;
    if (target.teamSlug) return `/team/${target.teamSlug}`;
    return null;
  }

  // Image a verified custom hostname uses as its favicon, or null to keep Calla's own icon.
  async resolveLogoUrl(host: string): Promise<string | null> {
    const hostname = normalizeHostname(host);
    if (!hostname) return null;
    const target = await this.repository.findActiveTarget(hostname);
    return target?.logoUrl?.trim() || null;
  }
}
