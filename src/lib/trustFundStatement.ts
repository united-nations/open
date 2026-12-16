import type { TrustFundContributorsData } from "@/types";

export interface TrustFundStatementReconciliation {
  contributorTotal: number;
  adjustmentTotal: number;
  /** Statement amount not allocated to a contributor row (signed). */
  residual: number;
  statementTotal: number;
  adjustments: { label: string; amount: number }[];
  /** Contributor rows + adjustments = statement total, within $1. */
  balanced: boolean;
}

/**
 * Contributor rows plus the statement's adjustments and transfers (present
 * value adjustments, transfers from and to other funds) and any amount not
 * allocated to a contributor give the revenue total printed in the statement.
 */
export function trustFundStatementReconciliation(
  data: TrustFundContributorsData,
): TrustFundStatementReconciliation {
  const adjustments = (data.adjustments ?? []).map((row) => ({
    label: row.label,
    amount: row.amount_usd,
  }));
  const listed = adjustments.reduce((sum, row) => sum + row.amount, 0);
  const {
    contributor_total_usd,
    adjustment_total_usd,
    unallocated_residual_usd,
    statement_total_usd,
  } = data.meta;
  return {
    contributorTotal: contributor_total_usd,
    adjustmentTotal: adjustment_total_usd,
    residual: unallocated_residual_usd,
    statementTotal: statement_total_usd,
    adjustments,
    balanced:
      Math.abs(listed - adjustment_total_usd) < 1 &&
      Math.abs(
        contributor_total_usd +
          adjustment_total_usd +
          unallocated_residual_usd -
          statement_total_usd,
      ) < 1,
  };
}

export interface FundStatementLine {
  /** Contributions and transfers printed in the statement for the fund. */
  statement: number;
  /** Sum of the contributor rows for the fund. */
  rows: number;
  /** Rows minus statement (signed); not itemized in the source data. */
  difference: number;
}

/**
 * Statement amounts for one fund (one or more fund codes) against its
 * contributor rows. Null when the statement has no row for the codes.
 */
export function fundStatementLine(
  data: TrustFundContributorsData,
  codes: ReadonlySet<string>,
): FundStatementLine | null {
  const statementRows = (data.reconciliation ?? []).filter((row) =>
    codes.has(row.fund_code),
  );
  if (!statementRows.length) return null;
  const statement = statementRows.reduce(
    (sum, row) => sum + row.statement_amount_usd,
    0,
  );
  const rows = data.contributors.reduce(
    (sum, contributor) =>
      sum +
      contributor.destinations
        .filter(
          (destination) =>
            destination.fund_code !== null && codes.has(destination.fund_code),
        )
        .reduce((total, destination) => total + destination.amount_usd, 0),
    0,
  );
  return { statement, rows, difference: rows - statement };
}
