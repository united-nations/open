"use client";

import { useEffect, useLayoutEffect } from "react";

/** Phones: below the `sm` breakpoint. Matches the shared treemap. */
export const NARROW_SCREEN_QUERY = "(max-width: 639px)";

export function isNarrowScreen() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(NARROW_SCREEN_QUERY).matches
  );
}

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Applies `narrow` once, before the first paint, on a phone. Maps and
 * treemaps cannot show their names at that width, so lists come first. Later
 * the user's own choice stays.
 */
export function useNarrowDefault(apply: () => void) {
  useIsomorphicLayoutEffect(() => {
    if (isNarrowScreen()) apply();
    // Only the first view depends on the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
