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
 * francs, converted at the budget exchange rate. Today this is ITC's 2024
 * extrabudgetary amount: the 2024 expenditure in A/80/6 (Sect. 13), table
 * 13.4 (SwF 102,991.9 thousand at SwF 0.8220 = $1). The export labels it
 * amountBasis "converted_expenditure" with that source
 * (python/secretariat_ledger.py). Without a label, an ITC extrabudgetary
 * record that cites an earlier budget edition counts too.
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
    reference: [
      ...new Set(
        estimates.map((record) => record.basisSource ?? record.reference ?? ""),
      ),
    ]
      .filter(Boolean)
      .join(", "),
  };
}

/**
 * Why an entity's Expenditure (overview) and Budget report totals differ,
 * where one cause is known (reconciliation for 2024, section 7.2).
 */
const SCOPE_CAUSES: Readonly<Record<string, string>> = {
  OCHA: "The overview includes CERF and the country-based pooled funds. The budget report leaves them out.",
  DCO: "The overview includes the special purpose trust fund for the resident coordinator system. The budget report shows only the regular-budget part.",
  UNEP: "The overview uses UNEP’s own audited financial statements. The budget report uses budget figures, which cover fewer funds.",
  UNODC:
    "The overview uses UNODC’s own audited financial statements. The budget report uses budget figures.",
  "UN-Habitat":
    "The overview uses UN-Habitat’s own audited financial statements. The budget report uses budget figures.",
};

export const DEFAULT_SCOPE_CAUSE =
  "The overview uses the annual report data: budget figures for assessed money and the audited trust-fund accounts for extrabudgetary money. The budget report uses the budget document for all.";

export function scopeCause(code: string): string {
  return SCOPE_CAUSES[code] ?? DEFAULT_SCOPE_CAUSE;
}
