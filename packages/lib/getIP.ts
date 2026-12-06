import process from "node:process";
import type { NextApiRequest } from "next";
import z from "zod";
import logger from "./logger";

export function parseIpFromHeaders(value: string | string[]) {
  const rawIp = Array.isArray(value) ? value[0] : value.split(",")[0];
  return rawIp?.trim() ?? "";
}


/**
 * Tries to extract IP address from a request.
 *
 * Header priority (CF → Vercel setup):
 *  1. cf-connecting-ip  – set by Cloudflare with the real client IP
 *  2. true-client-ip    – set by Cloudflare (Enterprise / Managed Transforms)
 *  3. x-forwarded-for   – first IP is the real client; survives the CF → Vercel hop
 *  4. x-real-ip         – set by Vercel to the *connecting* IP (CF edge IP when
 *                         behind Cloudflare, so least reliable)
 *
 * @see https://github.com/vercel/examples/blob/main/edge-functions/ip-blocking/lib/get-ip.ts
 **/
// Calla sits behind a Cloudflare Pages proxy on another zone, so cf-connecting-ip arrives as one shared
// Workers address for every visitor. The proxy sends the real address in its own header, and a WAF rule
// lets only that proxy reach the origin, so the header is trusted only where this env var names it.
// Custom domains reach the app through the tunnel without that proxy, so a visitor there could set the
// header themselves; TRUSTED_CLIENT_IP_HOST limits the trust to the proxy's own origin host.
function trustedHosts(): string[] {
  return (process.env.TRUSTED_CLIENT_IP_HOST ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

function hostOf(request: Request | NextApiRequest): string {
  const value = request instanceof Request ? request.headers.get("host") : request.headers.host;
  return (Array.isArray(value) ? value[0] : value ?? "").trim().toLowerCase().replace(/:\d+$/, "");
}

function trustedHeaders(request: Request | NextApiRequest): string[] {
  const trusted = process.env.TRUSTED_CLIENT_IP_HEADER?.trim().toLowerCase();
  const standard = ["cf-connecting-ip", "true-client-ip", "x-forwarded-for", "x-real-ip"];
  if (!trusted) return standard;
  const hosts = trustedHosts();
  if (hosts.length > 0 && !hosts.includes(hostOf(request))) return standard;
  return [trusted, ...standard];
}

export default function getIP(request: Request | NextApiRequest) {
  const headers = trustedHeaders(request);

  for (const header of headers) {
    const value = request instanceof Request ? request.headers.get(header) : request.headers[header];
    if (value) {
      return parseIpFromHeaders(value);
    }
  }

  return "127.0.0.1";
}

const banlistSchema = z.array(z.string());

export function isIpInBanlist(request: Request | NextApiRequest) {
  const IP = getIP(request);
  const rawBanListJson = process.env.IP_BANLIST || "[]";
  const banList = banlistSchema.parse(JSON.parse(rawBanListJson));
  if (banList.includes(IP)) {
    logger.warn(`Found banned IP: ${IP} in IP_BANLIST`);
    return true;
  }
  return false;
}

export function isIpInBanListString(identifer: string) {
  const rawBanListJson = process.env.IP_BANLIST || "[]";
  const banList = banlistSchema.parse(JSON.parse(rawBanListJson));
  if (banList.includes(identifer)) {
    logger.warn(`Found banned IP: ${identifer} in IP_BANLIST`);
    return true;
  }
  return false;
}