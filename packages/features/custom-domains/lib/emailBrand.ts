import process from "node:process";
import { getPlanService } from "@calcom/features/plans/lib/getPlanService";
import { DEFAULT_LIGHT_BRAND_COLOR, WEBAPP_URL } from "@calcom/lib/constants";
import logger from "@calcom/lib/logger";
import type { EmailBrand } from "@calcom/types/Calendar";
import { type CustomDomainOwner, CustomDomainRepository } from "../repositories/CustomDomainRepository";
import { fetchLogo, safeLogoUrl } from "./brandLogo";

const log = logger.getSubLogger({ prefix: ["[emailBrand]"] });

const HEX = /^#[0-9a-f]{6}$/i;
// Used when the owner set no color and the logo gives none we can read on white.
export const FALLBACK_BRAND_COLOR = "#111827";
const CACHE_MS = 5 * 60_000;

/** The listed sending domain a custom hostname belongs to (book.acme.com -> acme.com), or null. */
export function senderDomainFor(hostname: string, senderDomains: string[]): string | null {
  const host = hostname.toLowerCase();
  const matches = senderDomains
    .map((domain) => domain.trim().toLowerCase())
    .filter((domain) => domain && (host === domain || host.endsWith(`.${domain}`)));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Brand colors draw text and bars on white, so a color too pale to read there falls back to dark gray. */
export function readableBrandColor(color: string | null | undefined): string {
  if (!color || !HEX.test(color)) return FALLBACK_BRAND_COLOR;
  // 3:1 against white, the WCAG minimum for large text and interface parts.
  return 1.05 / (luminance(color) + 0.05) >= 3 ? color.toLowerCase() : FALLBACK_BRAND_COLOR;
}

/** The logo's dominant color, which is how a domain with no brand color set still gets its own. */
export async function logoColor(buffer: Buffer): Promise<string | null> {
  try {
    const sharp = (await import("sharp")).default;
    const { dominant } = await sharp(buffer).stats();
    return `#${[dominant.r, dominant.g, dominant.b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return null;
  }
}

function ownBrandColor(color: string | null): string | null {
  if (!color || !HEX.test(color)) return null;
  // Calla's default isn't a choice the owner made, so it doesn't count as their brand.
  return color.toLowerCase() === DEFAULT_LIGHT_BRAND_COLOR.toLowerCase() ? null : color;
}

export async function buildEmailBrand(
  owner: CustomDomainOwner,
  deps: {
    repository?: Pick<CustomDomainRepository, "findActiveBranding">;
    hasPaidPlan?: (owner: CustomDomainOwner) => Promise<boolean>;
    senderDomains?: string[];
    readLogoColor?: (logoUrl: string) => Promise<string | null>;
  } = {}
): Promise<EmailBrand | null> {
  const repository = deps.repository ?? new CustomDomainRepository();
  const branding = await repository.findActiveBranding(owner);
  if (!branding) return null;
  const hasPaidPlan = deps.hasPaidPlan ?? ((o: CustomDomainOwner) => getPlanService().hasPaidPlan(o));
  // Branded email is part of the paid plan, like the custom domain itself.
  if (!(await hasPaidPlan(owner))) return null;

  const logo = await safeLogoUrl(branding.logoUrl, WEBAPP_URL);
  const readLogoColor =
    deps.readLogoColor ??
    (async (url: string) => {
      const buffer = await fetchLogo(url);
      return buffer ? logoColor(buffer) : null;
    });
  const color = readableBrandColor(ownBrandColor(branding.brandColor) ?? (logo ? await readLogoColor(logo) : null));
  const senderDomains = deps.senderDomains ?? (process.env.CALLA_SENDER_DOMAINS ?? "").split(",");
  const senderDomain = senderDomainFor(branding.hostname, senderDomains);
  const localPart = process.env.CALLA_SENDER_LOCAL_PART?.trim() || "calendar";
  const origin = `https://${branding.hostname}`;

  return {
    name: branding.name?.trim() || branding.hostname,
    hostname: branding.hostname,
    bookerUrl: origin,
    // Served by the domain itself, resized and as PNG, so every mail client can show it.
    logoUrl: logo ? `${origin}/api/logo?type=apple-touch-icon` : null,
    color,
    fromAddress: senderDomain ? `${localPart}@${senderDomain}` : null,
  };
}

const cache = new Map<string, { value: EmailBrand | null; expires: number }>();

/** Branding for an event's emails: the team's for a team event, otherwise the organizer's. Never throws. */
export async function getEmailBrandForEvent(
  calEvent: {
    team?: { id: number } | null;
    organizer: { id?: number };
    eventTypeId?: number | null;
  },
  repository: Pick<CustomDomainRepository, "findEventTypeTeamId" | "findActiveBranding"> = new CustomDomainRepository()
): Promise<EmailBrand | null> {
  try {
    let teamId = calEvent.team?.id ?? null;
    // Some flows (cancellations, for one) leave the team off the event; the event type still knows it.
    if (!teamId && calEvent.eventTypeId) teamId = await repository.findEventTypeTeamId(calEvent.eventTypeId);
    const owner: CustomDomainOwner | null = teamId
      ? { teamId }
      : calEvent.organizer.id
        ? { userId: calEvent.organizer.id }
        : null;
    if (!owner) return null;
    const key = "teamId" in owner ? `team:${owner.teamId}` : `user:${owner.userId}`;
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.value;
    const value = await buildEmailBrand(owner, { repository });
    if (cache.size >= 500) cache.delete(cache.keys().next().value as string);
    cache.set(key, { value, expires: Date.now() + CACHE_MS });
    return value;
  } catch (error) {
    // A branding problem must never stop a booking email; it goes out as Calla's instead.
    log.warn("Email branding lookup failed", error instanceof Error ? error.message : error);
    return null;
  }
}
