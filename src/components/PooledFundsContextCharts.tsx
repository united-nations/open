"use client";

import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { CEB_FUND_TYPES } from "@/lib/pooledFunds";
import type { PooledFundsOverviewData } from "@/types";

/** Revenue that UN organizations report from three kinds of funds. */
export function CebFundRevenueChart({
  data,
}: {
  data: PooledFundsOverviewData;
}) {
  return (
    <FinancingInstrumentChart
      data={data.ceb.map((row) => ({
        year: String(row.year),
        interAgencyPooled: row.interAgencyPooled,
        singleAgencyThematic: row.singleAgencyThematic,
        globalVertical: row.globalVertical,
      }))}
      series={[...CEB_FUND_TYPES]}
      filterable
      height={260}
      accessibleTableLabel="UN organization revenue from pooled, thematic and global vertical funds"
    />
  );
}
