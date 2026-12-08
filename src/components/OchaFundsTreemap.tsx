"use client";

import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { FinancialFlowColumnSelect } from "@/components/FinancialFlowColumnSelect";
import {
  SYSTEM_TREEMAP_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { formatPooledAmount } from "@/lib/pooledFunds";
import { OCHA_TYPES, OCHA_METRICS, sumOchaAmounts } from "@/lib/ochaFunds";
import type { OchaAnnual, OchaIndex, OchaMetric } from "@/types/ocha";

export function OchaFundsTreemap({
  data,
  annual,
  metric,
  fundType,
  onFundType,
  onFund,
}: {
  data: OchaIndex;
  annual: OchaAnnual;
  metric: OchaMetric;
  fundType: string;
  onFundType: (value: string) => void;
  onFund: (id: string) => void;
}) {
  const definition = OCHA_METRICS[metric];
  const matching = Object.entries(annual.funds)
    .map(([id, amounts]) => ({ ...data.funds[id], ...amounts }))
    .filter((fund) => fundType === "all" || fund.type === fundType);
  return (
    <GroupedTreemap
      className="[&>div:nth-child(2)]:flow-root"
      controlsClassName="self-start"
      rows={(["CERF", "CBPF"] as const).map((type) => ({
        key: type,
        label: OCHA_TYPES[type].label,
        color: OCHA_TYPES[type].color,
        leaves: matching
          .filter((fund) => fund.type === type && (fund[metric] ?? 0) > 0)
          .sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0))
          .map((fund) => ({
            key: fund.id,
            label: fund.name,
            value: fund[metric]!,
            color: OCHA_TYPES[type].color,
            onActivate: () => onFund(fund.id),
          })),
      }))}
      additionalListItems={matching
        .filter((fund) => fund[metric] == null || fund[metric]! <= 0)
        .map((fund) => ({
          id: fund.id,
          label: fund.name,
          value: formatPooledAmount(fund[metric]),
          amount: fund[metric] ?? 0,
          group: { key: fund.type, label: OCHA_TYPES[fund.type].label },
          description: OCHA_TYPES[fund.type].label,
          onOpen: () => onFund(fund.id),
        }))}
      showRowLabels
      showLeafValues
      plotClassName={SYSTEM_TREEMAP_HEIGHT_CLASS}
      rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
      totalLabel={definition.label}
      summaries={[
        {
          key: "total",
          label: definition.label,
          value: formatPooledAmount(
            sumOchaAmounts(matching.map((fund) => fund[metric])),
          ),
        },
      ]}
      formatValue={formatPooledAmount}
      formatAccessibleValue={formatPooledAmount}
      searchAccessory={
        <FinancialFlowColumnSelect
          label="OCHA fund type"
          value={fundType}
          onChange={onFundType}
          compact
          options={[
            { value: "all", label: "All fund types" },
            { value: "CERF", label: "CERF" },
            { value: "CBPF", label: "Country-based and regional funds" },
          ]}
        />
      }
      renderTooltip={({ row, leaf }) => (
        <FinancialTooltip
          title={leaf.label}
          parents={[{ label: row.label, color: row.color }]}
          total={{
            label: definition.label,
            value: formatPooledAmount(leaf.value),
          }}
          actionHint="Click to explore details"
        />
      )}
      emptyContent="No positive reported amounts match these filters. Use List to inspect other observations."
    />
  );
}
