"use client";

import { ChartHeading } from "@/components/ContentHeading";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { CEB_FUND_TYPES } from "@/lib/pooledFunds";
import type { PooledFundsOverviewData } from "@/types";

const ONLY_COLOR = "#009edb";
const SHARED_COLOR = "#9ca3af";

export type PooledFundsOverlapRow = {
  year: number;
  /** Each source's own amounts; null where the source has no year. */
  mptfDeposits: number | null;
  mptfShared: number | null;
  ochaPaid: number | null;
  ochaShared: number | null;
};

function minus(total: number | null, part: number | null) {
  return total == null || part == null ? null : total - part;
}

/**
 * Money paid in, per source, split into the six shared funds and the rest.
 * Two charts with one scale: the shared part is in both, so never stack them.
 */
export function PooledFundsOverlapCharts({
  rows,
}: {
  rows: readonly PooledFundsOverlapRow[];
}) {
  const yAxisMax = Math.max(
    ...rows.flatMap((row) => [row.mptfDeposits ?? 0, row.ochaPaid ?? 0]),
  );
  const sharedSeries = {
    key: "shared",
    label: "Six shared funds",
    color: SHARED_COLOR,
    tooltip:
      "Afghanistan, Central African Republic, Democratic Republic of the Congo, Somalia, South Sudan and Sudan: OCHA country-based pooled funds that the MPTF Office administered until 2023. Each chart shows the amount that its own source reports.",
  };
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3">
        <ChartHeading as="h3">MPTF Office deposits</ChartHeading>
        <FinancingInstrumentChart
          data={rows.map((row) => ({
            year: String(row.year),
            only: minus(row.mptfDeposits, row.mptfShared),
            shared: row.mptfShared,
          }))}
          series={[
            {
              key: "only",
              label: "Other MPTF Office funds",
              color: ONLY_COLOR,
            },
            sharedSeries,
          ]}
          yAxisMax={yAxisMax}
          height={240}
          accessibleTableLabel="MPTF Office deposits, with the six funds that OCHA also reports"
        />
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <ChartHeading as="h3">OCHA paid contributions</ChartHeading>
        <FinancingInstrumentChart
          data={rows.map((row) => ({
            year: String(row.year),
            only: minus(row.ochaPaid, row.ochaShared),
            shared: row.ochaShared,
          }))}
          series={[
            { key: "only", label: "Other OCHA funds", color: ONLY_COLOR },
            sharedSeries,
          ]}
          yAxisMax={yAxisMax}
          height={240}
          accessibleTableLabel="OCHA paid contributions, with the six funds that the MPTF Office also reports"
        />
      </section>
    </div>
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
