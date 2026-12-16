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
  /** Set by the overview export for a reviewed converted amount. */
  amountBasis?: string;
  /** The document that prints the amount, set with amountBasis. */
  basisSource?: string;
}

/** A programme budget document symbol, e.g. "A/79/6" or "A/79/6 (Sect. 13)". */
const BUDGET_DOCUMENT = /^A\/(\d+)\/6\b/;

/**
 * The budget edition that reports actual expenditure for a year: two years
 * later (2024 expenditure is in A/80/6, the budget for 2026). An earlier
 * edition can give only an estimate for that year.
 */
function isEarlierEdition(reference: string, year: number | undefined) {
  const session = reference.match(BUDGET_DOCUMENT)?.[1];
  if (!session) return false;
  return year === undefined || Number(session) < year - 1944;
}

/**
 * True for an amount that the overview takes from a budget document in Swiss
 * francs, divided by the rate that the budget document applies to the same year's
 * expenditure: ITC's extrabudgetary amount
 * from 2021 (python/secretariat_ledger.py labels it amountBasis
 * "converted_expenditure" with its source). Without a label, an ITC
 * extrabudgetary record that cites an earlier budget edition counts too.
 */
export function isConvertedAmount(record: AmountRecord): boolean {
  if (record.amountBasis !== undefined)
    return record.amountBasis === "converted_expenditure";
  return (
    record.code === "ITC" &&
    record.funding_source === "extrabudgetary" &&
    (isEarlierEdition(record.reference ?? "", record.year) ||
      /estimate/i.test(record.reference ?? ""))
  );
}

/**
 * The converted or estimated part of one entity's records and its source, or
 * null if none. An "estimate" amountBasis counts too (no current record has
 * one), so the panel can call it an estimate.
 */
export function convertedAmount(
  records: readonly AmountRecord[],
  code: string,
): { amount: number; reference: string } | null {
  const estimates = records.filter(
    (record) =>
      record.code === code &&
      (isConvertedAmount(record) || record.amountBasis === "estimate"),
  );
  if (!estimates.length) return null;
  return {
    amount: estimates.reduce((sum, record) => sum + record.amount, 0),
    reference: [
      ...new Set(
        estimates.map((record) => record.basisSource ?? record.reference ?? ""),
      ),
    ]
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
