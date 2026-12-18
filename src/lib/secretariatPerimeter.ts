/**
 * Lines that tell a reader how one Secretariat overview figure relates to
 * the other sources (design-secretariat-sources §2 F; round-1 plan S4).
 */

/**
 * Overview codes of entities that CEB reports as separate organizations.
 * The Secretariat overview includes them; CEB "UN Secretariat" does not.
 * MICT is the overview code of IRMCT.
 */
export const CEB_SEPARATE_ORGANIZATIONS: ReadonlySet<string> = new Set([
  "UNEP",
  "UNODC",
  "UN-Habitat",
  "ITC",
  "MICT",
]);

export const CEB_SEPARATE_LINE =
  "CEB reports this entity as a separate organization.";

export function cebPerimeterLine(code: string): string | undefined {
  return CEB_SEPARATE_ORGANIZATIONS.has(code) ? CEB_SEPARATE_LINE : undefined;
}

/** The record fields that show where an amount comes from. */
export interface AmountRecord {
  code: string;
  funding_source: string;
  amount: number;
  year?: number;
  /** Financial period as printed, e.g. "2024/25" for peacekeeping. */
  financial_year?: string;
  reference?: string;
  note?: string;
}

/**
 * True for an amount that the overview takes from a budget document in Swiss
 * francs, divided by the rate that the budget document applies to the same
 * year's expenditure: ITC's extrabudgetary amount, in every year
 * (data/secretariat-expenses-reviewed-corrections.json, group itc-chf-rate).
 */
export function isConvertedAmount(record: AmountRecord): boolean {
  return record.code === "ITC" && record.funding_source === "extrabudgetary";
}

/** The converted part of one entity's records and its source, or null if none. */
export function convertedAmount(
  records: readonly AmountRecord[],
  code: string,
): { amount: number; reference: string } | null {
  const estimates = records.filter(
    (record) => record.code === code && isConvertedAmount(record),
  );
  if (!estimates.length) return null;
  return {
    amount: estimates.reduce((sum, record) => sum + record.amount, 0),
    reference: [...new Set(estimates.map((record) => record.reference ?? ""))]
      .filter(Boolean)
      .join(", "),
  };
}

type FundingSourceKey = "regular_budget" | "other_assessed" | "extrabudgetary";

/**
 * Amount per funding source from the entity's cells. A source without a
 * cell is null (not reported), not zero.
 */
export function reportedFundingAmounts(
  cells: readonly { funding_source: FundingSourceKey; amount: number }[],
): Record<FundingSourceKey, number | null> {
  const amounts: Record<FundingSourceKey, number | null> = {
    regular_budget: null,
    other_assessed: null,
    extrabudgetary: null,
  };
  for (const cell of cells) {
    if (!(cell.funding_source in amounts))
      throw new Error(`Unknown funding source: ${cell.funding_source}`);
    if (!Number.isFinite(cell.amount))
      throw new Error(`${cell.funding_source}: amount is not a number`);
    amounts[cell.funding_source] =
      (amounts[cell.funding_source] ?? 0) + cell.amount;
  }
  return amounts;
}
