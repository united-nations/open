"use client";
import { niceLineAxis, yearTicks } from "@/components/charts/niceTicks";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";

import { useCallback } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ResponsiveContainer } from "@/components/charts/ResponsiveContainer";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import {
  TREND_CHART_HEIGHT,
  TREND_CHART_MARGIN,
} from "@/components/charts/trendLayout";
import { useYearResource } from "@/hooks/useYearResource";
import { formatBudget } from "@/lib/contributors";
import {
  ASSESSMENT_ORGANIZATIONS_WITHOUT_ROWS,
  assessmentMeasures,
  assessmentExcludedOrganizations,
  assessmentOrganizationNames,
  CEB_ASSESSMENT_COLORS,
  formatAssessmentAmount,
  loadCebAssessments,
  systemAssessmentTrendPoint,
  type AssessmentAmount,
} from "@/lib/cebAssessments";
import { useYearRanges } from "@/lib/useYearRanges";

export interface AssessmentTrendPoint {
  year: number;
  assessed: AssessmentAmount;
  current: AssessmentAmount;
  prior: AssessmentAmount;
  unknownCurrent: number;
  notes?: string[];
}

const colors = CEB_ASSESSMENT_COLORS;
const measures = assessmentMeasures();

const unknownLabel = "Payment status unknown";

export function CebAssessmentTrendsChart({
  data,
  height = 225,
  accessibleTableLabel = "Assessments and payments by year",
}: {
  data: AssessmentTrendPoint[];
  height?: number;
  /** Names the chart and caption of its table for screen readers. */
  accessibleTableLabel?: string;
}) {
  const hasUnknown = data.some(({ unknownCurrent }) => unknownCurrent > 0);
  const plot = data.map(
    ({ year, assessed, current, prior, unknownCurrent }) => ({
      year,
      assessed: assessed.value,
      current: current.value,
      prior: prior.value,
      unknownCurrent: assessed.value === null ? null : unknownCurrent,
    }),
  );
  // Receipts stack with stackOffset="sign": positive and negative parts
  // stack apart, so the axis covers both stacked extents and the assessed line.
  const axis = niceLineAxis(
    plot.map((row) => {
      const parts = [row.current, row.unknownCurrent, row.prior].map(
        (value) => value ?? 0,
      );
      return {
        assessed: row.assessed,
        top: parts.reduce((sum, value) => sum + Math.max(0, value), 0),
        bottom: parts.reduce((sum, value) => sum + Math.min(0, value), 0),
      };
    }),
    ["assessed", "top", "bottom"],
  );
  const unknownGaps = data.flatMap((point, index) =>
    point.current.value === null && point.unknownCurrent > 0
      ? [
          {
            year: point.year,
            start: data[index - 1]?.year ?? point.year,
            end: data[index + 1]?.year ?? point.year,
          },
        ]
      : [],
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <LegendLabel {...measures.assessed} color={colors.assessed} />
        <LegendLabel {...measures.current} color={colors.current} />
        {hasUnknown && (
          <LegendLabel label={unknownLabel} color={colors.unknown} />
        )}
        <LegendLabel {...measures.prior} color={colors.prior} />
      </div>
      <ResponsiveContainer
        width="100%"
        height={height}
        label={accessibleTableLabel}
      >
        <ComposedChart
          data={plot}
          margin={TREND_CHART_MARGIN}
          stackOffset="sign"
        >
          <CartesianGrid vertical={false} stroke="var(--color-gray-200)" />
          <XAxis
            dataKey="year"
            interval="preserveEnd"
            ticks={yearTicks(plot.map((row) => row.year))}
            tick={{ fontSize: 11 }}
          />
          <YAxis
            {...axis}
            tickFormatter={formatBudgetTick}
            tick={{ fontSize: 11 }}
            width={58}
          />
          <Tooltip
            content={({ active, label }) => {
              const point = data.find(({ year }) => year === Number(label));
              if (!active || !point) return null;
              const pointMeasures = assessmentMeasures(point.year);
              return (
                <div className="max-w-sm rounded-md border border-gray-200 bg-white px-3 py-2 shadow-lg">
                  <FinancialTooltip
                    title={String(point.year)}
                    notes={
                      point.notes?.length
                        ? point.notes.map((note) => <p key={note}>{note}</p>)
                        : undefined
                    }
                    rows={[
                      {
                        label: pointMeasures.assessed.label,
                        color: colors.assessed,
                        value: formatAssessmentAmount(point.assessed),
                      },
                      {
                        label: pointMeasures.current.label,
                        color: colors.current,
                        value: formatAssessmentAmount(point.current),
                      },
                      ...(point.unknownCurrent > 0
                        ? [
                            {
                              label: unknownLabel,
                              color: colors.unknown,
                              value: formatBudget(point.unknownCurrent),
                            },
                          ]
                        : []),
                      {
                        label: pointMeasures.prior.label,
                        color: colors.prior,
                        value: formatAssessmentAmount(point.prior),
                      },
                    ]}
                  />
                </div>
              );
            }}
          />
          {/* Green stops at missing observations. Extend grey to the baseline
              across those gaps instead of tapering the paid fill toward zero. */}
          {unknownGaps.map(({ year, start, end }) => (
            <Area
              key={year}
              dataKey={(point: (typeof plot)[number]) =>
                point.year >= start && point.year <= end
                  ? Math.max(0, point.current ?? 0)
                  : null
              }
              name={unknownLabel}
              stroke="none"
              fill={colors.unknown}
              fillOpacity={0.5}
              dot={false}
              activeDot={false}
              tooltipType="none"
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
          <Area
            dataKey="current"
            name={measures.current.label}
            stackId="receipts"
            stroke={colors.current}
            fill={colors.current}
            fillOpacity={0.5}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          {hasUnknown && (
            <Area
              dataKey="unknownCurrent"
              name={unknownLabel}
              stackId="receipts"
              stroke={colors.unknown}
              fill={colors.unknown}
              fillOpacity={0.5}
              dot={{ r: 2 }}
              isAnimationActive={false}
            />
          )}
          <Area
            dataKey="prior"
            name={measures.prior.label}
            stackId="receipts"
            stroke={colors.prior}
            fill={colors.prior}
            fillOpacity={0.5}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
          <Line
            dataKey="assessed"
            name={measures.assessed.label}
            stroke={colors.assessed}
            strokeWidth={2}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <div className="sr-only focus-within:not-sr-only focus-within:mt-3 focus-within:max-w-full focus-within:overflow-x-auto">
        <table className="w-full text-left text-xs">
          <caption>{accessibleTableLabel}, nominal US dollars</caption>
          <thead>
            <tr>
              <th>Year</th>
              <th>{measures.assessed.label}</th>
              <th>{measures.current.label}</th>
              {hasUnknown && <th>{unknownLabel}</th>}
              <th>{measures.prior.label}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((point) => (
              <tr key={point.year}>
                <th scope="row">{point.year}</th>
                <td>{formatAssessmentAmount(point.assessed)}</td>
                <td>{formatAssessmentAmount(point.current)}</td>
                {hasUnknown && (
                  <td>
                    {point.assessed.value === null
                      ? "Unknown"
                      : formatBudget(point.unknownCurrent)}
                  </td>
                )}
                <td>{formatAssessmentAmount(point.prior)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CebSystemAssessmentTrends() {
  const { years } = useYearRanges().cebAssessments;
  const load = useCallback(async () => {
    const datasets = await Promise.all(years.map(loadCebAssessments));
    return {
      points: datasets.map(systemAssessmentTrendPoint),
      coverage: datasets.map((data) => ({
        year: data.year,
        count: assessmentOrganizationNames(data).size,
        absent: ASSESSMENT_ORGANIZATIONS_WITHOUT_ROWS[data.year] ?? [],
      })),
    };
  }, [years]);
  const { value, loading, error } = useYearResource(
    years.join(","),
    null,
    false,
    load,
    null,
  );

  if (loading || error) {
    return (
      <p role="status" className="text-sm text-gray-600">
        {loading
          ? "Loading assessment trends…"
          : "Assessment trends could not be loaded."}
      </p>
    );
  }
  return value?.points.some(({ assessed, current, prior }) =>
    [assessed, current, prior].some(({ value }) => value !== null),
  ) ? (
    <div className="space-y-2">
      <CebAssessmentTrendsChart
        data={value.points}
        height={TREND_CHART_HEIGHT}
        accessibleTableLabel="Reported assessments and payments by year"
      />
      <p className="text-sm text-gray-600">
        Totals include the amounts available for each year. Changes reflect
        differences in reporting coverage as well as changes in assessments and
        payments. The coverage notes compare the organizations reported in each
        year against the 2020–2025 annual source.
      </p>
      {value.coverage.map(({ year, count, absent }) => (
        <div key={year} className="text-sm text-gray-600">
          {year} covers {count} organizations.
          {absent.length > 0 && (
            <> Absent from that year’s data: {absent.join(", ")}.</>
          )}{" "}
          Excluded from this view because payment data is unavailable:{" "}
          {assessmentExcludedOrganizations(year).join(", ")}.
        </div>
      ))}
    </div>
  ) : (
    <p className="text-sm text-gray-600">No assessment trends available.</p>
  );
}
