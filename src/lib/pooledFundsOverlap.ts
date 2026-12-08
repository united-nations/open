import type { OchaMetric } from "@/types/ocha";
import type { PooledFundMetric } from "@/types";

/** Colour that marks funds both portfolios report. */
export const SHARED_FUND_COLOR = "#6856a0";

/** Leaf style for a fund that both portfolios report. */
export const SHARED_FUND_BORDER = {
  borderColor: SHARED_FUND_COLOR,
  borderWidth: 3,
} as const;

export type PooledFundsFlow = "in" | "out";

/**
 * The measure each portfolio shows for a flow. Money in: cash paid into the
 * funds; both sources count paid cash, without pledges. Money out: what leaves
 * the funds; MPTF Office transfers are cash, OCHA allocations are approvals.
 */
export const POOLED_FUNDS_FLOWS: Record<
  PooledFundsFlow,
  {
    label: string;
    description: string;
    mptf: readonly PooledFundMetric[];
    ocha: OchaMetric;
    /** The two measures compare year by year, so the charts share a scale. */
    comparable: boolean;
  }
> = {
  in: {
    label: "Money in",
    description:
      "Cash that contributors paid into the funds during the year. Pledges are excluded on both sides.",
    mptf: ["deposits"],
    ocha: "paid",
    comparable: true,
  },
  out: {
    label: "Money out",
    description:
      "What the funds pass on. The MPTF Office reports cash transfers to organizations; OCHA reports approved project allocations, which it pays in instalments. The two compare only over several years, so each chart has its own scale.",
    mptf: ["netTransfers", "expenditure"],
    ocha: "allocations",
    comparable: false,
  },
};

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
