"use client";
import { setGlobalYear, useGlobalYear } from "@/lib/globalYear";

const CALENDAR_YEAR = /^\d{4}$/;

/**
 * Year selection from a trend chart: a click on a year (the x value under the
 * pointer) makes it the page year, as the year selector does. Only for
 * calendar-year charts; cycle labels such as "2024/25" are left alone.
 */
export function useTrendYearSelect(
  enabled: boolean,
  years: readonly (string | number | null)[],
) {
  const globalYear = useGlobalYear();
  const labels = years
    .map((year) => String(year ?? ""))
    .filter((year) => CALENDAR_YEAR.test(year));
  const active = enabled && labels.length > 0;
  const selected =
    active && labels.includes(String(globalYear))
      ? String(globalYear)
      : undefined;
  return {
    selected,
    className: active ? "cursor-pointer" : undefined,
    onClick: active
      ? (state: { activeLabel?: string | number } | null) => {
          const label = String(state?.activeLabel ?? "");
          if (CALENDAR_YEAR.test(label) && label !== selected)
            setGlobalYear(Number(label));
        }
      : undefined,
    hint: (year: string) =>
      active && CALENDAR_YEAR.test(year) && year !== selected
        ? `Click to show ${year} on this page`
        : undefined,
  };
}
