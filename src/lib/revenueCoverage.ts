import coverage from "../../public/data/revenue-coverage.json";

interface RevenueCoverage {
  controls: boolean;
  government: boolean;
  nonGovernment: boolean;
  /** CEB revenue by contributor type is available for the year. */
  contributorTypes: boolean;
  note: string | null;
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
  return true;
}

/** First year of CEB revenue by contributor type, if any. */
export function contributorTypeDetailFrom(): number | undefined {
  const years = Object.entries(coverage as Record<string, RevenueCoverage>)
    .filter(([, value]) => value.contributorTypes)
    .map(([year]) => Number(year));
  return years.length ? Math.min(...years) : undefined;
}
