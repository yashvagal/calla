// Calla is reachable by anyone, so the first-run admin page only accepts the owner's addresses
// (SETUP_ADMIN_EMAILS, comma separated). Without the variable any address works, as before.
export function isAllowedSetupEmail(email: string, allowList = process.env.SETUP_ADMIN_EMAILS): boolean {
  if (!allowList?.trim()) return true;
  const allowed = allowList
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}
