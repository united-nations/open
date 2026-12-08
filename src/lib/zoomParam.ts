/**
 * The `group` URL key: the treemap group a page is zoomed into. Only the row
 * key is kept; merged "Other (n)" levels depend on the screen size and are
 * not written. Writes keep every other key and the hash.
 */
import { withQueryParam } from "@/lib/urlParams";

export const ZOOM_PARAM = "group";
/** GroupedTreemap's key for the merged small rows (OTHER_ROWS_KEY). */
const OTHER_ROWS_KEY = "__other-rows";

/** The zoom path in the search string: one row key, or none. */
export function zoomPathFromSearch(search: string): string[] {
  const value = new URLSearchParams(search).get(ZOOM_PARAM)?.trim();
  return value && value !== OTHER_ROWS_KEY ? [value] : [];
}

/** Returns href with `group` set to the zoomed row, or removed. */
export function withZoomPath(href: string, path: readonly string[]): string {
  const last = path[path.length - 1];
  return withQueryParam(
    href,
    ZOOM_PARAM,
    last && last !== OTHER_ROWS_KEY ? last : null,
  );
}
