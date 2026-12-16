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
  isPanelHash,
  nextHistoryAction,
  panelEntryDepth,
  panelEntryState,
  panelHash,
  panelHashValue,
} from "@/lib/panelHistory";
import {
  nextPanelTrail,
  panelTrailBack,
  type PanelTrailEntry,
} from "@/lib/panelTrail";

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

/** Panel entries pushed in the current chain (0: not pushed by a panel). */
function currentDepth() {
  return panelEntryDepth(window.history.state);
}

function pushedByPanel() {
  return currentDepth() > 0;
}

/**
 * Write a panel hash with the shared policy: push when a panel opens, or when
 * a link inside a panel opens another kind of panel; replace when another
 * item is selected while a panel is open.
 */
function writePanelHash(type: string, value: string | number) {
  endPanelLanding();
  const hash = panelHash(type, value);
  trailHash = hash;
  setPanelTrail(
    nextPanelTrail(panelTrail, {
      current: window.location.hash,
      next: hash,
      inPanel: userActionInPanel,
      title: openPanelTitle(),
      path: window.location.pathname,
    }),
  );
  const action = nextHistoryAction(
    window.location.hash,
    hash,
    userActionInPanel,
  );
  if (action === "push") {
    // A first open starts a chain; a link inside a panel extends it.
    const depth = isPanelHash(window.location.hash) ? currentDepth() + 1 : 1;
    window.history.pushState(panelEntryState(depth), "", hash);
  } else if (action === "replace") {
    window.history.replaceState(panelEntryState(currentDepth()), "", hash);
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

// ---- Panel trail (see src/lib/panelTrail.ts) ---------------------------

let panelTrail: readonly PanelTrailEntry[] = [];
/**
 * The panel hash that this module wrote last. The back button shows only
 * while the URL still has it: a page change or a link with a hash that did
 * not go through writePanelHash leaves the trail behind.
 */
let trailHash: string | null = null;
const trailListeners = new Set<() => void>();

function setPanelTrail(next: readonly PanelTrailEntry[]) {
  if (next === panelTrail) return;
  panelTrail = next;
  for (const listener of trailListeners) listener();
}

if (typeof window !== "undefined")
  // Back to the panel that was left steps back on the trail; any other
  // Back or Forward leaves the panel chain.
  window.addEventListener("popstate", () => {
    const last = panelTrail.at(-1);
    if (
      last &&
      last.hash === window.location.hash &&
      last.path === window.location.pathname
    ) {
      trailHash = last.hash;
      setPanelTrail(panelTrail.slice(0, -1));
    } else {
      setPanelTrail([]);
    }
  });

/** The visible title of the open detail panel. */
function openPanelTitle(): string {
  const drawer = document.querySelector("[data-detail-drawer]");
  const id = drawer?.getAttribute("aria-labelledby");
  const title = id ? document.getElementById(id) : null;
  return title?.textContent?.trim() ?? "";
}

function subscribeToPanelTrail(onChange: () => void) {
  trailListeners.add(onChange);
  return () => {
    trailListeners.delete(onChange);
  };
}

const NO_TRAIL: readonly PanelTrailEntry[] = [];

/** The panel that a back button returns to, or null. */
export function usePanelTrailBack(): PanelTrailEntry | null {
  const trail = useSyncExternalStore(
    subscribeToPanelTrail,
    () => panelTrail,
    () => NO_TRAIL,
  );
  if (typeof window === "undefined") return null;
  if (window.location.hash !== trailHash) return null;
  return panelTrailBack(trail, window.location.pathname);
}

/**
 * Return to the previous panel of the trail, as browser Back does. When the
 * entry was not pushed by the link (a year change since then pushed an entry
 * of its own), replace the hash instead. This write does not record the panel
 * that is left (the click is inside a panel).
 */
export function backToPreviousPanel() {
  const entry = panelTrailBack(panelTrail, window.location.pathname);
  if (!entry) return;
  endPanelLanding();
  if (currentDepth() > 1) {
    // The popstate listener above steps back on the trail.
    window.history.back();
    return;
  }
  trailHash = entry.hash;
  setPanelTrail(panelTrail.slice(0, -1));
  window.history.replaceState(panelEntryState(currentDepth()), "", entry.hash);
  window.dispatchEvent(new Event(PANEL_HASH_EVENT));
  window.dispatchEvent(new HashChangeEvent("hashchange"));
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
  setPanelTrail([]);
  const action = closeHistoryAction(
    window.location.hash,
    pushedByPanel(),
    mode === "auto" && userActionInPanel,
  );
  if (action === "back") {
    // Go back past every panel of the chain. If the entry before the chain
    // still has a panel (a shared link, or a year change while the panel was
    // open), close that panel too.
    window.addEventListener(
      "popstate",
      () => {
        if (!isPanelHash(window.location.hash)) return;
        replaceWithoutPanel();
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      },
      { once: true },
    );
    window.history.go(-currentDepth());
  } else if (action === "replace") {
    replaceWithoutPanel();
  }
}

function replaceWithoutPanel() {
  window.history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search,
  );
  window.dispatchEvent(new Event(PANEL_HASH_EVENT));
}

/**
 * Replace the URL (for example `?year=`) and keep the panel entry marker, so
 * Back still closes a panel this page opened.
 */
export function replaceUrlKeepingPanel(url: string | URL) {
  window.history.replaceState(panelEntryState(currentDepth()), "", url);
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
