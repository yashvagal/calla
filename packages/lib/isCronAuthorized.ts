import { timingSafeEqual } from "node:crypto";
import process from "node:process";

type CronCredential = "apiKey" | "secret";

function safeEqual(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Cron routes used to compare the caller's key with `process.env.CRON_API_KEY` directly, which let a
 * request with no key through whenever the env var was missing (undefined === undefined) and let
 * "Bearer undefined" through when CRON_SECRET was missing. This fails closed instead: an unset or
 * empty env var never matches anything.
 */
export function isCronAuthorized(
  request: Request,
  accept: readonly CronCredential[] = ["apiKey"]
): boolean {
  const header = request.headers.get("authorization") ?? "";
  const queryKey = new URL(request.url).searchParams.get("apiKey") ?? "";
  const given = header || queryKey;
  if (!given) return false;

  const apiKey = process.env.CRON_API_KEY ?? "";
  if (accept.includes("apiKey") && apiKey && safeEqual(given, apiKey)) return true;

  const secret = process.env.CRON_SECRET ?? "";
  if (accept.includes("secret") && secret && safeEqual(header, `Bearer ${secret}`)) return true;

  return false;
}
