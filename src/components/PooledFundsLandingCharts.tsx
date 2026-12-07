"use client";

import { ChartHeading } from "@/components/ContentHeading";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import type { PooledFundsOverviewData } from "@/types";

const PORTFOLIO_SERIES = [
  {
    key: "mptf",
    label: "MPTF Office funds",
    color: "#009edb",
    tooltip:
      "Deposits to funds and joint programmes administered by the Multi-Partner Trust Fund Office, excluding the shared country-based pooled funds.",
  },
  {
    key: "shared",
    label: "Shared country-based funds",
    color: "#6856a0",
    tooltip:
      "Deposits to six OCHA country-based pooled funds that the MPTF Office administered until 2023. Both sources report these amounts.",
  },
  {
    key: "ocha",
    label: "OCHA funds",
    color: "#bb663c",
    tooltip:
      "Paid contributions to CERF and OCHA country-based and regional pooled funds, excluding the shared amounts. OCHA coverage starts in 2019.",
  },
];

const CEB_SERIES = [
  {
    key: "interAgencyPooled",
    label: "UN inter-agency pooled funds",
    color: "#009edb",
    tooltip:
      "Funds that combine contributions for several UN organizations. A UN administrative agent holds them, and a UN-led body allocates them.",
  },
  {
    key: "singleAgencyThematic",
    label: "Single-agency thematic funds",
    color: "#2d6a7e",
    tooltip:
      "Funds that one UN organization administers and allocates within a broad theme.",
  },
  {
    key: "globalVertical",
    label: "Global vertical funds",
    color: "#72bf44",
    tooltip:
      "Funds outside the UN, such as Gavi, the Global Fund, the Global Environment Facility or the Green Climate Fund.",
  },
] as const;

function minus(total: number | null, part: number | null) {
  return total == null || part == null ? null : total - part;
}

export function PooledFundsLandingCharts({
  data,
}: {
  data: PooledFundsOverviewData;
}) {
  return (
    <div className="mt-12 grid gap-8 lg:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3">
        <ChartHeading>Contributions to the two portfolios</ChartHeading>
        <p className="text-sm text-gray-600">
          MPTF Office deposits and OCHA paid contributions, with the amounts
          that both sources report shown once.
        </p>
        <div className="mt-auto">
          <FinancingInstrumentChart
            data={data.portfolios.map((row) => ({
              year: String(row.year),
              mptf: minus(row.mptfDeposits, row.sharedDeposits),
              shared: row.sharedDeposits,
              ocha: minus(row.ochaPaid, row.sharedDeposits),
            }))}
            series={PORTFOLIO_SERIES}
            filterable
            showTableTotal={false}
            height={260}
            accessibleTableLabel="Contributions to the MPTF Office and OCHA pooled fund portfolios"
          />
        </div>
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <ChartHeading>
          Revenue that UN organizations receive from funds
        </ChartHeading>
        <p className="text-sm text-gray-600">
          Earmarked revenue by fund type, as reported by the receiving
          organizations to the UN System Chief Executives Board (CEB).
        </p>
        <div className="mt-auto">
          <FinancingInstrumentChart
            data={data.ceb.map((row) => ({
              year: String(row.year),
              interAgencyPooled: row.interAgencyPooled,
              singleAgencyThematic: row.singleAgencyThematic,
              globalVertical: row.globalVertical,
            }))}
            series={[...CEB_SERIES]}
            filterable
            height={260}
            accessibleTableLabel="UN organization revenue from pooled, thematic and global vertical funds"
          />
        </div>
      </section>
    </div>
  );
}
