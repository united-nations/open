import { formatBudget } from "@/lib/entities";
import type { NegativeAmounts } from "@/lib/negativeAmounts";

/**
 * A line under a chart that draws positive tiles only: how many negative
 * amounts are not drawn and their sum, with the list on request.
 */
export function NegativeAmountsNote({
  negatives,
  noun = "items",
}: {
  negatives: NegativeAmounts;
  noun?: string;
}) {
  if (!negatives.rows.length) return null;
  return (
    <details className="mt-2 text-sm text-gray-600">
      <summary className="w-fit cursor-pointer">
        Negative amounts not drawn: {negatives.rows.length} {noun},{" "}
        {formatBudget(negatives.total)}. The total includes them.
      </summary>
      <ul className="mt-2 max-w-xl space-y-1">
        {negatives.rows.map((row, index) => (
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
