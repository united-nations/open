/**
 * The `year` URL key (round-1 plan C8). Writes keep every other key and the
 * hash.
 */
import { withQueryParam } from "@/lib/urlParams";
export const YEAR_PARAM = "year";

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

/**
 * `href` with the carried `?year=…&stage=…` (from useCarriedQuery) set, before
 * any `#` fragment; other keys of `href` stay.
 */
export function withCarried(href: string, carried: string): string {
  let result = href;
  for (const [key, value] of new URLSearchParams(carried))
    result = withQueryParam(result, key, value);
  return result;
}
