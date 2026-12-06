"use client";

import { useEffect, type ComponentProps } from "react";
import { DetailDrawer as BaseDetailDrawer } from "@un-eosg/ui/components/detail-drawer";
import { markPanelUserAction } from "@/hooks/useDeepLink";

export { DrawerTitle } from "@un-eosg/ui/components/detail-drawer";

/** Clicks, keys and swipes inside a panel are user actions (see clearSidebarHash). */
function markIfInPanel(event: Event) {
  if (
    event.target instanceof Element &&
    event.target.closest("[data-detail-drawer]")
  )
    markPanelUserAction();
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
  return (
    <BaseDetailDrawer
      layout="responsive"
      {...props}
      onClose={() => {
        // Escape is handled outside the panel's own events.
        markPanelUserAction();
        onClose();
      }}
    />
  );
}
