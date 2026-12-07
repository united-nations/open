"use client";

import { useState } from "react";
import { ChartHeading } from "@/components/ContentHeading";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { HierarchicalSingleSelect } from "@/components/ui/hierarchical-single-select";
import { OCHA_TYPES, OCHA_METRICS, sumOchaAmounts } from "@/lib/ochaFunds";
import type { OchaIndex, OchaMetric } from "@/types/ocha";

export function OchaFundsTrendsChart({
  data,
  metric,
}: {
  data: OchaIndex;
  metric: OchaMetric;
}) {
  const [fundId, setFundId] = useState("all");
  const definition = OCHA_METRICS[metric];
  const types = ["CERF", "CBPF"] as const;
  const labels = new Map(
    Object.values(data.funds).map((fund) => [
      fund.id,
      `${fund.name} (${fund.type})`,
    ]),
  );
  const ids = new Map([...labels].map(([id, label]) => [label, id]));
  const groups = [
    { id: "all", label: "All OCHA funds", children: [], color: "#009edb" },
    ...types.map((type) => ({
      id: `type:${type}`,
      label: OCHA_TYPES[type].label,
      color: OCHA_TYPES[type].color,
      children: Object.values(data.funds)
        .filter((fund) => fund.type === type)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((fund) => labels.get(fund.id)!),
    })),
  ];
  const selectedLabel =
    fundId === "all"
      ? "All OCHA funds"
      : fundId.startsWith("type:")
        ? OCHA_TYPES[fundId.slice(5) as (typeof types)[number]].label
        : data.funds[fundId].name;
  return (
    <div className="mt-12 grid gap-8 lg:grid-cols-2">
      <section className="flex min-w-0 flex-col gap-3">
        <ChartHeading>{definition.label} by fund type over time</ChartHeading>
        <div className="mt-auto">
          <FinancingInstrumentChart
            data={data.annual.map((annual) => ({
              year: String(annual.year),
              ...Object.fromEntries(
                types.map((type) => [
                  type,
                  sumOchaAmounts(
                    Object.entries(annual.funds)
                      .filter(([id]) => data.funds[id].type === type)
                      .map(([, fund]) => fund[metric]),
                  ),
                ]),
              ),
            }))}
            series={types.map((type) => ({
              key: type,
              label: OCHA_TYPES[type].label,
              color: OCHA_TYPES[type].color,
            }))}
            allowNegative
            filterable
            showShareToggle
            height={260}
            accessibleTableLabel={`${definition.label} by OCHA fund type`}
          />
        </div>
      </section>
      <section className="flex min-w-0 flex-col gap-3">
        <ChartHeading>{definition.label} for a fund over time</ChartHeading>
        <div role="group" aria-label="OCHA fund for trends">
          <HierarchicalSingleSelect
            groups={groups}
            selected={labels.get(fundId) ?? fundId}
            onChange={(value) => setFundId(ids.get(value) ?? value)}
            getLabel={() => selectedLabel}
          />
        </div>
        {data.funds[fundId]?.scopeNote && (
          <p className="text-sm text-gray-600">
            {data.funds[fundId].scopeNote}
          </p>
        )}
        <div className="mt-auto">
          <FinancingInstrumentChart
            data={data.annual.map((annual) => ({
              year: String(annual.year),
              amount:
                fundId === "all"
                  ? annual.totals[metric]
                  : fundId.startsWith("type:")
                    ? sumOchaAmounts(
                        Object.entries(annual.funds)
                          .filter(
                            ([id]) => data.funds[id].type === fundId.slice(5),
                          )
                          .map(([, fund]) => fund[metric]),
                      )
                    : (annual.funds[fundId]?.[metric] ?? null),
            }))}
            series={[
              {
                key: "amount",
                label: definition.label,
                color: definition.color,
              },
            ]}
            allowNegative
            showLegend={false}
            height={260}
            accessibleTableLabel={`${definition.label} for ${selectedLabel}`}
          />
        </div>
      </section>
    </div>
  );
}
