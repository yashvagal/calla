import dns from "node:dns/promises";
import { isBlockedHostname, isPrivateIP } from "@calcom/lib/ssrfProtection";

// Uploaded logos are stored as paths on Calla (/api/avatar/<id>.png) and fetched from Calla itself.
// Anything else must be a public HTTPS address: Calla counts as self-hosted, so the shared SSRF check
// allows private addresses, and a domain owner's logo link must never reach the server's own network.
const AVATAR_PATH = /^\/api\/avatar\/[\w-]+\.png$/;

export const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export async function isPublicHttpsUrl(logo: string): Promise<boolean> {
  let url: URL;
  try {
    url = new URL(logo);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || isBlockedHostname(url.hostname)) return false;
  try {
    const addresses = await dns.lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true });
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateIP(address));
  } catch {
    return false;
  }
}

/** The owner's logo as a URL Calla may fetch, or null to use Calla's own icon. */
export async function safeLogoUrl(logo: string | null | undefined, webappUrl: string): Promise<string | null> {
  if (!logo) return null;
  if (AVATAR_PATH.test(logo)) return `${webappUrl}${logo}`;
  if (logo.startsWith("data:image/")) return logo;
  return (await isPublicHttpsUrl(logo)) ? logo : null;
}

/** Fetches a logo already passed through safeLogoUrl. Redirects, non-images and oversized files are refused. */
export async function fetchLogo(url: string): Promise<Buffer | null> {
  try {
    const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("image/")) return null;
    if (Number(response.headers.get("content-length")) > MAX_LOGO_BYTES) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    return buffer.length <= MAX_LOGO_BYTES ? buffer : null;
  } catch {
    return null;
  }
}
