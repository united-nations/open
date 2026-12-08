/** Outline of funds both portfolios report; no category fill uses it. */
export const SHARED_FUND_COLOR = "#1f2937";

/** Leaf style for a fund that both portfolios report. */
export const SHARED_FUND_BORDER = {
  borderColor: SHARED_FUND_COLOR,
  borderWidth: 3,
} as const;

/**
 * Plot heights that keep tile areas in proportion across two treemaps of the
 * same width. Each plot also holds one label band per row, so the bands are
 * added on top of the area that the amounts use.
 */
export function proportionalPlotHeights(
  totals: readonly number[],
  rows: readonly number[],
  { max, band }: { max: number; band: number },
): number[] {
  const largest = Math.max(...totals.map((total) => Math.max(total, 0)));
  if (largest <= 0) return totals.map(() => max);
  const index = totals.findIndex((total) => total === largest);
  const pixelsPerUnit = (max - rows[index] * band) / largest;
  return totals.map(
    (total, i) => rows[i] * band + Math.max(total, 0) * pixelsPerUnit,
  );
}
