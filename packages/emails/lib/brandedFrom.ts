import type { EmailBrand } from "@calcom/types/Calendar";

/**
 * The From header for a branded email. Calla's own name becomes the brand's ("Calla" -> "Nightingale"); a person's
 * name (the organizer on guest emails) stays. The address becomes the brand's own once its domain can send.
 */
export function brandedFrom(from: string, brand: EmailBrand | null | undefined, callaNames: string[]): string {
  if (!brand || !from) return from;
  const match = from.match(/^(.*?)\s*<([^<>]+)>$/);
  const name = (match ? match[1] : "").trim().replace(/^"(.*)"$/, "$1");
  const address = match ? match[2] : from.trim();
  const displayName = !name || callaNames.includes(name) ? brand.name : name;
  return `${displayName} <${brand.fromAddress ?? address}>`;
}
