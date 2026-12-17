import type { OchaIndex, OchaMetric } from "@/types/ocha";
import type { PooledFundsIndex } from "@/types";
import { POOLED_FUNDS_PAGE_METRICS } from "@/lib/pooledFunds";

/** Outline of funds both portfolios report; no category fill uses it. */
export const SHARED_FUND_COLOR = "#1f2937";

/** Leaf style for a fund that both portfolios report. */
export const SHARED_FUND_BORDER = {
  borderColor: SHARED_FUND_COLOR,
  borderWidth: 3,
} as const;

/** Plot height of the largest total in the pooled funds section; all others scale to it. */
export const POOLED_FUNDS_MAX_PLOT_HEIGHT = 520;

/** Smallest tile area: a very small filtered total is drawn a little too large, but stays visible. */
const MIN_AREA_HEIGHT = 24;

/** Sum of positive amounts: the extent of a stacked chart or a treemap. */
function positiveSum(values: readonly (number | null | undefined)[]) {
  return values.reduce<number>(
    (sum, value) => sum + Math.max(value ?? 0, 0),
    0,
  );
}

/**
 * The fixed scale of the pooled funds section: the largest annual total of
 * any measure that the page shows in either portfolio, the most treemap rows, and the matching
 * trend-axis maximum. It depends on the data only, not on any control.
 */
export function fixedPooledFundsScale(mptf: PooledFundsIndex, ocha: OchaIndex) {
  const ochaMetrics: OchaMetric[] = ["paid", "allocations"];
  const totals = [
    ...mptf.annual.flatMap((row) =>
      POOLED_FUNDS_PAGE_METRICS.map((metric) =>
        positiveSum(Object.values(row.funds).map((fund) => fund[metric])),
      ),
    ),
    ...ocha.annual.flatMap((row) =>
      ochaMetrics.map((metric) =>
        positiveSum(Object.values(row.funds).map((fund) => fund[metric])),
      ),
    ),
  ];
  const maxTotal = Math.max(...totals);
  if (!(maxTotal > 0))
    throw new Error("Pooled fund data has no positive totals");
  const maxRows = Math.max(
    new Set(
      mptf.annual.flatMap((row) =>
        Object.values(row.funds).map(
          (fund) => fund.category ?? "Not specified",
        ),
      ),
    ).size,
    new Set(Object.values(ocha.funds).map((fund) => fund.type)).size,
  );
  return { maxTotal, maxRows, trendMax: maxTotal };
}

/**
 * Plot height on the fixed scale. The largest total with the most row bands
 * fills `maxHeight`; tile areas of every other plot of the same width are in
 * proportion to their totals. Each row adds a label band on top.
 */
export function fixedScalePlotHeight(
  total: number,
  rows: number,
  {
    maxTotal,
    maxRows,
    maxHeight,
    band,
  }: { maxTotal: number; maxRows: number; maxHeight: number; band: number },
): number {
  const pixelsPerUnit = (maxHeight - maxRows * band) / maxTotal;
  return (
    rows * band + Math.max(Math.max(total, 0) * pixelsPerUnit, MIN_AREA_HEIGHT)
  );
}
