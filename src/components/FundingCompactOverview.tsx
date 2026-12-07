"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ChartHeading, SectionHeading } from "@/components/ContentHeading";
import { ChartSearchInput } from "@/components/ui/chart-search-input";
import { FundingCompactTrendsChart } from "@/components/FundingCompactTrendsChart";
import { loadStaticData } from "@/lib/data";
import {
  formatCompactObservation,
  formatCompactValue,
} from "@/lib/fundingCompact";
import type { FundingCompactData, FundingCompactIndicator } from "@/types";

function SourceCard({
  indicator,
  data,
}: {
  indicator: FundingCompactIndicator;
  data: FundingCompactData;
}) {
  const calculation = indicator.calculation!;
  const latest = calculation.observations.at(-1)!;
  const format = (value: number | null) =>
    formatCompactValue(value, indicator.unit);
  return (
    <article
      id={`source-${indicator.id}`}
      className="min-w-0 rounded-lg border border-gray-200 p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-gray-500">
          Calculated from {calculation.source === "ceb" ? "CEB" : "Gateway"}{" "}
          records
        </span>
        <span className="text-xs text-amber-800">
          {calculation.relation === "broader-scope"
            ? "Broader scope"
            : "Cash basis"}
        </span>
      </div>
      <ChartHeading as="h3" className="mt-2">
        {calculation.title}
      </ChartHeading>
      <div className="mt-4 flex items-baseline gap-3">
        <span className="text-3xl font-semibold text-un-blue tabular-nums">
          {format(latest.value)}
        </span>
        <span className="text-sm text-gray-500">{latest.year}</span>
      </div>
      <p className="mt-1 text-xs text-gray-600">
        {calculation.relation === "broader-scope"
          ? "All UN functions · not the Compact’s development-only score"
          : "Deposits received · contribution-reporting dates can differ"}
      </p>
      <FundingCompactTrendsChart indicator={indicator} />
      <div className="mt-2 grid grid-cols-2 gap-3 border-t border-gray-100 pt-3 text-xs text-gray-600">
        <p>
          Framework:{" "}
          <span className="font-medium text-gray-900">
            {formatCompactObservation(indicator.latest, indicator.unit)}
          </span>
          {indicator.latest.year !== null && ` (${indicator.latest.year})`}
        </p>
        <p>
          Compact target:{" "}
          <span className="font-medium text-gray-900">
            {formatCompactObservation(indicator.target, indicator.unit)}
          </span>
          {indicator.target.year !== null && ` by ${indicator.target.year}`}
        </p>
      </div>
      <details className="mt-3 text-xs leading-relaxed text-gray-600">
        <summary className="cursor-pointer py-1 font-medium">
          Calculation and annual values
        </summary>
        <p className="mt-3">{calculation.formula}</p>
        {calculation.notes.map((note) => (
          <p key={note} className="mt-2">
            {note}
          </p>
        ))}
        <p className="mt-2">
          Source:{" "}
          <a className="underline" href={data.sources[calculation.source].url}>
            {data.sources[calculation.source].title}
          </a>
          . Retrieved{" "}
          {calculation.sourceDate ?? latest.sourceDate?.slice(0, 10)}. Earlier
          Gateway years retain their own retrieval dates.
        </p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <caption className="sr-only">
              Original source calculations for {calculation.title}
            </caption>
            <thead>
              <tr className="border-b border-gray-200">
                <th scope="col" className="py-2 pr-3">
                  Year
                </th>
                <th scope="col" className="py-2 pr-3">
                  Calculated
                </th>
                <th scope="col" className="py-2">
                  Framework
                </th>
              </tr>
            </thead>
            <tbody>
              {calculation.observations.map((row) => (
                <tr key={row.year} className="border-b border-gray-100">
                  <th scope="row" className="py-2 pr-3 font-normal">
                    {row.year}
                  </th>
                  <td className="py-2 pr-3">
                    {format(row.value)}
                    {row.missingAmounts > 0 && " · source blanks"}
                  </td>
                  <td className="py-2">
                    {indicator.observations.find(
                      (reported) => reported.year === row.year,
                    )?.value != null
                      ? format(
                          indicator.observations.find(
                            (reported) => reported.year === row.year,
                          )!.value,
                        )
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </article>
  );
}

function ReportRow({
  indicator,
  data,
}: {
  indicator: FundingCompactIndicator;
  data: FundingCompactData;
}) {
  return (
    <details
      id={indicator.id}
      data-reported-indicator
      className="group scroll-mt-32 border-b border-gray-200 text-sm"
    >
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_5.5rem_5rem] items-start gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_8rem_8rem] [&::-webkit-details-marker]:hidden">
        <span className="flex items-start gap-2">
          <ChevronDown
            aria-hidden="true"
            className="mt-1 size-3.5 shrink-0 text-gray-400 transition-transform group-open:rotate-180"
          />
          <span>
            <span className="font-medium text-gray-900">{indicator.title}</span>
            <span className="mt-1 block text-xs text-gray-500">
              {indicator.owner} · {indicator.source}
            </span>
          </span>
        </span>
        <span className="text-right tabular-nums">
          <span className="font-medium text-gray-900">
            {formatCompactObservation(indicator.latest, indicator.unit)}
          </span>
          <span className="mt-1 block text-xs text-gray-500">
            {indicator.latest.label ??
              indicator.latest.year ??
              "Year not stated"}
          </span>
        </span>
        <span className="text-right tabular-nums">
          <span className="text-gray-700">
            {formatCompactObservation(indicator.target, indicator.unit)}
          </span>
          <span className="mt-1 block text-xs text-gray-500">
            {indicator.target.year ?? "No date set"}
          </span>
        </span>
      </summary>
      <div className="max-w-3xl space-y-3 pb-5 pl-5 text-sm leading-relaxed text-gray-600">
        <p>{indicator.definition}</p>
        <p>
          <span className="font-medium">Reported only.</span>{" "}
          {indicator.reportOnlyReason}
        </p>
        <p>
          Baseline:{" "}
          {formatCompactObservation(indicator.baseline, indicator.unit)}
          {indicator.baseline.label
            ? ` · ${indicator.baseline.label}`
            : indicator.baseline.year !== null
              ? ` (${indicator.baseline.year})`
              : " · year not stated"}
          .
        </p>
        <div className="max-w-md">
          <FundingCompactTrendsChart indicator={indicator} mode="reported" />
        </div>
        {indicator.notes.map((note) => (
          <p key={note} className="text-xs">
            {note}
          </p>
        ))}
        <p className="text-xs">
          Published in the{" "}
          <a className="underline" href={data.sources.framework2026.url}>
            2026 monitoring framework
          </a>
          . Earlier observations:{" "}
          <a className="underline" href={data.sources.framework2025.url}>
            2025 edition
          </a>
          .
        </p>
        {indicator.observations.length > 0 && (
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs tabular-nums">
            {indicator.observations.map((row) => (
              <li key={row.year}>
                {row.label ?? row.year}:{" "}
                {formatCompactObservation(row, indicator.unit)}{" "}
                <a className="underline" href={data.sources[row.source].url}>
                  ({data.sources[row.source].date.slice(0, 4)} report)
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}

export function FundingCompactOverview() {
  const [data, setData] = useState<FundingCompactData | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState("");
  useEffect(() => {
    let active = true;
    loadStaticData<FundingCompactData>("funding-compact.json").then(
      (result) => {
        if (active) {
          setData(result);
          setError(false);
        }
      },
      () => {
        if (active) setError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [attempt]);
  if (!data)
    return (
      <div role="status" className="min-h-96 py-10 text-sm text-gray-600">
        {error ? (
          <>
            Funding Compact data could not be loaded.{" "}
            <button
              className="underline"
              onClick={() => {
                setError(false);
                setAttempt(attempt + 1);
              }}
            >
              Try again
            </button>
            .
          </>
        ) : (
          "Loading Funding Compact indicators…"
        )}
      </div>
    );
  const groups = [
    {
      title: "Core resources",
      ids: [
        "core-share",
        "core-member-states",
        "core-large-contributors",
        "core-growth",
      ],
    },
    {
      title: "Pooled fund receipts",
      ids: ["joint-sdg-fund", "peacebuilding-fund"],
    },
    {
      title: "Other financing comparisons",
      ids: ["thematic-share", "pooled-share", "non-member-state-share"],
    },
  ];
  const matches = (indicator: FundingCompactIndicator) =>
    `${indicator.title} ${indicator.definition} ${indicator.owner} ${indicator.source}`
      .toLowerCase()
      .includes(search.toLowerCase().trim());
  return (
    <div className="space-y-10">
      <ol
        aria-label="Funding Compact timeline"
        className="grid grid-cols-2 gap-4 border-y border-gray-200 py-4 text-sm sm:grid-cols-4"
      >
        {[
          ["2019", "First Compact"],
          ["May 2024", "Renewed Compact"],
          ["2027", "Most funding targets"],
          ["2028", "Final monitoring year"],
        ].map(([year, label]) => (
          <li key={year}>
            <span className="font-semibold text-gray-900">{year}</span>
            <span className="mt-1 block text-xs text-gray-500">{label}</span>
          </li>
        ))}
      </ol>
      <section aria-labelledby="source-series-title" className="space-y-6">
        <div className="space-y-2">
          <SectionHeading id="source-series-title">
            Calculated from original financial data
          </SectionHeading>
          <p className="max-w-3xl text-sm leading-relaxed text-gray-600">
            Annual source records extend through 2025. CEB comparisons cover all
            UN functions; Gateway series measure cash deposits. Both are kept
            separate from the official Compact values below.
          </p>
          <p className="max-w-3xl text-sm leading-relaxed text-amber-900">
            The CEB series are broader comparisons, not reconstructed
            development-only Compact scores. The public CSVs lack the revenue
            breakdown needed for an exact reconstruction.
          </p>
          <p className="text-xs text-gray-500">
            Dashed lines mark the first Compact (2019), renewal (2024) and each
            target year. Targets are dates on source charts, not comparable
            value thresholds.
          </p>
        </div>
        {groups.map((group) => (
          <div key={group.title} className="space-y-3">
            <p className="text-sm font-semibold text-gray-700">{group.title}</p>
            <div className="grid items-start gap-5 md:grid-cols-2">
              {group.ids
                .map((id) =>
                  data.indicators.find((indicator) => indicator.id === id),
                )
                .filter(
                  (indicator): indicator is FundingCompactIndicator =>
                    !!indicator?.calculation,
                )
                .map((indicator) => (
                  <SourceCard
                    key={indicator.id}
                    indicator={indicator}
                    data={data}
                  />
                ))}
            </div>
          </div>
        ))}
      </section>
      <section
        aria-labelledby="reported-framework-title"
        className="space-y-5 border-t border-gray-200 pt-8"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <SectionHeading id="reported-framework-title">
              Full monitoring framework
            </SectionHeading>
            <p className="mt-2 max-w-2xl text-sm text-gray-600">
              All {data.indicators.length} measures, including survey indicators
              and qualitative milestones. Values here are reported by the
              framework; open a row for its baseline, history and sources.
            </p>
          </div>
          <ChartSearchInput
            value={search}
            onChange={setSearch}
            label="Search Funding Compact indicators"
            placeholder="Find an indicator…"
          />
        </div>
        <div className="space-y-7">
          {data.pillars.map((pillar, index) => {
            const indicators = data.indicators.filter(
              (indicator) =>
                indicator.pillar === pillar.id && matches(indicator),
            );
            if (!indicators.length) return null;
            return (
              <section key={pillar.id} aria-labelledby={`pillar-${pillar.id}`}>
                <ChartHeading
                  as="h3"
                  id={`pillar-${pillar.id}`}
                  className="mb-2"
                >
                  {index < 3 ? `${index + 1}. ` : ""}
                  {pillar.title}
                </ChartHeading>
                <div
                  aria-hidden="true"
                  className="grid grid-cols-[minmax(0,1fr)_5.5rem_5rem] gap-3 border-b border-gray-300 py-2 text-xs text-gray-500 sm:grid-cols-[minmax(0,1fr)_8rem_8rem]"
                >
                  <span>Indicator</span>
                  <span className="text-right">Latest reported</span>
                  <span className="text-right">Target</span>
                </div>
                {indicators.map((indicator) => (
                  <ReportRow
                    key={indicator.id}
                    indicator={indicator}
                    data={data}
                  />
                ))}
              </section>
            );
          })}
        </div>
        {!data.indicators.some(matches) && (
          <p role="status" className="py-8 text-sm text-gray-600">
            No indicators match this search.
          </p>
        )}
      </section>
      <p className="border-t border-gray-200 pt-4 text-xs text-gray-500">
        Framework updated 26 May 2026. Original source retrieval dates and input
        hashes are included in the{" "}
        <a
          className="underline"
          href={`${process.env.NEXT_PUBLIC_BASE_PATH || ""}/data/funding-compact.json`}
          download
        >
          download of values, calculations and sources (JSON)
        </a>
        .
      </p>
    </div>
  );
}
