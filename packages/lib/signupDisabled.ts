// Read at request time so one image can run the invite-only Scheduler and Calla with open
// sign-up. NEXT_PUBLIC_DISABLE_SIGNUP is baked into the build, so it is only the fallback.
export function isSignupDisabled(): boolean {
  return (process.env.SIGNUP_DISABLED ?? process.env.NEXT_PUBLIC_DISABLE_SIGNUP) === "true";
}
