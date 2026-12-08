import type { OchaMetric } from "@/types/ocha";
import type { PooledFundMetric } from "@/types";

/** Outline of funds both portfolios report; no category fill uses it. */
export const SHARED_FUND_COLOR = "#1f2937";

/** Leaf style for a fund that both portfolios report. */
export const SHARED_FUND_BORDER = {
  borderColor: SHARED_FUND_COLOR,
  borderWidth: 3,
} as const;

export type PooledFundsFlow = "in" | "out";

/**
 * The measure each portfolio shows for a flow. Money paid in: cash paid into
 * the funds; both sources count paid cash, without pledges. Transfers and
 * allocations: MPTF Office transfers are cash, OCHA allocations are approvals.
 * MPTF expenditure is what recipients spent, so it stays in the fund panel.
 */
export const POOLED_FUNDS_FLOWS: Record<
  PooledFundsFlow,
  {
    label: string;
    description: string;
    mptf: PooledFundMetric;
    ocha: OchaMetric;
    /** The two measures compare year by year, so the charts share a scale. */
    comparable: boolean;
  }
> = {
  in: {
    label: "Money paid in",
    description:
      "Cash that contributors paid into the funds. Pledges are excluded. The MPTF Office counts a deposit in the year it arrives and excludes deposits from feeder funds. OCHA counts a contribution in its fiscal year.",
    mptf: "deposits",
    ocha: "paid",
    comparable: true,
  },
  out: {
    label: "Transfers and allocations",
    description:
      "The MPTF Office reports net cash transfers to organizations. OCHA reports approved allocations to projects, which it pays in instalments. These are different measures.",
    mptf: "netTransfers",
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
