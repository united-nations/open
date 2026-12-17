/**
 * The trail of detail panels that the reader left through a link inside a
 * panel (for example Ukraine in the UNDP panel). The panel history entry is
 * replaced for such links (see panelHistory.ts), so browser Back closes the
 * panel; the back button of SidebarControls uses this trail to step back to
 * the previous panel instead. The trail lives in memory only, not in the URL
 * or in history. A link to a panel on another page (see usePanelLink) keeps
 * the trail, so the back button can return to the page that was left.
 *
 * Panels without a hash (such as a region panel on the Locations map) are
 * not recorded.
 */
import { isPanelHash } from "./panelHistory";

export interface PanelTrailEntry {
  /** The hash of the panel that was left, e.g. `#entity=UNDP`. */
  hash: string;
  /** Its visible title, for the label of the back button. */
  title: string;
  /** The page it was open on. */
  path: string;
  /** The query of that page (year, stage), for a return from another page. */
  search: string;
}

export const PANEL_TRAIL_MAX = 10;

function prefixOf(hash: string): string {
  return hash.slice(1, hash.indexOf("="));
}

/** The trail after a panel hash write from `current` to `next`. */
export function nextPanelTrail(
  trail: readonly PanelTrailEntry[],
  {
    current,
    next,
    inPanel,
    title,
    path,
    search = "",
    step,
  }: {
    current: string;
    next: string;
    /** The write comes from a user action inside an open panel. */
    inPanel: boolean;
    title: string;
    path: string;
    search?: string;
    /**
     * "down": a step to a part of the open item (such as a subprogramme in a
     * budget panel) is recorded although it keeps the panel kind.
     * "up": a step to an item that holds the open item; it does not record
     * the item that is left, and it cuts the trail back to that item if the
     * reader came from there.
     */
    step?: "down" | "up";
  },
): readonly PanelTrailEntry[] {
  // A tile click on a chart, the site search or a deep link starts anew.
  if (!inPanel || !isPanelHash(current)) return [];
  if (current === next) return trail;
  if (step === "up") {
    const index = trail.findLastIndex(
      (entry) => entry.hash === next && entry.path === path,
    );
    return index === -1 ? trail : trail.slice(0, index);
  }
  // Other steps inside one panel kind (such as a selection in the chart
  // while a panel is open) are not recorded.
  if (step !== "down" && prefixOf(current) === prefixOf(next)) return trail;
  return [...trail, { hash: current, title, path, search }].slice(
    -PANEL_TRAIL_MAX,
  );
}

/**
 * The panel that the back button returns to, if any: on this page or on the
 * page that a link to another page left. The caller starts a new trail when
 * the open panel was not reached through it (see useDeepLink).
 */
export function panelTrailBack(
  trail: readonly PanelTrailEntry[],
): PanelTrailEntry | null {
  return trail.at(-1) ?? null;
}
