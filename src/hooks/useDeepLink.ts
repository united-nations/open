"use client";

import {
  holdSidePanelSpace,
  releaseSidePanelSpace,
} from "@un-eosg/ui/components/detail-drawer";
import {
  useReducer,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  isPanelHash,
  closeHistoryAction,
  decodePanelValue,
  endPanelLanding,
  nextHistoryAction,
  PANEL_HISTORY_KEY,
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
function writePanelHash(
  type: string,
  value: string | number,
  step?: PanelStep,
) {
  endPanelLanding();
  const hash = panelHash(type, value);
  const left = window.location.hash;
  // One panel replaces another: keep its space until the next one opens.
  if (isPanelHash(left) && hash !== left) holdSidePanelSpace();
  // A page that writes the open panel's hash again (to normalize the address
  // once its data loads) opens nothing new: the trail stays.
  if (hash !== left || hash !== trailHash)
    setPanelTrail(
      nextPanelTrail(currentTrail(), {
        current: left,
        next: hash,
        inPanel: userActionInPanel || step !== undefined,
        title: openPanelTitle(),
        path: window.location.pathname,
        search: window.location.search,
        step,
      }),
    );
  trailHash = hash;
  // A link inside a panel replaces the panel, and with it the link that had
  // focus: move focus into the new panel, so that keyboard and screen-reader
  // users know where they are. A step up returns to the row of the item left.
  if ((userActionInPanel || step !== undefined) && isPanelHash(left))
    focusPanelAfterStep(step === "up" ? left : null);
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

/**
 * How a link inside a panel relates the next item to the open one: "down"
 * opens a part of it (the back button then returns), "up" opens an item that
 * holds it (see nextPanelTrail).
 */
export type PanelStep = "down" | "up";

/** Open a sidebar and notify hash listeners (they open the panel). */
export function navigateToSidebar(
  type: string,
  value: string | number,
  step?: PanelStep,
) {
  writePanelHash(type, value, step);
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

/**
 * The trail of the open panel: empty when the reader did not reach it
 * through the trail (a deep link, the page navigation, a chart selection).
 */
function currentTrail(): readonly PanelTrailEntry[] {
  return window.location.hash === trailHash ? panelTrail : NO_TRAIL;
}

function setPanelTrail(next: readonly PanelTrailEntry[]) {
  if (next === panelTrail) return;
  panelTrail = next;
  for (const listener of trailListeners) listener();
}

if (typeof window !== "undefined")
  // Back and Forward leave the panel chain.
  window.addEventListener("popstate", () => {
    setPanelTrail([]);
    // Back or Forward ends a panel switch: the next history entry decides.
    releaseSidePanelSpace();
  });

/** Marks a row link that opens the panel with this hash (see focusPanelAfterStep). */
export const PANEL_LINK_ATTRIBUTE = "data-panel-link";

/**
 * After a step from inside a panel, wait for the next panel to replace it and
 * focus it, or the row link in it that opens `returnTo` (the panel that was
 * left), so that the reader is back on the row that they opened.
 */
function focusPanelAfterStep(returnTo: string | null) {
  const before = document.querySelector("[data-detail-drawer]");
  const started = performance.now();
  let replacedAt: number | null = null;
  const tick = () => {
    const drawer = document.querySelector<HTMLElement>("[data-detail-drawer]");
    const replaced = drawer !== null && drawer !== before;
    const row =
      replaced && returnTo
        ? drawer.querySelector<HTMLElement>(
            `[${PANEL_LINK_ATTRIBUTE}="${CSS.escape(returnTo)}"]`,
          )
        : null;
    const now = performance.now();
    if (replaced && replacedAt === null) replacedAt = now;
    if (row) {
      row.focus({ preventScroll: true });
      row.scrollIntoView({ block: "nearest" });
      return;
    }
    // Without a row to return to (a panel without row links, or a row
    // that is not shown), focus the panel itself once it is there. Rows
    // render with the panel, so a few frames are enough to look for one.
    if (
      replaced &&
      (!returnTo ||
        !drawer.querySelector(`[${PANEL_LINK_ATTRIBUTE}]`) ||
        now - replacedAt! > 150)
    ) {
      if (!drawer.contains(document.activeElement))
        drawer.focus({ preventScroll: true });
      return;
    }
    if (now - started > 3000) {
      // The panel did not remount: focus it if focus fell to the page.
      if (drawer && !drawer.contains(document.activeElement))
        drawer.focus({ preventScroll: true });
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** The visible title of the open detail panel. */
function openPanelTitle(): string {
  const drawer = document.querySelector("[data-detail-drawer]");
  const id = drawer?.getAttribute("aria-labelledby");
  const title = id ? document.getElementById(id) : null;
  if (!title) return "";
  // Without decoration such as a goal's number badge.
  const copy = title.cloneNode(true) as HTMLElement;
  for (const node of copy.querySelectorAll("[data-title-decoration]"))
    node.remove();
  return copy.textContent?.trim() ?? "";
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
  // A panel on another page renders before the router writes the new
  // address: look again after the next frame.
  const [, recheck] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const frame = requestAnimationFrame(recheck);
    return () => cancelAnimationFrame(frame);
  }, []);
  if (typeof window === "undefined") return null;
  if (window.location.hash !== trailHash) return null;
  return panelTrailBack(trail);
}

/** The scroll position of each page that a panel link left, for Back. */
const leftScroll = new Map<string, number>();

/**
 * Scroll to `y` once the page is tall enough (its data loads after the
 * route changes), or after 3 s at the latest.
 */
function restoreScroll(y: number) {
  const start = performance.now();
  const step = () => {
    const tall =
      document.documentElement.scrollHeight >= y + window.innerHeight;
    if (tall || performance.now() - start > 3000) {
      window.scrollTo({ top: y, behavior: "instant" });
      return;
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Open the panel `hash` on another page from inside the open panel: the
 * open panel goes on the trail, so the back button of the next panel
 * returns to it. `navigate` goes there with the router (a client navigation
 * keeps the trail in memory).
 */
export function openPanelOnPage(hash: string, navigate: () => void) {
  endPanelLanding();
  const left = window.location.hash;
  if (isPanelHash(left)) holdSidePanelSpace();
  leftScroll.set(
    window.location.pathname + window.location.search,
    window.scrollY,
  );
  setPanelTrail(
    nextPanelTrail(currentTrail(), {
      current: left,
      next: hash,
      inPanel: true,
      title: openPanelTitle(),
      path: window.location.pathname,
      search: window.location.search,
    }),
  );
  trailHash = hash;
  if (isPanelHash(left)) focusPanelAfterStep(null);
  navigate();
}

/**
 * After a route change to an address without a panel (a page link during a
 * panel switch), give the page its full width at once.
 */
export function usePanelSpaceOnRoute(pathname: string) {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!isPanelHash(window.location.hash)) releaseSidePanelSpace();
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);
}

/**
 * Show the open panel on its own page (the page of its chart): the trail
 * stays, as the panel stays the same, and its space too.
 */
export function openPanelOnOwnPage(hash: string, navigate: () => void) {
  endPanelLanding();
  // The own page can spell the hash differently (an assessment view of an
  // organization): the trail follows.
  trailHash = hash;
  holdSidePanelSpace();
  focusPanelAfterStep(null);
  navigate();
}

/**
 * Return to the previous panel of the trail. The entry is replaced, as for
 * every switch between panels, so browser Back still closes the panel. This
 * write does not record the panel that is left (the click is inside a panel).
 */
export function backToPreviousPanel(navigate: (href: string) => void) {
  const entry = panelTrailBack(currentTrail());
  if (!entry) return;
  endPanelLanding();
  holdSidePanelSpace();
  focusPanelAfterStep(window.location.hash);
  trailHash = entry.hash;
  setPanelTrail(panelTrail.slice(0, -1));
  // A panel on the page that a link to another page left: go back there.
  if (entry.path !== window.location.pathname) {
    // The router adds the base path that the recorded path has.
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    const path =
      base && entry.path.startsWith(base)
        ? entry.path.slice(base.length)
        : entry.path;
    navigate(`${path}${entry.search}${entry.hash}`);
    const y = leftScroll.get(entry.path + entry.search);
    if (y !== undefined) restoreScroll(y);
    return;
  }
  window.history.replaceState(
    pushedByPanel() ? { [PANEL_HISTORY_KEY]: true } : null,
    "",
    entry.hash,
  );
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
  releaseSidePanelSpace();
  setPanelTrail([]);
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
