"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";

/** Phones: below the `sm` breakpoint. Matches the shared treemap. */
export const NARROW_SCREEN_QUERY = "(max-width: 639px)";

export function isNarrowScreen() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia(NARROW_SCREEN_QUERY).matches
  );
}

/** Phones in either orientation: narrow, or short in landscape. */
export const SMALL_SCREEN_QUERY = `${NARROW_SCREEN_QUERY}, (max-height: 500px)`;

function subscribeSmall(onChange: () => void) {
  const query = window.matchMedia(SMALL_SCREEN_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True on a phone in either orientation, and it follows changes. */
export function useSmallScreen() {
  return useSyncExternalStore(
    subscribeSmall,
    () => window.matchMedia(SMALL_SCREEN_QUERY).matches,
    () => false,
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
  }, []);
}
