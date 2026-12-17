/** Coverage and total labels for year-based trend charts. 0 counts as data. */

/** Any year row; interfaces without an index signature are accepted too. */
type Row = object;

function valueAt(row: Row | undefined, key: string): unknown {
  return row ? (row as Readonly<Record<string, unknown>>)[key] : undefined;
}

export function isReported(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Years in which at least one of the keys has a reported value. */
export function yearsWithData(
  rows: readonly (Row & { year: string })[],
  keys: readonly string[],
): string[] {
  return rows
    .filter((row) => keys.some((key) => isReported(valueAt(row, key))))
    .map((row) => row.year);
}

/**
 * A reported value whose neighbours are both missing. With connectNulls off,
 * Recharts draws no line or area for such a point, so it needs a dot.
 */
export function isIsolatedPoint(
  rows: readonly Row[],
  index: number,
  key: string,
): boolean {
  return (
    isReported(valueAt(rows[index], key)) &&
    !isReported(valueAt(rows[index - 1], key)) &&
    !isReported(valueAt(rows[index + 1], key))
  );
}

export interface TrendTotalLabelOptions {
  /** Some series are hidden by the legend or by outside controls. */
  selected?: boolean;
  /** At least one drawn series has no value in this year. */
  partial?: boolean;
  /** The series overlap, so their sum is not a consolidated total. */
  unconsolidated?: boolean;
  /** The chart shows shares; the total stays an absolute amount. */
  share?: boolean;
}

export function trendTotalLabel({
  selected = false,
  partial = false,
  unconsolidated = false,
  share = false,
}: TrendTotalLabelOptions): string {
  const words = [
    selected && "selected",
    unconsolidated ? "sum" : "total",
    share && "amount",
  ].filter(Boolean);
  const qualifiers = [
    unconsolidated && "not consolidated",
    partial && "reported series only",
  ].filter(Boolean);
  const label = words.join(" ");
  return (
    label.charAt(0).toUpperCase() +
    label.slice(1) +
    (qualifiers.length ? ` (${qualifiers.join(", ")})` : "")
  );
}

/**
 * True when a series that the data reports in some year is missing in
 * another year: a real gap. A series that the data never reports (other
 * assessed and extrabudgetary in an approved regular-budget file) is not a
 * gap.
 */
export function hasReportingGaps(
  rows: readonly Row[],
  keys: readonly string[],
): boolean {
  const reported = keys.filter((key) =>
    rows.some((row) => isReported(valueAt(row, key))),
  );
  return rows.some((row) =>
    reported.some((key) => !isReported(valueAt(row, key))),
  );
}

/**
 * Shares (percent) of a year's annual total. The total is the sum of the
 * positive values of all keys. Without `omitNegative`, a negative value makes
 * the shares of the year unavailable; with it, a negative value has no share.
 * A missing value of a key in `outside` (a category that the year's
 * classification does not have) is a gap and does not make the year's shares
 * unavailable. Any other missing value does.
 */
export function shareRow(
  row: Row | undefined,
  keys: readonly string[],
  {
    omitNegative = false,
    outside = [],
  }: { omitNegative?: boolean; outside?: readonly string[] } = {},
): Record<string, number | null> {
  const counted = keys.filter(
    (key) => !(outside.includes(key) && !isReported(valueAt(row, key))),
  );
  const values = counted.map((key) => valueAt(row, key));
  const total =
    counted.length > 0 &&
    values.every((value) => isReported(value) && (omitNegative || value >= 0))
      ? (values as number[]).reduce((sum, value) => sum + Math.max(0, value), 0)
      : 0;
  return Object.fromEntries(
    keys.map((key) => {
      const value = valueAt(row, key);
      return [
        key,
        total > 0 && counted.includes(key) && isReported(value)
          ? (Math.max(0, value) / total) * 100
          : null,
      ];
    }),
  );
}
