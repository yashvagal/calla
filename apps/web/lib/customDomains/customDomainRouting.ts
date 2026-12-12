// Hosts Calla answers on itself. Anything else reaching the app came in through Cloudflare for SaaS
// (a customer's own domain) or the tunnel's catch-all, and is either mapped to a booking page or 404.
// The cron container calls http://web:3000, so internal names must never be treated as custom domains.
export const FIRST_PARTY_HOST_PATTERN = "(?:calla(?:-origin)?\\.studiko\\.app|web|localhost|127\\.0\\.0\\.1)(?::\\d+)?";

const firstParty = new RegExp(`^${FIRST_PARTY_HOST_PATTERN}$`, "i");

export function isFirstPartyHost(host: string | null): boolean {
  return !host || firstParty.test(host.trim());
}

// Paths that work the same on every host: framework assets, API calls the booker makes, and the
// booking, reschedule and embed pages that booking links point at.
const SHARED_PREFIXES = ["/_next/", "/api/", "/booking/", "/reschedule/", "/embed/", "/static/", "/fonts/"];

export function customDomainPath(pathname: string, prefix: string): string | null {
  if (SHARED_PREFIXES.some((shared) => pathname.startsWith(shared))) return null;
  if (/\.[a-z0-9]+$/i.test(pathname)) return null;
  if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return null;
  return pathname === "/" ? prefix : `${prefix}${pathname}`;
}

// Icon files browsers ask for by fixed name. On a custom domain they are served by /api/logo, which
// uses the domain owner's logo, so the tab shows their mark instead of Calla's. Calla's Safari mask
// shape has no stand-in, so it is left out and Safari uses the favicon.
const ICON_FILES: Record<string, string | null> = {
  "/favicon.ico": "favicon-32",
  "/apple-touch-icon.png": "apple-touch-icon",
  "/apple-touch-icon-precomposed.png": "apple-touch-icon",
  "/safari-pinned-tab.svg": null,
};

export function customDomainIconFile(pathname: string): { logoType: string | null } | null {
  return Object.prototype.hasOwnProperty.call(ICON_FILES, pathname) ? { logoType: ICON_FILES[pathname] } : null;
}

type Resolver = (host: string) => Promise<string | null>;

// Small in-process cache so a booking page's burst of requests costs one database lookup.
export function cachedResolver(resolve: Resolver, { ttlMs = 60_000, missTtlMs = 30_000, max = 500 } = {}): Resolver {
  const cache = new Map<string, { value: string | null; expires: number }>();
  return async (host: string) => {
    const key = host.trim().toLowerCase();
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.value;
    const value = await resolve(key);
    if (cache.size >= max) cache.delete(cache.keys().next().value as string);
    cache.set(key, { value, expires: Date.now() + (value ? ttlMs : missTtlMs) });
    return value;
  };
}
