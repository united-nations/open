/** Helpers shared by the Secretariat table builders. */
import type { BudgetStage } from "@/lib/globalYear";
import { pageYears, type PageYears } from "@/lib/pageYears";
import { sourcePages } from "@/lib/sourceReferences";
import type { BudgetFundingSource, BudgetNodeSource } from "@/types";

export const FUNDING_SOURCE_LABELS: Record<BudgetFundingSource, string> = {
  regular_budget: "Regular budget",
  other_assessed: "Other assessed",
  extrabudgetary: "Extrabudgetary",
};

export const STAGES: readonly BudgetStage[] = [
  "expenditure",
  "approved",
  "proposed",
];

/** The years that the page shows (src/lib/pageYears.ts). */
export function routeYears(route: string): PageYears {
  const years = pageYears(route);
  if (!years) throw new Error(`pageYears: no years for ${route}`);
  return years;
}

/** The years of one stage on a budget page. */
export function routeStageYears(route: string, stage: BudgetStage): number[] {
  const stages = routeYears(route).stages;
  if (!stages) throw new Error(`pageYears: no stages for ${route}`);
  return stages[stage];
}

/** One PDF page of a reference, or null. Throws if it gives several pages. */
export function singlePage(source: BudgetNodeSource | undefined) {
  if (!source) return null;
  const pages = sourcePages(source);
  if (pages.length > 1)
    throw new Error(
      `Several PDF pages for one figure: ${source.symbol} ${pages.join(", ")}`,
    );
  return pages[0] ?? null;
}

/** All PDF pages of a reference, separated by "; ", or null. */
export function pageList(source: BudgetNodeSource | undefined) {
  const pages = source ? sourcePages(source) : [];
  return pages.length ? pages.join("; ") : null;
}

export const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

/** Throws if two amounts differ by more than the tolerance (USD). */
export function checkControl(
  label: string,
  actual: number,
  expected: number,
  tolerance = 0.5,
) {
  if (!(Math.abs(actual - expected) <= tolerance))
    throw new Error(
      `${label}: rows sum to ${actual}, the control is ${expected} (difference ${actual - expected}, tolerance ${tolerance})`,
    );
}

/** Throws on a value outside a fixed list. */
export function label<K extends string>(
  labels: Readonly<Record<K, string>>,
  key: string,
  what: string,
): string {
  if (!Object.hasOwn(labels, key)) throw new Error(`Unknown ${what}: ${key}`);
  return labels[key as K];
}
