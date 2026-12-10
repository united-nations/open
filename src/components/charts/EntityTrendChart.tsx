"use client";
import { niceLineAxis, yearTicks } from "@/components/charts/niceTicks";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";
import { useState } from "react";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { TREND_CHART_MARGIN } from "@/components/charts/trendLayout";
import { FinancialChartTooltip } from "./FinancialChartTooltip";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";

export interface EntityTrendDataPoint {
  year: string;
  revenue: number | null;
  expenses: number | null;
}

interface EntityTrendChartProps {
  data: EntityTrendDataPoint[];
  height?: number;
  compact?: boolean;
}

export function EntityTrendChart({
  data,
  height = 180,
  compact = true,
}: EntityTrendChartProps) {
  const [visible, setVisible] = useState({ revenue: true, expenses: true });

  if (data.length === 0) return null;

  // Filter to only show years with data
  const validData = data.filter(
    (d) => d.revenue !== null || d.expenses !== null,
  );
  if (validData.length === 0) return null;

  return (
    <div className="w-full" data-money-chart>
      <div
        className="mb-2 flex flex-wrap gap-2"
        role="group"
        aria-label="Revenue and expenditure"
      >
        {(
          [
            { key: "revenue", label: "Revenue", color: "#009edb" },
            { key: "expenses", label: "Expenditure", color: "#4a7c7e" },
          ] as const
        ).map(({ key, label, color }) => (
          <LegendLabel
            key={key}
            label={label}
            color={color}
            selected={visible[key]}
            onToggle={() =>
              setVisible((previous) => ({ ...previous, [key]: !previous[key] }))
            }
          />
        ))}
      </div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={validData} margin={TREND_CHART_MARGIN}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis
              dataKey="year"
              interval="preserveEnd"
              ticks={yearTicks(validData.map((row) => row.year))}
              tick={{ fontSize: compact ? 10 : 12 }}
              tickLine={false}
              axisLine={{ stroke: "#e5e7eb" }}
            />
            <YAxis
              orientation="right"
              width={1}
              tick={{
                fontSize: compact ? 9 : 11,
                fill: "#6b7280",
                dx: -5,
                dy: -8,
              }}
              tickLine={false}
              axisLine={false}
              {...niceLineAxis(validData, ["revenue", "expenses"])}
              tickFormatter={formatBudgetTick}
              mirror
            />
            <RechartsTooltip
              content={(props) => <FinancialChartTooltip {...props} />}
            />
            <Line
              type="monotone"
              hide={!visible.revenue}
              dataKey="revenue"
              name="Revenue"
              stroke="#009edb"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
              connectNulls={false}
            />
            <Line
              type="monotone"
              hide={!visible.expenses}
              dataKey="expenses"
              name="Expenditure"
              stroke="#4a7c7e"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
