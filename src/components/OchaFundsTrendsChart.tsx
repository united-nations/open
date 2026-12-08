"use client";

import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { OCHA_TYPES, OCHA_METRICS, sumOchaAmounts } from "@/lib/ochaFunds";
import type { OchaIndex, OchaMetric } from "@/types/ocha";

const TYPES = ["CERF", "CBPF"] as const;

/** OCHA amounts by fund type. Fund trends are in the fund panel. */
export function OchaFundsTrendsChart({
  data,
  metric,
  years,
  yAxisMax,
}: {
  data: OchaIndex;
  metric: OchaMetric;
  /** Shared x-axis of the page; years without OCHA data stay unavailable. */
  years: readonly number[];
  /** Shared y-axis maximum when the two portfolios use comparable measures. */
  yAxisMax?: number;
}) {
  const definition = OCHA_METRICS[metric];
  return (
    <FinancingInstrumentChart
      data={years.map((year) => {
        const annual = data.annual.find((row) => row.year === year);
        return {
          year: String(year),
          ...Object.fromEntries(
            TYPES.map((type) => [
              type,
              annual
                ? sumOchaAmounts(
                    Object.entries(annual.funds)
                      .filter(([id]) => data.funds[id].type === type)
                      .map(([, fund]) => fund[metric]),
                  )
                : null,
            ]),
          ),
        };
      })}
      series={TYPES.map((type) => ({
        key: type,
        label: OCHA_TYPES[type].label,
        color: OCHA_TYPES[type].color,
      }))}
      allowNegative
      filterable
      yAxisMax={yAxisMax}
      height={240}
      accessibleTableLabel={`OCHA ${definition.label.toLowerCase()} by fund type`}
    />
  );
}
