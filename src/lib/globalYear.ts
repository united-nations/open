/**
 * One year for the whole site (global year plan v4). The year is in the URL
 * as `?year=YYYY`; without it, a data page opens on its latest year with data
 * (budget pages: the latest year of the default stage), and other pages use
 * DEFAULT_YEAR. Budget pages also have `?stage=` (default: expenditure). When
 * the stage has no figures for the year, the page shows the first stage that
 * has them (expenditure, approved, proposed).
 *
 * Peacekeeping data runs from July to June. A calendar year selects the cycle
 * that ends in that year (2025 → 2024/25), as in the Secretary-General's
 * annual report and in CEB. Peacekeeping datasets are keyed by the first
 * year of the cycle, so their key is the calendar year minus one.
 */
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { withoutPanelMarker } from "@/lib/panelHistory";
import { pageYears } from "@/lib/pageYears";
import { YEAR_PARAM } from "@/lib/yearParam";

export const DEFAULT_YEAR = 2025;
export const STAGE_PARAM = "stage";
export const BUDGET_STAGES = ["expenditure", "approved", "proposed"] as const;
export type BudgetStage = (typeof BUDGET_STAGES)[number];
export const DEFAULT_STAGE: BudgetStage = "expenditure";
export const STAGE_LABELS: Record<BudgetStage, string> = {
  expenditure: "Expenditure",
  approved: "Approved",
  proposed: "Proposed",
};

const CHANGE_EVENT = "globalyearchange";

function subscribe(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

/** The year of a page without `?year=`: its latest year with data. */
export function defaultYearOf(pathname: string): number {
  const page = pageYears(pathname);
  if (!page) return DEFAULT_YEAR;
  const years = page.stages?.[DEFAULT_STAGE] ?? page.years;
  return years.length ? Math.max(...years) : DEFAULT_YEAR;
}

/** The year in a search string; the page's default year when absent or not a year. */
export function yearInSearch(search: string, pathname: string): number {
  const value = new URLSearchParams(search).get(YEAR_PARAM);
  return value && /^\d{4}$/.test(value)
    ? Number(value)
    : defaultYearOf(pathname);
}

/** The stage in a search string; DEFAULT_STAGE when absent or unknown. */
export function stageInSearch(search: string): BudgetStage {
  const value = new URLSearchParams(search).get(STAGE_PARAM);
  return BUDGET_STAGES.find((stage) => stage === value) ?? DEFAULT_STAGE;
}

/**
 * The stage a budget page shows: the requested stage when it has figures for
 * the year, else the first stage that has them. Without figures in any stage
 * (a year the page does not have), the requested stage.
 */
export function effectiveStage(
  pathname: string,
  year: number,
  requested: BudgetStage,
): BudgetStage {
  const stages = pageYears(pathname)?.stages;
  if (!stages || stages[requested].includes(year)) return requested;
  return (
    BUDGET_STAGES.find((stage) => stages[stage].includes(year)) ?? requested
  );
}

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const currentPath = () =>
  window.location.pathname.slice(basePath.length) || "/";
const readYear = () => yearInSearch(window.location.search, currentPath());
const readRequestedStage = () => stageInSearch(window.location.search);

/*
 * A client-side route change renders the new page before Next writes its URL
 * to the history (pushState sends no event). So the default year comes from
 * the pathname that usePathname gives for the render, never from
 * window.location.pathname. The query is read from window.location: it is
 * the same in that render when the link carries the reader's year and stage
 * (YearLink); for other links, the effect below reads it again once the URL
 * is written. useSearchParams would make every year consumer render in the
 * browser only (a Suspense boundary in the static export).
 */
let syncedHref = "";
function useSyncAfterNavigation() {
  useEffect(() => {
    if (window.location.href === syncedHref) return;
    syncedHref = window.location.href;
    window.dispatchEvent(new Event(CHANGE_EVENT));
  });
}

/**
 * The selected calendar year. The static HTML is built with the page's
 * default year.
 */
export function useGlobalYear(): number {
  const pathname = usePathname() ?? "/";
  useSyncAfterNavigation();
  return useSyncExternalStore(
    subscribe,
    () => yearInSearch(window.location.search, pathname),
    () => defaultYearOf(pathname),
  );
}

/** The budget stage the page shows (see effectiveStage). */
export function useBudgetStage(): BudgetStage {
  const pathname = usePathname() ?? "/";
  useSyncAfterNavigation();
  return useSyncExternalStore(
    subscribe,
    () =>
      effectiveStage(
        pathname,
        yearInSearch(window.location.search, pathname),
        readRequestedStage(),
      ),
    () => effectiveStage(pathname, defaultYearOf(pathname), DEFAULT_STAGE),
  );
}

/** The budget stage in the URL (or the default), with or without figures. */
export function useRequestedBudgetStage(): BudgetStage {
  useSyncAfterNavigation();
  return useSyncExternalStore(
    subscribe,
    readRequestedStage,
    () => DEFAULT_STAGE,
  );
}

function writeParam(key: string, value: string, history: "push" | "replace") {
  const url = new URL(window.location.href);
  if (url.searchParams.get(key) === value) return;
  url.searchParams.set(key, value);
  // A new entry is not the entry that opened a panel: drop the panel marker,
  // so the close button closes the panel (replace) and Back undoes the year.
  // A replaced entry keeps its state, marker included.
  if (history === "push")
    window.history.pushState(withoutPanelMarker(window.history.state), "", url);
  else window.history.replaceState(window.history.state, "", url);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function readCarried(): string {
  const current = new URLSearchParams(window.location.search);
  const carried = new URLSearchParams();
  for (const key of [YEAR_PARAM, STAGE_PARAM]) {
    const value = current.get(key);
    if (value !== null) carried.set(key, value);
  }
  const query = carried.toString();
  return query ? `?${query}` : "";
}

/**
 * `?year=…&stage=…` as the reader set them (empty when not set), for links
 * between data pages, so that the year and stage stay when the tab changes.
 */
export function useCarriedQuery(): string {
  useSyncAfterNavigation();
  return useSyncExternalStore(subscribe, readCarried, () => "");
}

/** A year the reader chose: a new history entry. */
export function setGlobalYear(
  year: number,
  history: "push" | "replace" = "push",
) {
  writeParam(YEAR_PARAM, String(year), history);
}

/**
 * A stage the reader chose. When the stage has no figures for the selected
 * year, the year moves to the nearest year that has them (newer on a tie),
 * in the same history entry, so that the choice always shows that stage.
 */
export function setBudgetStage(
  stage: BudgetStage,
  history: "push" | "replace" = "push",
) {
  const years = pageYears(currentPath())?.stages?.[stage];
  writeParam(STAGE_PARAM, stage, history);
  if (years?.length && !years.includes(readYear()))
    writeParam(
      YEAR_PARAM,
      String(nearestYears(years, readYear(), 1)[0]),
      "replace",
    );
}

export {
  cycleLabel,
  cycleMonths,
  peacekeepingCalendarYear,
  peacekeepingKey,
} from "@/lib/fiscalYears";

/** Years with data, nearest to `year` first (newer first on a tie). */
export function nearestYears(
  years: readonly number[],
  year: number,
  count = 2,
): number[] {
  return [...years]
    .sort((a, b) => Math.abs(a - year) - Math.abs(b - year) || b - a)
    .slice(0, count);
}
