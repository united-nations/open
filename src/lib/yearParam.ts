/**
 * The `year` URL key (round-1 plan C8). Writes keep every other key and the
 * hash.
 */
import { withQueryParam } from "@/lib/urlParams";
export const YEAR_PARAM = "year";
/** The year of a page without `?year=`. */
export const DEFAULT_YEAR = 2025;

/** Returns path?search#hash with `year` set; other keys stay. */
export function withYear(href: string, year: number): string {
  return withQueryParam(href, YEAR_PARAM, String(year));
}

/** A link to another page that keeps the current keys and sets `year`. */
export function linkWithYear(
  pathname: string,
  currentSearch: string,
  year: number,
  hash = "",
): string {
  return withYear(`${pathname}${currentSearch}${hash}`, year);
}
