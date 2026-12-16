import { fiscalYearFromEnd } from "@/lib/fiscalYears";

/** What an overview amount measures (`amountBasis` of the overview export). */
export const AMOUNT_BASES = {
  converted_expenditure: "expenditure",
  estimate: "expenditure",
  financial_statement_expenses: "expenditure",
  budget_document_expenditure: "expenditure",
  performance_report_expenditure: "expenditure",
  approved_budget: "approved budget",
  preliminary_expenditure: "preliminary expenditure",
  unreconciled_expenditure:
    "expenditure not equal to the cited budget document",
} as const;

export type AmountMeasure = (typeof AMOUNT_BASES)[keyof typeof AMOUNT_BASES];

export interface BasisRecord {
  year?: number;
  funding_source: string;
  financial_year?: string;
  amountBasis?: string;
}

/**
 * The measure of one overview record. Exports without `amountBasis` (before
 * the S-04 change) hold 2025 peacekeeping apportionments in the
 * other-assessed rows: those count as approved budgets.
 */
export function recordMeasure(record: BasisRecord): AmountMeasure {
  if (record.amountBasis !== undefined) {
    const measure =
      AMOUNT_BASES[record.amountBasis as keyof typeof AMOUNT_BASES];
    if (!measure) throw new Error(`Unknown amountBasis ${record.amountBasis}`);
    return measure;
  }
  return record.year === 2025 && record.funding_source === "other_assessed"
    ? "approved budget"
    : "expenditure";
}

/**
 * The July–June period of a peacekeeping entity in an overview year: the
 * cycle that ends in that year. A record that prints a July–June label must
 * agree with it.
 */
export function peacekeepingPeriod(
  year: number,
  records: readonly BasisRecord[],
): string {
  const cycle = fiscalYearFromEnd(year);
  for (const record of records) {
    const printed = record.financial_year;
    if (printed && /^\d{4}\/\d{2}$/.test(printed) && printed !== cycle.label)
      throw new Error(`Peacekeeping period ${printed} in overview ${year}`);
  }
  return `${cycle.label} (July ${cycle.start} to June ${cycle.end})`;
}

/**
 * "expenditure", "approved budget" or "expenditure and approved budget" for
 * a set of records (one entity or one map).
 */
export function recordsMeasure(records: readonly BasisRecord[]): string {
  const measures = new Set(records.map(recordMeasure));
  if (measures.size === 0) return "expenditure";
  return [...measures].sort().join(" and ");
}
