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
  /** Set by the overview export once it labels estimates (stream S1). */
  amountBasis?: string;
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
 * True for an amount that is a budget estimate, not reported expenditure.
 * Today this is ITC's extrabudgetary amount, which the overview copies from
 * an earlier programme budget (2024: A/79/6, converted from Swiss francs).
 */
export function isBudgetEstimate(record: AmountRecord): boolean {
  if (record.amountBasis !== undefined)
    return record.amountBasis === "budget_estimate";
  return (
    record.code === "ITC" &&
    record.funding_source === "extrabudgetary" &&
    (isEarlierEdition(record.reference ?? "", record.year) ||
      /estimate/i.test(record.reference ?? ""))
  );
}

/** The budget-estimate part of one entity's records, or null if none. */
export function budgetEstimate(
  records: readonly AmountRecord[],
  code: string,
): { amount: number; reference: string } | null {
  const estimates = records.filter(
    (record) => record.code === code && isBudgetEstimate(record),
  );
  if (!estimates.length) return null;
  return {
    amount: estimates.reduce((sum, record) => sum + record.amount, 0),
    reference: [...new Set(estimates.map((record) => record.reference ?? ""))]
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

/**
 * Peacekeeping years run from July to June. The overview and CEB label the
 * year that ends on 30 June with its calendar year: 2024 is 2023/24.
 */
export function peacekeepingYearLabel(year: number): string {
  return `${year - 1}/${String(year % 100).padStart(2, "0")}`;
}
