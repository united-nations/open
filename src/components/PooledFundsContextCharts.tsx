"use client";

import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { SHARED_FUND_COLOR } from "@/lib/pooledFundsOverlap";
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

export const CEB_FUND_TYPES = [
  {
    key: "interAgencyPooled",
    label: "UN inter-agency pooled funds",
    color: "#009edb",
    tooltip:
      "Funds that combine contributions for several UN organizations, such as the funds of the MPTF Office and OCHA. CEB code R03A.",
  },
  {
    key: "singleAgencyThematic",
    label: "Single-agency thematic funds",
    color: "#2d6a7e",
    tooltip:
      "Flexible funds of one UN organization for a broad theme, such as UNICEF Humanitarian Action or UNFPA Supplies. CEB code R03B.",
  },
  {
    key: "globalVertical",
    label: "Global vertical funds",
    color: "#72bf44",
    tooltip:
      "Large international funds outside the UN for one issue, such as Gavi, the Global Fund, the Global Environment Facility, the Green Climate Fund and the Global Partnership for Education. CEB code R03C.",
  },
] as const;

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
