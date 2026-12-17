/**
 * The trail of detail panels that the reader left through a link inside a
 * panel (for example Ukraine in the UNDP panel). The panel history entry is
 * replaced for such links (see panelHistory.ts), so browser Back closes the
 * panel; the back button of SidebarControls uses this trail to step back to
 * the previous panel instead. The trail lives in memory only, not in the URL
 * or in history.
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
    step,
  }: {
    current: string;
    next: string;
    /** The write comes from a user action inside an open panel. */
    inPanel: boolean;
    title: string;
    path: string;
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
  // Steps inside one panel kind (such as the trust fund hierarchy, which has
  // its own back button) are not recorded.
  if (step !== "down" && prefixOf(current) === prefixOf(next)) return trail;
  const kept = trail.filter((entry) => entry.path === path);
  return [...kept, { hash: current, title, path }].slice(-PANEL_TRAIL_MAX);
}

/** The panel that the back button returns to on page `path`, if any. */
export function panelTrailBack(
  trail: readonly PanelTrailEntry[],
  path: string,
): PanelTrailEntry | null {
  const last = trail.at(-1);
  return last && last.path === path ? last : null;
}
