import { appKeysSchemas } from "@calcom/app-store/apps.keys-schemas.generated";

// The generated map is keyed by app slug, which matches dirName for every app except Stripe (dirName
// "stripepayment", slug "stripe"). Looking it up by dirName alone left Stripe with no key form in admin.
const SLUG_BY_DIR_NAME: Record<string, string> = { stripepayment: "stripe" };

export function getAppKeysSchema(dirName: string) {
  const key = (SLUG_BY_DIR_NAME[dirName] ?? dirName) as keyof typeof appKeysSchemas;
  return appKeysSchemas[key];
}
