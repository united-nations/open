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
