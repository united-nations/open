import { formatBudget } from "@/lib/entities";
import type { TrustFundStatementReconciliation } from "@/lib/trustFundStatement";

/** Contributor rows, statement adjustments and the printed statement total. */
export function TrustFundStatementLine({
  reconciliation,
}: {
  reconciliation: TrustFundStatementReconciliation;
}) {
  const {
    contributorTotal,
    adjustmentTotal,
    residual,
    statementTotal,
    adjustments,
  } = reconciliation;
  if (!reconciliation.balanced)
    return (
      <p role="alert" className="mt-2 text-sm text-red-700">
        Contributor rows ({formatBudget(contributorTotal)}), statement
        adjustments ({formatBudget(adjustmentTotal)}) and the unallocated amount
        ({formatBudget(residual)}) do not add up to the statement total (
        {formatBudget(statementTotal)}).
      </p>
    );
  if (!adjustments.length) return null;
  return (
    <details className="mt-2 text-sm text-gray-600">
      <summary className="w-fit cursor-pointer">
        Contributor rows {formatBudget(contributorTotal)} + adjustments and
        transfers {formatBudget(adjustmentTotal)} ({adjustments.length} rows)
        {residual !== 0 &&
          ` + not allocated to a contributor ${formatBudget(residual)}`}{" "}
        = revenue in the statement {formatBudget(statementTotal)}.
      </summary>
      <ul className="mt-2 max-w-xl space-y-1">
        {adjustments.map((row, index) => (
          <li
            key={`${row.label}-${index}`}
            className="flex justify-between gap-4 border-b border-gray-100 pb-1"
          >
            <span className="min-w-0 truncate" title={row.label}>
              {row.label}
            </span>
            <span className="shrink-0 tabular-nums">
              {formatBudget(row.amount)}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
