/**
 * History policy for detail panels stored in the URL hash (`#prefix=value`).
 *
 * - Opening a panel pushes one history entry, so Back closes the panel.
 * - Selecting another item while a panel is open replaces that entry, so Back
 *   still closes the panel instead of stepping through every tile.
 * - A link inside a panel that opens another kind of panel (UNICEF in the
 *   Germany panel) pushes one more entry, so Back returns to the panel that
 *   was left. Each pushed entry counts its depth in the chain.
 * - When the user closes a panel that this page opened, go Back past the
 *   whole chain, so the closed panels do not leave extra entries behind.
 *   Programmatic closes
 *   (year change, view toggle, invalid link) and panels that came from a
 *   shared link (no entry of ours) close by replacing the hash.
 */

/** Key in `history.state` that marks an entry pushed for a panel. */
export const PANEL_HISTORY_KEY = "openPanel";
/** Key in `history.state`: how many panel entries this chain pushed. */
export const PANEL_DEPTH_KEY = "panelDepth";

/** The number of panel entries pushed up to and including this one. */
export function panelEntryDepth(state: unknown): number {
  if (typeof state !== "object" || state === null) return 0;
  const record = state as Record<string, unknown>;
  if (record[PANEL_HISTORY_KEY] !== true) return 0;
  const depth = record[PANEL_DEPTH_KEY];
  return typeof depth === "number" && depth > 0 ? depth : 1;
}

/** `history.state` for a panel entry at `depth` (null for depth 0). */
export function panelEntryState(depth: number): Record<string, unknown> | null {
  return depth > 0
    ? { [PANEL_HISTORY_KEY]: true, [PANEL_DEPTH_KEY]: depth }
    : null;
}

export type PanelOpenAction = "push" | "replace" | "none";
export type PanelCloseAction = "back" | "replace" | "none";

/**
 * `history.state` for a new entry that does not open a panel (for example a
 * year change while a panel is open). It keeps every other key (Next.js keeps
 * its router state there) but not the panel marker: the marker belongs to the
 * entry that opened the panel. With a copied marker, the close button would go
 * Back to the same panel in the previous year, or to the panel before it.
 */
export function withoutPanelMarker(state: unknown): unknown {
  if (typeof state !== "object" || state === null) return state;
  if (
    !Object.hasOwn(state, PANEL_HISTORY_KEY) &&
    !Object.hasOwn(state, PANEL_DEPTH_KEY)
  )
    return state;
  const rest: Record<string, unknown> = { ...state };
  delete rest[PANEL_HISTORY_KEY];
  delete rest[PANEL_DEPTH_KEY];
  return Object.keys(rest).length ? rest : null;
}

/** True for a hash that names a panel, such as `#entity=WFP`. */
export function isPanelHash(hash: string): boolean {
  return /^#[A-Za-z][\w-]*=/.test(hash);
}

export function panelHash(type: string, value: string | number): string {
  return `#${type}=${encodeURIComponent(String(value))}`;
}

function panelPrefix(hash: string): string {
  return hash.slice(1, hash.indexOf("="));
}

/**
 * What to do with history when the panel hash changes to `nextHash`.
 * `inPanel`: the change comes from a link inside the open panel.
 */
export function nextHistoryAction(
  currentHash: string,
  nextHash: string,
  inPanel = false,
): PanelOpenAction {
  if (currentHash === nextHash) return "none";
  if (!isPanelHash(currentHash)) return "push";
  // Another kind of panel from inside a panel: Back returns to this panel.
  // Steps within one kind (such as the trust fund hierarchy) replace.
  if (inPanel && panelPrefix(currentHash) !== panelPrefix(nextHash))
    return "push";
  return "replace";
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

/** The DOM a panel focus needs (an Element; plain objects in tests). */
export interface FocusNode<T> {
  readonly parentElement: T | null;
  readonly tagName: string;
}

/**
 * The chart that owns a panel, for panel focus. `anchor` is where the owner
 * renders the panel; `main` is `#main-content`. The page body (PageBody) is
 * the outermost `<section>` between them; the owner is its child that holds
 * the anchor. `path` lists the owner's ancestors from the page body up to
 * `main`: their other children are dimmed. Null when the panel is not inside
 * a page body (for example the panels of PanelHosts).
 */
export function panelFocusPath<T extends FocusNode<T>>(
  anchor: T,
  main: T,
): { owner: T; path: T[] } | null {
  const chain: T[] = [];
  for (let node: T | null = anchor; node !== main; node = node.parentElement) {
    if (node === null) return null;
    chain.push(node);
  }
  const body = chain.findLastIndex(
    (node) => node.tagName.toLowerCase() === "section",
  );
  // The owner must hold the anchor: when the anchor itself is a child of the
  // page body, no chart owns the panel, and nothing is dimmed.
  if (body < 2) return null;
  return { owner: chain[body - 1], path: [...chain.slice(body), main] };
}

/**
 * A panel the reader landed on: its hash was in the URL when the page first
 * loaded, or the site search opened it (markPanelLanding). DetailDrawer gives
 * such a panel focus (see `panelFocus` in config/features.json). Any other
 * panel change, a close, or Back/Forward ends the landing.
 */
let landingKey: string | null = null;

/** The panel prefix and decoded value of a hash, so encodings compare equal. */
function panelKey(hash: string): string | null {
  if (!isPanelHash(hash)) return null;
  const split = hash.indexOf("=");
  const value = decodePanelValue(hash.slice(split + 1));
  return value === null ? null : `${hash.slice(1, split)}=${value}`;
}

if (typeof window !== "undefined") {
  landingKey = panelKey(window.location.hash);
  window.addEventListener("popstate", () => {
    landingKey = null;
  });
}

/** The site search opens the panel `hash` (a landing, not a normal click). */
export function markPanelLanding(hash: string) {
  landingKey = panelKey(hash);
}

/** True when the open panel `hash` is a landing. */
export function isPanelLanding(hash: string): boolean {
  return landingKey !== null && panelKey(hash) === landingKey;
}

export function endPanelLanding() {
  landingKey = null;
}
