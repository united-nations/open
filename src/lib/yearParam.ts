/**
 * The `year` URL key (round-1 plan C8). Writes keep every other key and the
 * hash.
 */
import { withQueryParam } from "@/lib/urlParams";
export const YEAR_PARAM = "year";

/** The year in the search string if it is one of `years`, else undefined. */
export function yearFromSearch(
  search: string,
  years: readonly number[],
): number | undefined {
  const value = new URLSearchParams(search).get(YEAR_PARAM);
  if (!value || !/^\d{4}$/.test(value)) return undefined;
  const year = Number(value);
  return years.includes(year) ? year : undefined;
}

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
