import process from "node:process";
import { CustomDomainRepository } from "../repositories/CustomDomainRepository";
import { CustomDomainService, DEFAULT_MAX_CUSTOM_DOMAINS } from "../services/CustomDomainService";
import { CloudflareCustomHostnames } from "./CloudflareCustomHostnames";

export function getCustomDomainService() {
  const token = process.env.CUSTOM_DOMAINS_CF_TOKEN;
  const zoneId = process.env.CUSTOM_DOMAINS_CF_ZONE_ID;
  const cap = Number(process.env.CUSTOM_DOMAINS_MAX);
  return new CustomDomainService(
    new CustomDomainRepository(),
    token && zoneId ? new CloudflareCustomHostnames(token, zoneId) : null,
    {
      cnameTarget: process.env.CUSTOM_DOMAINS_CNAME_TARGET || "domains.studiko.app",
      // Never above Cloudflare's free allowance, even if the env asks for more.
      maxDomains: Number.isFinite(cap) && cap > 0 ? Math.min(cap, DEFAULT_MAX_CUSTOM_DOMAINS) : DEFAULT_MAX_CUSTOM_DOMAINS,
      reservedSuffixes: ["studiko.app", "pages.dev", "workers.dev"],
      ownHosts: (process.env.CUSTOM_DOMAINS_OWN_HOSTS ?? "")
        .split(",")
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    }
  );
}
