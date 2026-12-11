"use client";
import { usePathname } from "next/navigation";
import { setGlobalYear, useGlobalYear } from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";

const CALENDAR_YEAR = /^\d{4}$/;
// A July–June cycle such as "2024/25": the page year is the year it ends.
const CYCLE = /^(\d{4})\/(\d{2})$/;

/** The page year of an x value, or null if it is not a year. */
function pageYear(label: string): number | null {
  if (CALENDAR_YEAR.test(label)) return Number(label);
  const cycle = CYCLE.exec(label);
  return cycle ? Number(cycle[1]) + 1 : null;
}

/**
 * Year selection from a trend chart, on pages and in side panels: a click on
 * a year (the x value under the pointer) makes it the page year, as the year
 * selector does. Calendar years and July–June cycles count; other x values
 * and years that the page does not have are left alone.
 */
export function useTrendYearSelect(
  enabled: boolean,
  years: readonly (string | number | null)[],
) {
  const globalYear = useGlobalYear();
  const page = pageYears(usePathname());
  const selectable = (label: string) => {
    const year = pageYear(label);
    return year !== null && (!page || page.years.includes(year)) ? year : null;
  };
  const labels = years
    .map((year) => String(year ?? ""))
    .filter((label) => pageYear(label) !== null);
  const active = enabled && labels.some((label) => selectable(label) !== null);
  const selected = active
    ? labels.find((label) => pageYear(label) === globalYear)
    : undefined;
  return {
    selected,
    className: active ? "cursor-pointer" : undefined,
    onClick: active
      ? (state: { activeLabel?: string | number } | null) => {
          const year = selectable(String(state?.activeLabel ?? ""));
          if (year !== null && year !== globalYear) setGlobalYear(year);
        }
      : undefined,
    hint: (label: string) =>
      active && selectable(label) !== null && label !== selected
        ? `Click to show ${label} on this page`
        : undefined,
  };
}
