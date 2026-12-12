import dns from "node:dns/promises";
import {
  ANDROID_CHROME_ICON_192,
  ANDROID_CHROME_ICON_256,
  APPLE_TOUCH_ICON,
  FAVICON_16,
  FAVICON_32,
  IS_SELF_HOSTED,
  LOGO,
  LOGO_DARK,
  LOGO_ICON,
  LOGO_ICON_DARK,
  MSTILE_ICON,
  WEBAPP_URL,
} from "@calcom/lib/constants";
import logger from "@calcom/lib/logger";
import {
  isBlockedHostname,
  isPrivateIP,
  isTrustedInternalUrl,
  logBlockedSSRFAttempt,
  validateUrlForSSRF,
} from "@calcom/lib/ssrfProtection";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { cachedResolver, isFirstPartyHost } from "@lib/customDomains/customDomainRouting";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const log = logger.getSubLogger({ prefix: ["[api/logo]"] });

function removePort(url: string) {
  return url.replace(/:\d+$/, "");
}

function extractSubdomainAndDomain(hostname: string) {
  const hostParts = removePort(hostname).split(".");

  const subdomainParts = hostParts.slice(0, hostParts.length - 2);
  const domain = hostParts.slice(hostParts.length - 2).join(".");

  return [subdomainParts[0], domain];
}

const logoApiSchema = z.object({
  type: z.coerce.string().optional(),
});

const SYSTEM_SUBDOMAINS = ["console", "app", "www"];

type LogoType =
  | "logo"
  | "logo-dark"
  | "icon"
  | "icon-dark"
  | "favicon-16"
  | "favicon-32"
  | "apple-touch-icon"
  | "mstile"
  | "android-chrome-192"
  | "android-chrome-256";

type LogoTypeDefinition = {
  fallback: string;
  w?: number;
  h?: number;
  source: "appLogo" | "appIconLogo";
};

const logoDefinitions: Record<LogoType, LogoTypeDefinition> = {
  // <Logo> shows "logo" on light screens and "logo-dark" in dark mode. Inverting one file instead
  // turned Calla's blue mark yellow.
  logo: {
    fallback: `${WEBAPP_URL}${LOGO_DARK}`,
    source: "appLogo",
  },
  "logo-dark": {
    fallback: `${WEBAPP_URL}${LOGO}`,
    source: "appLogo",
  },
  icon: {
    fallback: `${WEBAPP_URL}${LOGO_ICON_DARK}`,
    source: "appIconLogo",
  },
  "icon-dark": {
    fallback: `${WEBAPP_URL}${LOGO_ICON}`,
    source: "appIconLogo",
  },
  "favicon-16": {
    fallback: `${WEBAPP_URL}${FAVICON_16}`,
    w: 16,
    h: 16,
    source: "appIconLogo",
  },
  "favicon-32": {
    fallback: `${WEBAPP_URL}${FAVICON_32}`,
    w: 32,
    h: 32,
    source: "appIconLogo",
  },
  "apple-touch-icon": {
    fallback: `${WEBAPP_URL}${APPLE_TOUCH_ICON}`,
    w: 180,
    h: 180,
    source: "appLogo",
  },
  mstile: {
    fallback: `${WEBAPP_URL}${MSTILE_ICON}`,
    w: 150,
    h: 150,
    source: "appLogo",
  },
  "android-chrome-192": {
    fallback: `${WEBAPP_URL}${ANDROID_CHROME_ICON_192}`,
    w: 192,
    h: 192,
    source: "appLogo",
  },
  "android-chrome-256": {
    fallback: `${WEBAPP_URL}${ANDROID_CHROME_ICON_256}`,
    w: 256,
    h: 256,
    source: "appLogo",
  },
};

function isValidLogoType(type: string): type is LogoType {
  return Object.prototype.hasOwnProperty.call(logoDefinitions, type);
}

// Tab and home-screen icons. On a customer's own domain these show the domain owner's logo; the
// wordmark types stay Calla's.
const ICON_TYPES = new Set<LogoType>([
  "favicon-16",
  "favicon-32",
  "apple-touch-icon",
  "mstile",
  "android-chrome-192",
  "android-chrome-256",
]);

const MAX_LOGO_BYTES = 5 * 1024 * 1024;

const resolveCustomDomainLogo = cachedResolver(async (host) => {
  const { getCustomDomainService } = await import("@calcom/features/custom-domains/lib/getCustomDomainService");
  return getCustomDomainService().resolveLogoUrl(host);
});

// Uploaded logos are stored as paths on Calla (/api/avatar/<id>.png) and fetched from Calla itself.
// Anything else must be a public HTTPS address: Calla counts as self-hosted, so the shared SSRF check
// allows private addresses, and a domain owner's logo link must never reach the server's own network.
const AVATAR_PATH = /^\/api\/avatar\/[\w-]+\.png$/;

async function isPublicHttpsUrl(logo: string): Promise<boolean> {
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

async function safeLogoUrl(logo: string | null): Promise<string | null> {
  if (!logo) return null;
  if (AVATAR_PATH.test(logo)) return `${WEBAPP_URL}${logo}`;
  if (logo.startsWith("data:image/")) return logo;
  return (await isPublicHttpsUrl(logo)) ? logo : null;
}

async function getCustomDomainLogo(hostname: string, type: LogoType): Promise<string | null> {
  if (!ICON_TYPES.has(type) || isFirstPartyHost(hostname)) return null;
  try {
    return await safeLogoUrl(await resolveCustomDomainLogo(removePort(hostname)));
  } catch (error) {
    if (error instanceof Error) log.warn("Custom domain logo lookup failed", error.message);
    return null;
  }
}

async function getTeamLogos(subdomain: string, isValidOrgDomain: boolean) {
  try {
    if (
      // if not cal.com
      IS_SELF_HOSTED ||
      // missing subdomain (empty string)
      !subdomain ||
      // in SYSTEM_SUBDOMAINS list
      SYSTEM_SUBDOMAINS.includes(subdomain)
    ) {
      throw new Error("No custom logo needed");
    }
    // load from DB
    const { default: prisma } = await import("@calcom/prisma");
    const team = await prisma.team.findFirst({
      where: {
        slug: subdomain,
        ...(isValidOrgDomain && {
          OR: [
            {
              metadata: {
                path: ["isOrganization"],
                equals: true,
              },
            },
            {
              isOrganization: true,
            },
          ],
        }),
      },
      select: {
        appLogo: true,
        appIconLogo: true,
      },
    });

    return {
      appLogo: team?.appLogo,
      appIconLogo: team?.appIconLogo,
    };
  } catch (error) {
    if (error instanceof Error) log.debug(error.message);
    return {
      appLogo: undefined,
      appIconLogo: undefined,
    };
  }
}

/**
 * This API endpoint is used to serve the logo associated with a team if no logo is found we serve our default logo
 */
async function getHandler(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const parsedQuery = logoApiSchema.parse(Object.fromEntries(searchParams.entries()));

  // Create a legacy request object for compatibility
  const legacyReq = buildLegacyRequest(await headers(), await cookies());
  const currentOrgDomain = null;
  const isValidOrgDomain = false;

  const hostname = request.headers.get("host");
  if (!hostname) {
    return NextResponse.json({ error: "No hostname" }, { status: 400 });
  }

  const domains = extractSubdomainAndDomain(hostname);
  if (!domains) {
    return NextResponse.json({ error: "No domains" }, { status: 400 });
  }

  const [subdomain] = domains;
  const teamLogos = await getTeamLogos(subdomain, isValidOrgDomain);

  // Resolve all icon types to the custom domain owner's or team's logo, falling back to Calla's.
  const type: LogoType = parsedQuery?.type && isValidLogoType(parsedQuery.type) ? parsedQuery.type : "logo";
  const logoDefinition = logoDefinitions[type];
  const brandLogo = (await getCustomDomainLogo(hostname, type)) ?? teamLogos[logoDefinition.source];
  let filteredLogo = brandLogo ?? logoDefinition.fallback;

  try {
    let response: Response;

    // Internal URLs (fallbacks from WEBAPP_URL) are trusted
    if (isTrustedInternalUrl(filteredLogo, WEBAPP_URL)) {
      response = await fetch(filteredLogo);
    }
    // External URLs (including data URLs) need SSRF validation
    else {
      const validation = await validateUrlForSSRF(filteredLogo);
      if (!validation.isValid) {
        logBlockedSSRFAttempt(filteredLogo, validation.error || "Unknown", { subdomain });
        // Graceful degradation: use default logo instead of error
        filteredLogo = logoDefinition.fallback;
        response = await fetch(filteredLogo);
      } else {
        response = await fetch(filteredLogo, {
          // A redirect could point past the SSRF check, so it counts as a failed logo.
          redirect: "manual",
          signal: AbortSignal.timeout(10000), // 10s conservative timeout
        });
      }
    }

    // A broken, non-image or oversized brand logo falls back to Calla's icon instead of a blank tab.
    const declaredSize = Number(response.headers.get("content-length"));
    if (
      filteredLogo !== logoDefinition.fallback &&
      (!response.ok ||
        !(response.headers.get("content-type") ?? "").startsWith("image/") ||
        declaredSize > MAX_LOGO_BYTES)
    ) {
      filteredLogo = logoDefinition.fallback;
      response = await fetch(filteredLogo);
    }

    const arrayBuffer = await response.arrayBuffer();
    let buffer: Buffer = Buffer.from(arrayBuffer);
    let contentType = response.headers.get("content-type") || "image/png";

    // Resize brand logos to the icon size; SVGs come out as PNG, which every browser accepts as an icon.
    if (filteredLogo !== logoDefinition.fallback && logoDefinition.w && buffer.length <= MAX_LOGO_BYTES) {
      try {
        const { resizeImage } = await import("@calcom/lib/server/imageUtils");
        const { buffer: outBuffer, contentType: outContentType } = await resizeImage({
          buffer,
          width: logoDefinition.w,
          height: logoDefinition.h,
          quality: 100,
          // Always PNG, so the transparent padding around a non-square logo stays transparent.
          contentType: "image/png",
          fit: "contain",
        });
        buffer = outBuffer;
        contentType = outContentType;
      } catch (error) {
        if (error instanceof Error) log.warn("Logo resize failed, serving it unresized", error.message);
      }
    }

    // Create a new response with the image buffer
    const imageResponse = new NextResponse(buffer as BodyInit);

    // Set the appropriate headers
    imageResponse.headers.set("Content-Type", contentType);
    imageResponse.headers.set("Cache-Control", "s-maxage=86400, stale-while-revalidate=60");

    return imageResponse;
  } catch (_error) {
    return NextResponse.json({ error: "Failed fetching logo" }, { status: 404 });
  }
}

export const GET = defaultResponderForAppDir(getHandler);
