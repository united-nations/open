"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ResponsiveContainer } from "@/components/charts/ResponsiveContainer";
import { formatBudgetTick } from "@un-eosg/ui/format-budget";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { Chip } from "@un-eosg/ui/components/chip";
import { TREND_CHART_HEIGHT } from "@/components/charts/trendLayout";
import { loadStaticData } from "@/lib/data";
import {
  formatAssessmentCurrency as money,
  formatAssessmentDate as date,
} from "@/lib/regularBudgetContributors";
import {
  vintageColors,
  vintageRows,
  type RegularBudgetVintageEstimate,
} from "@/lib/regularBudgetVintage";

let pending: Promise<RegularBudgetVintageEstimate> | null = null;

function useVintageEstimate() {
  const [data, setData] = useState<RegularBudgetVintageEstimate | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    pending ??= loadStaticData<RegularBudgetVintageEstimate>(
      "regular-budget-vintage-estimate.json",
    ).catch((reason: unknown) => {
      pending = null;
      throw reason;
    });
    pending
      .then((value) => {
        if (active) setData(value);
      })
      .catch(() => {
        if (active)
          setError(
            "The estimate by assessment year could not be loaded. Reload to try again.",
          );
      });
    return () => {
      active = false;
    };
  }, []);
  return { data, error };
}

/**
 * Outstanding regular-budget balance at each autumn snapshot, split by the
 * year of assessment. An estimate: see python/30.
 */
export function RegularBudgetVintageChart({
  names = [],
}: {
  /** Member States to sum; empty means all Member States. */
  names?: string[];
}) {
  const { data, error } = useVintageEstimate();
  const rows = useMemo(
    () => (data ? vintageRows(data, names) : []),
    [data, names],
  );
  if (error) return <p role="alert">{error}</p>;
  if (!data)
    return (
      <div role="status" style={{ height: TREND_CHART_HEIGHT }}>
        Loading estimate…
      </div>
    );
  const { vintages, vintage_labels: labels } = data.meta;
  const colors = vintageColors(vintages);
  const subject = names.length
    ? names.length === 1
      ? names[0]
      : `${names.length} selected Member States`
    : "All Member States";
  const chartData = rows.map((row) => ({
    year: String(row.year),
    ...row.byVintage,
  }));
  const planNotes = data.contributors
    .filter((row) => names.includes(row.name) && row.payment_plan_note)
    .map((row) => row.payment_plan_note as string);
  const shown = vintages.filter((key) =>
    rows.some((row) => row.byVintage[key] > 0),
  );
  return (
    <div className="space-y-3" data-outstanding-vintage>
      <p className="text-sm text-gray-600">
        {subject}. Balance at each autumn snapshot, split by the year in which
        the amount was assessed.
      </p>
      {planNotes.map((note) => (
        <p key={note} className="text-sm text-gray-600" data-payment-plan-note>
          {note}
        </p>
      ))}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {[...shown].reverse().map((key) => (
          <span key={key}>
            <span
              aria-hidden="true"
              className="mr-1 inline-block size-2.5"
              style={{ backgroundColor: colors[key] }}
            />
            {labels[key]}
          </span>
        ))}
      </div>
      <div className="w-full" style={{ height: TREND_CHART_HEIGHT }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 16, right: 12, bottom: 4, left: 0 }}
            accessibilityLayer
          >
            <CartesianGrid strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="year"
              interval="equidistantPreserveEnd"
              tick={{ fontSize: 12 }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={formatBudgetTick}
              width={65}
              tick={{ fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              domain={[0, "auto"]}
            />
            <Tooltip
              wrapperStyle={{ zIndex: 10 }}
              content={({ active, label }) => {
                const row = rows.find((item) => String(item.year) === label);
                if (!active || !row) return null;
                return (
                  <div className="w-[min(22rem,calc(100vw-2rem))] rounded border border-gray-200 bg-white p-3 shadow-lg">
                    <FinancialTooltip
                      title={`${subject} · ${date(row.asOf)}`}
                      total={{
                        label: "Outstanding (estimated split)",
                        value: money(row.total),
                      }}
                      rows={[...vintages]
                        .reverse()
                        .filter((key) => row.byVintage[key] > 0)
                        .map((key) => ({
                          label: `Assessed ${labels[key]}`,
                          value: money(row.byVintage[key]),
                          color: colors[key],
                          share: row.total
                            ? row.byVintage[key] / row.total
                            : undefined,
                        }))}
                      notes={
                        row.settled === null
                          ? "Estimate. Earlier assessment years are not split."
                          : `Estimate. ${money(row.settled)} ${data.meta.settled_label} since the previous snapshot.`
                      }
                    />
                  </div>
                );
              }}
            />
            {vintages.map((key) => (
              <Bar
                key={key}
                dataKey={key}
                name={`Assessed ${labels[key]}`}
                stackId="vintage"
                fill={colors[key]}
                maxBarSize={38}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="sr-only">
        <table>
          <caption>
            Estimated outstanding regular-budget contributions by assessment
            year, {subject}, US dollars
          </caption>
          <thead>
            <tr>
              <th>Snapshot</th>
              <th>Total</th>
              {shown.map((key) => (
                <th key={key}>Assessed {labels[key]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.year}>
                <th>{row.asOf}</th>
                <td>{money(row.total)}</td>
                {shown.map((key) => (
                  <td key={key}>{money(row.byVintage[key])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-medium underline underline-offset-2">
          How this estimate is made
        </summary>
        <div className="space-y-2 text-gray-700">
          <p>{data.meta.method}</p>
          <ul className="list-disc space-y-1 pl-5">
            {data.meta.assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {data.meta.payment_plan_states.length > 0 && (
            <p>
              States with a payment-plan note:{" "}
              {data.meta.payment_plan_states.join(", ")}.
            </p>
          )}
          <ul className="space-y-1">
            {data.meta.sources.map((source) => (
              <li key={source.url}>
                <a
                  href={source.url}
                  className="inline-flex min-h-11 items-center text-un-blue-text underline underline-offset-2"
                >
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </div>
  );
}

export function EstimateChip() {
  return (
    <Chip
      density="dense"
      title="Derived from published balances; not a published table"
    >
      Estimate
    </Chip>
  );
}
