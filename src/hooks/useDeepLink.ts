"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  closeHistoryAction,
  decodePanelValue,
  endPanelLanding,
  nextHistoryAction,
  PANEL_HISTORY_KEY,
  panelHash,
  panelHashValue,
} from "@/lib/panelHistory";

interface UseDeepLinkOptions<T> {
  /** The hash prefix to match (e.g., "donor", "entity", "country", "sdg") */
  hashPrefix: string;
  /** Transform the hash value (default: identity function) */
  transform?: (value: string) => T;
  /** Callback when hash changes to a different type (for closing sidebars) */
  onNavigateAway?: () => void;
}

/** Fired after this module changes the panel hash without a hashchange event. */
export const PANEL_HASH_EVENT = "open:panel-hash";

function pushedByPanel() {
  const state: unknown = window.history.state;
  return (
    typeof state === "object" &&
    state !== null &&
    (state as Record<string, unknown>)[PANEL_HISTORY_KEY] === true
  );
}

/**
 * Write a panel hash with the shared policy: push when a panel opens, replace
 * when another item is selected while it is open.
 */
function writePanelHash(type: string, value: string | number) {
  endPanelLanding();
  const hash = panelHash(type, value);
  const action = nextHistoryAction(window.location.hash, hash);
  if (action === "push") {
    window.history.pushState({ [PANEL_HISTORY_KEY]: true }, "", hash);
  } else if (action === "replace") {
    window.history.replaceState(
      pushedByPanel() ? { [PANEL_HISTORY_KEY]: true } : null,
      "",
      hash,
    );
  }
  window.dispatchEvent(new Event(PANEL_HASH_EVENT));
}

/** Open a sidebar and notify hash listeners (they open the panel). */
export function navigateToSidebar(type: string, value: string | number) {
  writePanelHash(type, value);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** Open a sidebar whose state the caller already set (no hashchange event). */
export function replaceToSidebar(type: string, value: string | number) {
  writePanelHash(type, value);
}

/** True while the user acts inside a detail panel (see markPanelUserAction). */
let userActionInPanel = false;
let userActionReset: ReturnType<typeof setTimeout> | null = null;

/**
 * Mark the current task as a user action on a panel (close button, Escape,
 * swipe). DetailDrawer calls this; a close in the same task then goes Back.
 */
export function markPanelUserAction() {
  userActionInPanel = true;
  if (userActionReset) clearTimeout(userActionReset);
  userActionReset = setTimeout(() => {
    userActionInPanel = false;
    userActionReset = null;
  }, 0);
}

/**
 * Close the sidebar hash. When the user closes a panel that this page pushed,
 * go Back, so the closed panel leaves no extra history entry. Every other
 * close (year change, view toggle, invalid link; or `mode: "replace"`)
 * replaces the hash at once, so a synchronous hashchange after it is safe.
 */
export function clearSidebarHash(mode: "auto" | "replace" = "auto") {
  endPanelLanding();
  const action = closeHistoryAction(
    window.location.hash,
    pushedByPanel(),
    mode === "auto" && userActionInPanel,
  );
  if (action === "back") {
    window.history.back();
  } else if (action === "replace") {
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
    window.dispatchEvent(new Event(PANEL_HASH_EVENT));
  }
}

/**
 * Replace the URL (for example `?year=`) and keep the panel entry marker, so
 * Back still closes a panel this page opened.
 */
export function replaceUrlKeepingPanel(url: string | URL) {
  window.history.replaceState(
    pushedByPanel() ? { [PANEL_HISTORY_KEY]: true } : null,
    "",
    url,
  );
}

function subscribeToPanelHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  window.addEventListener(PANEL_HASH_EVENT, onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(PANEL_HASH_EVENT, onChange);
  };
}

/**
 * The raw value of the open panel for `hashPrefix`, or null. Charts use it to
 * mark the selected tile; it follows every open, switch, close and Back.
 */
export function usePanelHashValue(hashPrefix: string): string | null {
  return useSyncExternalStore(
    subscribeToPanelHash,
    () => panelHashValue(window.location.hash, hashPrefix),
    () => null,
  );
}

/**
 * Hook for handling deep links with hash-based routing.
 * Parses URL hash and sets the pending value without scrolling the page.
 * Listens for hashchange and popstate events to handle runtime navigation.
 *
 * @returns The pending deep link value (or null if none)
 */
export function useDeepLink<T = string>({
  hashPrefix,
  transform,
  onNavigateAway,
}: UseDeepLinkOptions<T>): [T | null, (value: T | null) => void] {
  const [pendingDeepLink, setPendingDeepLink] = useState<T | null>(null);

  // Use ref to avoid recreating processHash when callback changes
  const onNavigateAwayRef = useRef(onNavigateAway);
  useEffect(() => {
    onNavigateAwayRef.current = onNavigateAway;
  }, [onNavigateAway]);

  const processHash = useCallback(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    const prefix = `#${hashPrefix}=`;

    const rawValue = hash.startsWith(prefix)
      ? decodePanelValue(hash.slice(prefix.length))
      : null;
    if (rawValue !== null) {
      const value = transform
        ? transform(rawValue)
        : (rawValue as unknown as T);
      if (value !== null && value !== undefined && !Number.isNaN(value)) {
        setPendingDeepLink(value);
      }
    } else {
      setPendingDeepLink(null);
      // Hash changed to different type - close this component's sidebar
      onNavigateAwayRef.current?.();
    }
  }, [hashPrefix, transform]);

  // Process hash on mount
  useEffect(() => {
    const frame = requestAnimationFrame(processHash);
    return () => cancelAnimationFrame(frame);
  }, [processHash]);

  // Listen for hash changes and browser navigation
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleChange = () => processHash();
    window.addEventListener("hashchange", handleChange);
    window.addEventListener("popstate", handleChange);
    return () => {
      window.removeEventListener("hashchange", handleChange);
      window.removeEventListener("popstate", handleChange);
    };
  }, [processHash]);

  return [pendingDeepLink, setPendingDeepLink];
}
