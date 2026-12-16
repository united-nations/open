export interface NegativeAmountRow {
  label: string;
  amount: number;
}

export interface NegativeAmounts {
  rows: NegativeAmountRow[];
  total: number;
}

/**
 * The items with a negative amount, most negative first. Charts draw only
 * positive tiles; these rows are listed next to the chart so that drawn
 * tiles plus listed negatives equal the signed headline total.
 */
export function negativeAmounts<T>(
  items: readonly T[],
  amount: (item: T) => number,
  label: (item: T) => string,
): NegativeAmounts {
  const rows = items
    .map((item) => ({ label: label(item), amount: amount(item) }))
    .filter((row) => {
      if (!Number.isFinite(row.amount))
        throw new Error(`${row.label}: amount is not a number`);
      return row.amount < 0;
    })
    .sort((a, b) => a.amount - b.amount || a.label.localeCompare(b.label));
  return { rows, total: rows.reduce((sum, row) => sum + row.amount, 0) };
}
