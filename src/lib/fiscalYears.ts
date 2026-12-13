/**
 * Peacekeeping fiscal years run from 1 July to 30 June. The data files use two
 * different year keys for the same cycle, and the keys stay as they are:
 *
 * - "start": budget-pko-*, budget-pko-{approved,proposed,expenditure}-* and
 *   peacekeeping-contributors-* are keyed by the year in which the cycle
 *   starts (budget-pko-expenditure-2024.json = 2024/25).
 * - "end": budget-audited-pko-* is keyed by the year in which the cycle ends
 *   (budget-audited-pko-2024.json = 2023/24). CEB uses the same rule: CEB
 *   "2024" for UN-DPO is 1 July 2023 – 30 June 2024.
 *
 * Every PKO meta block carries `fiscalYearEnd` (`fiscal_year_end` in the
 * snake_case peacekeeping-contributors files). Join PKO data with CEB data or
 * with calendar-year data on that value, never on the file key.
 */

export type PkoYearKeyConvention = "start" | "end";

export const PKO_YEAR_KEY_CONVENTION = {
  "budget-pko": "start",
  "budget-pko-approved": "start",
  "budget-pko-proposed": "start",
  "budget-pko-expenditure": "start",
  "peacekeeping-contributors": "start",
  "budget-audited-pko": "end",
} as const satisfies Record<string, PkoYearKeyConvention>;

export type PkoDataset = keyof typeof PKO_YEAR_KEY_CONVENTION;

export interface FiscalYear {
  /** Calendar year of 1 July, when the cycle starts. */
  start: number;
  /** Calendar year of 30 June, when the cycle ends. CEB uses this year. */
  end: number;
  /** Display label, for example "2024/25". */
  label: string;
}

export function fiscalYearFromEnd(end: number): FiscalYear {
  if (!Number.isInteger(end)) throw new Error(`Invalid fiscal year end ${end}`);
  return {
    start: end - 1,
    end,
    label: `${end - 1}/${String(end).slice(-2)}`,
  };
}

/** The fiscal year that a PKO dataset file key stands for. */
export function pkoFiscalYear(dataset: PkoDataset, key: number): FiscalYear {
  return fiscalYearFromEnd(
    PKO_YEAR_KEY_CONVENTION[dataset] === "start" ? key + 1 : key,
  );
}

/** The file key of a PKO dataset for a fiscal year, given by its end year. */
export function pkoFileKey(dataset: PkoDataset, fiscalYearEnd: number) {
  return PKO_YEAR_KEY_CONVENTION[dataset] === "start"
    ? fiscalYearEnd - 1
    : fiscalYearEnd;
}

/**
 * Parse "2024/25" or "2024/2025". Throws on any other form, and when the two
 * years are not consecutive.
 */
export function parseFiscalYearLabel(label: string): FiscalYear {
  const match = /^(\d{4})\/(\d{2}|\d{4})$/.exec(label);
  if (!match) throw new Error(`Invalid fiscal year label "${label}"`);
  const start = Number(match[1]);
  const end = fiscalYearFromEnd(start + 1);
  if (!String(end.end).endsWith(match[2]))
    throw new Error(`Fiscal year label "${label}" is not one July-June cycle`);
  return end;
}

/** Key of a peacekeeping dataset (first year of the cycle) for a calendar year. */
export function peacekeepingKey(calendarYear: number): number {
  return calendarYear - 1;
}

/** Calendar year (the year the cycle ends) for a peacekeeping dataset key. */
export function peacekeepingCalendarYear(key: number): number {
  return key + 1;
}

/** "2024/25" for the calendar year 2025. */
export function cycleLabel(calendarYear: number): string {
  return `${calendarYear - 1}/${String(calendarYear).slice(2)}`;
}

/** "Jul 2024 – Jun 2025" for the calendar year 2025. */
export function cycleMonths(calendarYear: number): string {
  return `Jul ${calendarYear - 1} – Jun ${calendarYear}`;
}
