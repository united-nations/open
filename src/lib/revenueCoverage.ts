import coverage from "../../public/data/revenue-coverage.json";

interface RevenueCoverage {
  controls: boolean;
  government: boolean;
  nonGovernment: boolean;
  note: string | null;
  /** Member States with no CEB contributor row in a year with government detail. */
  memberStatesWithoutRecords?: string[];
}
export function revenueCoverage(year: number): RevenueCoverage | undefined {
  return (coverage as Record<string, RevenueCoverage>)[String(year)];
}
export function contributorYearAvailable(
  id: string,
  year: number,
  governmentNames: string[],
) {
  const coverage = revenueCoverage(year);
  if (!coverage) return true;
  if (id === "gov" || governmentNames.includes(id)) return coverage.government;
  if (id === "unattributed") return coverage.controls;
  if (id.startsWith("cat:"))
    throw new Error(`Use categoryYearAvailable for category ${id}`);
  return true;
}

export interface CategoryYearPoint {
  total: number | null;
  available?: boolean;
}

/**
 * True when a contributor category has an observation in the year. Category
 * schemes change (one Non-Government category to 2017, finer categories from
 * 2018, Revenue from activities from 2021), so a category outside the year's
 * scheme is unavailable, not 0. An explicit `available` flag or a null total
 * from the export decides; for older exports without them, a category with no
 * observed member contributor in the year is unavailable.
 */
export function categoryYearAvailable(
  id: string,
  row: CategoryYearPoint | undefined,
  members: readonly (CategoryYearPoint | undefined)[],
): boolean {
  if (!row) return false;
  if (row.available !== undefined && typeof row.available !== "boolean")
    throw new Error(`Unknown availability ${String(row.available)} for ${id}`);
  if (row.available === false || row.total === null) return false;
  if (row.available === true) return true;
  const observed = members.some(
    (member) => member !== undefined && member.available !== false,
  );
  if (!observed && row.total !== 0)
    throw new Error(`${id} has a total without an observed contributor`);
  return observed;
}

/** First year of the 2021 category basis: CEB revenue by contributor type. */
export const CONTRIBUTOR_CATEGORY_BREAK_YEAR = 2021;
