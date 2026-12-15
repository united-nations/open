"use client";

import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type RefObject,
} from "react";
import { DetailDrawer as BaseDetailDrawer } from "@un-eosg/ui/components/detail-drawer";
import { markPanelUserAction, PANEL_HASH_EVENT } from "@/hooks/useDeepLink";
import { PANEL_FOCUS } from "@/lib/featureFlags";
import {
  endPanelLanding,
  isPanelLanding,
  panelFocusPath,
} from "@/lib/panelHistory";

export { DrawerTitle } from "@un-eosg/ui/components/detail-drawer";

/** Where the drawer is a non-modal side panel (the @un-eosg/ui default). */
const SIDE_QUERY = "(min-width: 1024px)";
const PANEL_SELECTOR = "[data-detail-drawer]";
/** Keep in step with the transition in panel-focus.css. */
const FADE_MS = 200;

/** Clicks, keys and swipes inside a panel are user actions (see clearSidebarHash). */
function markIfInPanel(event: Event) {
  if (event.target instanceof Element && event.target.closest(PANEL_SELECTOR))
    markPanelUserAction();
}

function insidePanel(target: EventTarget | null) {
  return target instanceof Element && target.closest(PANEL_SELECTOR) !== null;
}

/** Counts focus starts, so a fade-out does not undo a newer focus. */
let focusGeneration = 0;

function clearFocusMarks() {
  for (const node of document.querySelectorAll(
    "[data-panel-focus-path], [data-panel-focus-source]",
  )) {
    node.removeAttribute("data-panel-focus-path");
    node.removeAttribute("data-panel-focus-source");
  }
  delete document.documentElement.dataset.panelFocus;
}

function landsWithFocus() {
  return (
    PANEL_FOCUS &&
    typeof window !== "undefined" &&
    window.matchMedia(SIDE_QUERY).matches &&
    isPanelLanding(window.location.hash)
  );
}

/**
 * Panel focus (feature flag `panelFocus`): a panel the reader lands on (link
 * with its hash, or the site search) is primary, the chart that owns it
 * secondary, and the rest of the page is dimmed (panel-focus.css). The dim
 * ends when the panel closes, on the first pointer press or Tab focus outside
 * the panel, or when another panel opens. Panels outside a page body (such
 * as those of PanelHosts) do not dim the page.
 */
function usePanelFocus(anchor: RefObject<HTMLSpanElement | null>) {
  const [focusing, setFocusing] = useState(landsWithFocus);
  useEffect(() => {
    if (!focusing) return;
    const main = document.getElementById("main-content");
    const found =
      anchor.current && main
        ? panelFocusPath<Element>(anchor.current, main)
        : null;
    if (!found) return;

    const generation = ++focusGeneration;
    clearFocusMarks();
    for (const node of found.path)
      node.setAttribute("data-panel-focus-path", "");
    found.owner.setAttribute("data-panel-focus-source", "");
    document.documentElement.dataset.panelFocus = "on";

    const dismiss = () => {
      endPanelLanding();
      setFocusing(false);
    };
    let tabbing = false;
    const onPointerDown = (event: PointerEvent) => {
      tabbing = false;
      if (!insidePanel(event.target)) dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      tabbing = event.key === "Tab";
    };
    // Only keyboard focus: the panel and the search move focus themselves.
    const onFocusIn = (event: FocusEvent) => {
      if (tabbing && !insidePanel(event.target)) dismiss();
    };
    const onPanelChange = () => {
      if (!isPanelLanding(window.location.hash)) dismiss();
    };
    const panelEvents = ["hashchange", "popstate", PANEL_HASH_EVENT] as const;
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("focusin", onFocusIn);
    for (const type of panelEvents)
      window.addEventListener(type, onPanelChange);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("focusin", onFocusIn);
      for (const type of panelEvents)
        window.removeEventListener(type, onPanelChange);
      if (generation !== focusGeneration) return;
      // Fade back in, then remove the marks (unless a newer focus started).
      document.documentElement.dataset.panelFocus = "off";
      setTimeout(() => {
        if (generation === focusGeneration) clearFocusMarks();
      }, FADE_MS);
    };
  }, [anchor, focusing]);
  return focusing;
}

/**
 * Open's detail panel: a non-modal side panel that pushes the page on wide
 * screens (see `html[data-detail-panel]` in globals.css), a modal drawer below.
 * A close the user makes (button, Escape, swipe) goes Back in history when the
 * panel's entry was pushed by this page.
 */
export function DetailDrawer({
  onClose,
  ...props
}: ComponentProps<typeof BaseDetailDrawer>) {
  useEffect(() => {
    const events = ["click", "keydown", "touchend"] as const;
    for (const type of events)
      document.addEventListener(type, markIfInPanel, true);
    return () => {
      for (const type of events)
        document.removeEventListener(type, markIfInPanel, true);
    };
  }, []);
  const anchor = useRef<HTMLSpanElement | null>(null);
  const focusing = usePanelFocus(anchor);
  return (
    <>
      {/* The drawer is portalled to <body>; this marks where its owner is. */}
      {focusing && <span ref={anchor} hidden data-panel-focus-anchor="" />}
      <BaseDetailDrawer
        layout="responsive"
        {...props}
        onClose={() => {
          // Escape is handled outside the panel's own events.
          markPanelUserAction();
          onClose();
        }}
      />
    </>
  );
}
