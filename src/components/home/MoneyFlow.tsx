"use client";

import { useEffect, useMemo, useState } from "react";
import { PillToggle } from "@/components/look/PillToggle";
import { SystemFlowDiagram } from "@/components/SystemFlowDiagram";
import { useNearViewport } from "@/hooks/useNearViewport";
import { loadStaticData, loadYearData } from "@/lib/data";
import {
  FINANCING_INSTRUMENT_ORDER,
  getFinancingInstrumentColor,
  getFinancingInstrumentLabel,
} from "@/lib/financingInstruments";
import { UN_FUNCTIONS, type FunctionExpenses } from "@/lib/functions";
import { getRegionStyle } from "@/lib/regionGroupings";
import { SDG_COLORS, SDG_SHORT_TITLES } from "@/lib/sdgs";
import { getSystemGroupingStyle } from "@/lib/systemGroupings";
import {
  buildSystemFlows,
  type SpendingDimension,
  type SystemFlowInput,
} from "@/lib/systemFlows";
import type { Entity } from "@/types";

type Right = Extract<SpendingDimension, "function" | "goal" | "region">;

const rightOptions: { value: Right; label: string }[] = [
  { value: "function", label: "Function" },
  { value: "goal", label: "Goal" },
  { value: "region", label: "Region" },
];

/** The whole flow of one year as one Sankey (the diagram of the
 * Organizations page, with fixed columns): revenue by type of contribution
 * → organization groups → expenditure by function, Goal or region. One
 * choice only: what the right column shows. The data loads when the
 * diagram comes near the screen. */
export function MoneyFlow({ year }: { year: number }) {
  const { ref, ready, activate } = useNearViewport<HTMLDivElement>();
  const [input, setInput] = useState<SystemFlowInput | null>(null);
  const [right, setRight] = useState<Right>("function");
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    Promise.all([
      loadYearData<SystemFlowInput["revenue"]>("entity-revenue", year),
      loadStaticData<SystemFlowInput["spending"]>(
        `system-flow-spending/${year}.json`,
      ),
      loadStaticData<FunctionExpenses>("function-expenses.json"),
      loadStaticData<Entity[]>("entities.json"),
    ]).then(([revenue, spending, functions, entities]) => {
      if (cancelled) return;
      const fnYear = functions.data.find((row) => row.year === year);
      if (!fnYear) throw new Error(`No function expenditure for ${year}`);
      setInput({
        revenue,
        revenueAvailable: true,
        contributors: {},
        spending,
        functions: fnYear.entities,
        entities: Object.fromEntries(
          entities.map((entity) => {
            const category = entity.system_grouping || "Uncategorized";
            return [
              entity.entity,
              {
                category,
                label: entity.entity_long || entity.entity,
                color: getSystemGroupingStyle(category).hexColor || "#6b7280",
              },
            ];
          }),
        ),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [ready, year]);
  const graph = useMemo(
    () =>
      input &&
      buildSystemFlows(
        input,
        {
          funding: "instrument",
          organization: "category",
          spending: right,
          limit: 12,
        },
        (column, key) => {
          if (column === 0) {
            const index = FINANCING_INSTRUMENT_ORDER.findIndex(
              (instrument) => instrument === key,
            );
            return {
              label: getFinancingInstrumentLabel(key),
              order: index < 0 ? FINANCING_INSTRUMENT_ORDER.length : index,
              color: getFinancingInstrumentColor(key),
            };
          }
          const fn = UN_FUNCTIONS.find((item) => item.key === key);
          return {
            label: fn?.label || key,
            fullLabel:
              right === "goal" && SDG_SHORT_TITLES[Number(key)]
                ? `SDG ${key}: ${SDG_SHORT_TITLES[Number(key)]}`
                : undefined,
            color:
              right === "function"
                ? fn?.color || "#6b7280"
                : right === "goal"
                  ? SDG_COLORS[Number(key)] || "#6b7280"
                  : getRegionStyle(key).color,
          };
        },
      ),
    [input, right],
  );
  return (
    <div ref={ref}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-muted-foreground">Right column:</span>
        <PillToggle
          label="What the right column shows"
          options={rightOptions}
          value={right}
          onChange={setRight}
        />
      </div>
      <div className="mt-4 min-h-96">
        {!ready ? (
          <button
            type="button"
            onClick={activate}
            data-deferred-chart-trigger=""
            className="min-h-11 rounded-full border px-4 text-sm font-medium"
          >
            Load the flow
          </button>
        ) : graph ? (
          <SystemFlowDiagram
            graph={graph}
            columnControls={[
              "Revenue by type",
              "Organizations by group",
              `Expenditure by ${right}`,
            ].map((label) => (
              <span key={label} className="text-sm font-semibold">
                {label}
              </span>
            ))}
          />
        ) : (
          <p role="status" className="py-12 text-sm text-muted-foreground">
            Loading the flow for {year}…
          </p>
        )}
      </div>
    </div>
  );
}
