"use client";

import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import {
  POOLED_FUND_METRICS,
  pooledFundColor,
  sumPooledAmounts,
} from "@/lib/pooledFunds";
import type { PooledFundsIndex, PooledFundMetric } from "@/types";

/** MPTF Office amounts by fund category. Fund trends are in the fund panel. */
export function PooledFundsTrendsChart({
  data,
  metric,
  years,
  yAxisMax,
}: {
  data: PooledFundsIndex;
  metric: PooledFundMetric;
  /** Shared x-axis of the page; years without MPTF data stay unavailable. */
  years: readonly number[];
  /** Shared y-axis maximum when the two portfolios use comparable measures. */
  yAxisMax?: number;
}) {
  const definition = POOLED_FUND_METRICS[metric];
  const categories = [
    ...new Set(
      data.annual.flatMap((annual) =>
        Object.values(annual.funds).map(
          (fund) => fund.category ?? "Not specified",
        ),
      ),
    ),
  ].sort();
  return (
    <FinancingInstrumentChart
      data={years.map((year) => {
        const annual = data.annual.find((row) => row.year === year);
        return {
          year: String(year),
          ...Object.fromEntries(
            categories.map((category) => [
              category,
              annual
                ? sumPooledAmounts(
                    Object.values(annual.funds)
                      .filter(
                        (fund) =>
                          (fund.category ?? "Not specified") === category &&
                          // Refund-only funds have no row in the fund
                          // totals; leaving them out keeps the sum equal to
                          // the Gateway control.
                          fund.inFundTotals !== false,
                      )
                      .map((fund) => fund[metric]),
                  )
                : null,
            ]),
          ),
        };
      })}
      series={categories.map((category) => ({
        key: category,
        label: category,
        color: pooledFundColor(category),
      }))}
      allowNegative
      filterable
      // Transfers and expenditure include transfers between funds, so their
      // category sum is not consolidated. Deposits exclude feeder-fund deposits.
      unconsolidatedTotal={metric !== "deposits"}
      yAxisMax={yAxisMax}
      height={240}
      accessibleTableLabel={`MPTF Office ${definition.label.toLowerCase()} by fund category`}
    />
  );
}
