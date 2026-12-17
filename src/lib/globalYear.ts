/**
 * One year for the whole site (global year plan v4). The year is in the URL
 * as `?year=YYYY`; without it, the year is DEFAULT_YEAR. Budget pages also
 * have `?stage=` (default: expenditure).
 *
 * Peacekeeping data runs from July to June. A calendar year selects the cycle
 * that ends in that year (2025 → 2024/25), as in the Secretary-General's
 * annual report and in CEB. Peacekeeping datasets are keyed by the first
 * year of the cycle, so their key is the calendar year minus one.
 */
import { useSyncExternalStore } from "react";
import { withoutPanelMarker } from "@/lib/panelHistory";
import { DEFAULT_YEAR, YEAR_PARAM } from "@/lib/yearParam";

export { DEFAULT_YEAR };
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

/** The year in a search string; DEFAULT_YEAR when absent or not a year. */
export function yearInSearch(search: string): number {
  const value = new URLSearchParams(search).get(YEAR_PARAM);
  return value && /^\d{4}$/.test(value) ? Number(value) : DEFAULT_YEAR;
}

/** The stage in a search string; DEFAULT_STAGE when absent or unknown. */
export function stageInSearch(search: string): BudgetStage {
  const value = new URLSearchParams(search).get(STAGE_PARAM);
  return BUDGET_STAGES.find((stage) => stage === value) ?? DEFAULT_STAGE;
}

const readYear = () => yearInSearch(window.location.search);
const readStage = () => stageInSearch(window.location.search);

/** The selected calendar year. The static HTML is built with DEFAULT_YEAR. */
export function useGlobalYear(): number {
  return useSyncExternalStore(subscribe, readYear, () => DEFAULT_YEAR);
}

/** The selected budget stage. */
export function useBudgetStage(): BudgetStage {
  return useSyncExternalStore(subscribe, readStage, () => DEFAULT_STAGE);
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
  return useSyncExternalStore(subscribe, readCarried, () => "");
}

/** A year the reader chose: a new history entry. */
export function setGlobalYear(
  year: number,
  history: "push" | "replace" = "push",
) {
  writeParam(YEAR_PARAM, String(year), history);
}

export function setBudgetStage(
  stage: BudgetStage,
  history: "push" | "replace" = "push",
) {
  writeParam(STAGE_PARAM, stage, history);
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
