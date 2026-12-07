/**
 * History policy for detail panels stored in the URL hash (`#prefix=value`).
 *
 * - Opening a panel pushes one history entry, so Back closes the panel.
 * - Selecting another item while a panel is open replaces that entry, so Back
 *   still closes the panel instead of stepping through every tile.
 * - When the user closes a panel that this page opened, go Back, so the
 *   closed panel does not leave an extra entry behind. Programmatic closes
 *   (year change, view toggle, invalid link) and panels that came from a
 *   shared link (no entry of ours) close by replacing the hash.
 */

/** Key in `history.state` that marks an entry pushed for a panel. */
export const PANEL_HISTORY_KEY = "openPanel";

export type PanelOpenAction = "push" | "replace" | "none";
export type PanelCloseAction = "back" | "replace" | "none";

/** True for a hash that names a panel, such as `#entity=WFP`. */
export function isPanelHash(hash: string): boolean {
  return /^#[A-Za-z][\w-]*=/.test(hash);
}

export function panelHash(type: string, value: string | number): string {
  return `#${type}=${encodeURIComponent(String(value))}`;
}

/** What to do with history when the panel hash changes to `nextHash`. */
export function nextHistoryAction(
  currentHash: string,
  nextHash: string,
): PanelOpenAction {
  if (currentHash === nextHash) return "none";
  return isPanelHash(currentHash) ? "replace" : "push";
}

/** What to do with history when the open panel closes. */
export function closeHistoryAction(
  currentHash: string,
  pushedByPanel: boolean,
  userClose: boolean,
): PanelCloseAction {
  if (!isPanelHash(currentHash)) return "none";
  return pushedByPanel && userClose ? "back" : "replace";
}

/**
 * Decode a hash value. A malformed value (such as `100%`) is logged and
 * treated as no selection, so a bad link cannot break the page.
 */
export function decodePanelValue(raw: string): string | null {
  try {
    return decodeURIComponent(raw);
  } catch (error) {
    if (!(error instanceof URIError)) throw error;
    // Renders read the hash often; report each bad value once.
    if (!reportedMalformed.has(raw)) {
      reportedMalformed.add(raw);
      console.error(`Ignoring malformed panel link value "${raw}":`, error);
    }
    return null;
  }
}
const reportedMalformed = new Set<string>();

/** Read the panel value for `prefix` from a hash, or null. */
export function panelHashValue(hash: string, prefix: string): string | null {
  const start = `#${prefix}=`;
  if (!hash.startsWith(start)) return null;
  return decodePanelValue(hash.slice(start.length));
}

/**
 * Split a panel value `name@year` into its name and year. A value without
 * `@year`, or with a year that is not a 4-digit number, has no year.
 */
export function splitPanelYear(link: string): { value: string; year?: number } {
  const match = /^(.*)@(\d{4})$/.exec(link);
  return match ? { value: match[1], year: Number(match[2]) } : { value: link };
}
