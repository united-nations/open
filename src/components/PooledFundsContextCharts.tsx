"use client";

import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { SHARED_FUND_COLOR } from "@/lib/pooledFundsOverlap";
import { CEB_FUND_TYPES } from "@/lib/pooledFunds";
import type { PooledFundsOverviewData } from "@/types";

const OVERLAP_SERIES = [
  {
    key: "mptfOnly",
    label: "MPTF Office only",
    color: "#009edb",
    tooltip:
      "Deposits to MPTF Office funds that OCHA does not report: all funds except six country-based pooled funds.",
  },
  {
    key: "shared",
    label: "Reported by both",
    color: SHARED_FUND_COLOR,
    tooltip:
      "Deposits to six OCHA country-based pooled funds that the MPTF Office administered until 2023: Afghanistan, Central African Republic, Democratic Republic of the Congo, Somalia, South Sudan and Sudan. Both sources report this money.",
  },
  {
    key: "ochaOnly",
    label: "OCHA only",
    color: "#bb663c",
    tooltip:
      "Paid contributions to CERF and to OCHA country-based and regional pooled funds that the MPTF Office does not report.",
  },
];

function minus(total: number | null, part: number | null) {
  return total == null || part == null ? null : total - part;
}

/** Where the two portfolios overlap, by year, for money in. */
export function PooledFundsOverlapChart({
  data,
}: {
  data: PooledFundsOverviewData;
}) {
  return (
    <FinancingInstrumentChart
      data={data.portfolios.map((row) => ({
        year: String(row.year),
        mptfOnly: minus(row.mptfDeposits, row.sharedDeposits),
        shared: row.sharedDeposits,
        ochaOnly: minus(row.ochaPaid, row.sharedDeposits),
      }))}
      series={OVERLAP_SERIES}
      filterable
      height={260}
      accessibleTableLabel="Deposits and paid contributions by portfolio, with the share both sources report"
    />
  );
}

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
