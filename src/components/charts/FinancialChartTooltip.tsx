"use client";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import type { BudgetNodeSource } from "@/types";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { formatBudget } from "@un-eosg/ui/format-budget";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetReferencesFrom } from "@/lib/sources/budgetSrc";
import { seriesAggregate } from "@/lib/sources/seriesSrc";

/** Adapter only: Recharts keeps its own positioning and series selection. */
export function FinancialChartTooltip({
  active,
  label,
  payload,
  formatValue = formatBudget,
  title,
  totalLabel,
  showBars = false,
  sources = [],
  unitLabel,
}: {
  active?: boolean;
  label?: unknown;
  payload?: readonly {
    name?: unknown;
    value?: unknown;
    color?: string;
    dataKey?: unknown;
    formattedValue?: string;
  }[];
  formatValue?: (value: number) => string;
  title?: string;
  totalLabel?: string;
  showBars?: boolean;
  sources?: readonly BudgetNodeSource[];
  unitLabel?: string;
}) {
  if (!active || !payload?.length) return null;
  const entries = payload.filter(
    (entry) => typeof entry.value === "number" && Number.isFinite(entry.value),
  );
  if (entries.length === 0) return null;
  const total = entries.reduce((sum, entry) => sum + Number(entry.value), 0);
  const point =
    typeof label === "string" || typeof label === "number"
      ? String(label)
      : (title ?? "point");
  const seriesFrom = sources.length
    ? budgetReferencesFrom(sources)
    : `chart series at ${point}`;
  const names = entries.map((entry) =>
    String(entry.name ?? entry.dataKey ?? "Amount"),
  );
  return (
    <div className="max-w-sm rounded-md border border-gray-200 bg-white px-3 py-2 shadow-lg">
      {unitLabel && <p className="mb-1 text-xs text-gray-500">{unitLabel}</p>}
      <FinancialTooltip
        title={
          title ??
          (typeof label === "string" || typeof label === "number"
            ? String(label)
            : undefined)
        }
        total={
          totalLabel
            ? {
                label: totalLabel,
                value: (
                  <SrcAggregate
                    id={partsId("series", title, point, ...names)}
                    from={`Sum of ${entries.length} series · ${seriesFrom}`}
                    build={() =>
                      seriesAggregate(
                        `${title ?? totalLabel} · ${point}`,
                        entries.map((entry, index) => ({
                          name: names[index],
                          value: Number(entry.value),
                        })),
                        seriesFrom,
                        formatValue === formatBudget ? "USD" : "count",
                      )
                    }
                  >
                    {formatValue(total)}
                  </SrcAggregate>
                ),
              }
            : undefined
        }
        rows={entries.map((entry) => ({
          label: String(entry.name ?? entry.dataKey ?? "Amount"),
          value: entry.formattedValue ?? formatValue(Number(entry.value)),
          color: entry.color,
          share:
            showBars && total > 0 && Number(entry.value) >= 0
              ? Number(entry.value) / total
              : undefined,
        }))}
      />
      <SourceReferenceLinks references={sources} />
    </div>
  );
}
