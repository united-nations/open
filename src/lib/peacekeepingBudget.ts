export type PeacekeepingMetric = "expenditure" | "approved" | "proposed";
export const PEACEKEEPING_ASSESSMENT_COLOR = "var(--color-un-blue-shade)";
export const PEACEKEEPING_METRICS = {
  expenditure: "Expenditure",
  approved: "Approved budget",
  proposed: "Proposed budget",
} as const;

export const PEACEKEEPING_SIDEBAR_HASH = "pko-mission";

/** "1 July 2024 to 30 June 2025" for the calendar year 2025. */
export function peacekeepingPeriod(calendarYear: number): string {
  return `1 July ${calendarYear - 1} to 30 June ${calendarYear}`;
}

/**
 * Years of the Secretariat overview whose peacekeeping figures are approved
 * budget allocations (apportionments), not expenditure
 * (content/notes/budget/overview-2025-apportionments.md). The overview year
 * is the calendar year in which the July–June period ends.
 */
const OVERVIEW_PEACEKEEPING_APPROVED_YEARS: readonly number[] = [2025];

/** The note on the peacekeeping basis of an overview year, or null. */
export function overviewPeacekeepingNote(year: number): string | null {
  return OVERVIEW_PEACEKEEPING_APPROVED_YEARS.includes(year)
    ? `Peacekeeping figures for ${year} (${peacekeepingPeriod(year)}) are approved budget allocations (apportionments), not expenditure.`
    : null;
}
