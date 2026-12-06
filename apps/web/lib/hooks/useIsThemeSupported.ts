"use client";

import { usePathname } from "next/navigation";

// The setup wizard uses theme tokens, so it follows the system theme like every other auth page.
const THEME_UNSUPPORTED_ROUTES: string[] = [];

export default function useIsThemeSupported(): boolean {
  const pathname = usePathname();

  // Check if current pathname matches any unsupported route
  const isUnsupportedRoute = THEME_UNSUPPORTED_ROUTES.some((route) => pathname?.startsWith(route));

  return !isUnsupportedRoute;
}
