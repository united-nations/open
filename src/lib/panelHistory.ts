/**
 * History policy for detail panels stored in the URL hash (`#prefix=value`).
 *
 * - Opening a panel pushes one history entry, so Back closes the panel.
 * - Selecting another item while a panel is open replaces that entry, so Back
 *   still closes the panel instead of stepping through every tile.
 * - Closing a panel that this page opened goes Back, so the closed panel does
 *   not leave an extra entry behind. A panel that came from a shared link (no
 *   entry of ours) closes by replacing the hash.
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
): PanelCloseAction {
  if (!isPanelHash(currentHash)) return "none";
  return pushedByPanel ? "back" : "replace";
}

/** Read the panel value for `prefix` from a hash, or null. */
export function panelHashValue(hash: string, prefix: string): string | null {
  const start = `#${prefix}=`;
  if (!hash.startsWith(start)) return null;
  return decodeURIComponent(hash.slice(start.length));
}
