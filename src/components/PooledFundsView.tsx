"use client";

import { useState, type ReactNode } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { ChartHeading, SubsectionHeading } from "@/components/ContentHeading";
import { YearNotice } from "@/components/YearNotice";
import { PooledFundsTreemap } from "@/components/PooledFundsTreemap";
import { PooledFundsTrendsChart } from "@/components/PooledFundsTrendsChart";
import { PooledFundsSidebar } from "@/components/PooledFundsSidebar";
import { OchaFundsTreemap } from "@/components/OchaFundsTreemap";
import { OchaFundsTrendsChart } from "@/components/OchaFundsTrendsChart";
import { OchaFundsSidebar } from "@/components/OchaFundsSidebar";
import { TREEMAP_ROW_BAND_HEIGHT } from "@/components/charts/treemapSizing";
import { usePooledFunds } from "@/hooks/usePooledFunds";
import { useOchaFunds } from "@/hooks/useOchaFunds";
import {
  useDeepLink,
  clearSidebarHash,
  navigateToSidebar,
} from "@/hooks/useDeepLink";
import { useGlobalYear } from "@/lib/globalYear";
import { POOLED_FUND_METRICS, sumPooledAmounts } from "@/lib/pooledFunds";
import { OCHA_METRICS, sumOchaAmounts } from "@/lib/ochaFunds";
import {
  POOLED_FUNDS_FLOWS,
  proportionalPlotHeights,
  SHARED_FUND_COLOR,
  type PooledFundsFlow,
} from "@/lib/pooledFundsOverlap";
import type { PooledFundMetric } from "@/types";

/** Tallest treemap plot; the other one is scaled to it when measures compare. */
const MAX_PLOT_HEIGHT = 520;

function Column({
  heading,
  description,
  measure,
  children,
}: {
  heading: string;
  description: ReactNode;
  measure: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <ChartHeading>{heading}</ChartHeading>
      <p className="text-sm text-gray-600 lg:min-h-10">{description}</p>
      <div className="flex min-h-9 items-center">{measure}</div>
      {children}
    </section>
  );
}

function MeasureLabel({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium text-gray-800">{children}</p>;
}

export function PooledFundsView({
  sharedFunds,
}: {
  /** MPTF fund code to OCHA fund id, for the funds both sources report. */
  sharedFunds: Record<string, string>;
}) {
  const mptf = usePooledFunds();
  const ocha = useOchaFunds();
  const year = useGlobalYear();
  const [flow, setFlow] = useState<PooledFundsFlow>("in");
  const [mptfOut, setMptfOut] = useState<PooledFundMetric>("netTransfers");
  const [typology, setTypology] = useState("all");
  const [fundType, setFundType] = useState("all");
  const [mptfFund, setMptfFund] = useDeepLink({
    hashPrefix: "mptf-fund",
    onNavigateAway: (): void => setMptfFund(null),
  });
  const [ochaFund, setOchaFund] = useDeepLink({
    hashPrefix: "ocha-fund",
    onNavigateAway: (): void => setOchaFund(null),
  });
  if (!mptf.value || !ocha.value)
    return (
      <p role="status" className="min-h-96 py-12 text-sm text-gray-600">
        {mptf.error || ocha.error
          ? "Pooled fund data could not be loaded. Please reload to try again."
          : "Loading pooled funds…"}
      </p>
    );
  const mptfData = mptf.value;
  const ochaData = ocha.value;
  const definition = POOLED_FUNDS_FLOWS[flow];
  const mptfMetric = flow === "in" ? "deposits" : mptfOut;
  const ochaMetric = definition.ocha;
  const comparable = definition.comparable;
  const mptfAnnual = mptfData.annual.find((row) => row.year === year);
  const ochaAnnual = ochaData.annual.find((row) => row.year === year);
  if (mptfData.meta.years.includes(year) && !mptfAnnual)
    throw new Error(`MPTF index lists ${year} but has no annual summary`);
  if (ochaData.meta.years.includes(year) && !ochaAnnual)
    throw new Error(`OCHA index lists ${year} but has no annual summary`);
  const years = [
    ...new Set([...mptfData.meta.years, ...ochaData.meta.years]),
  ].sort((a, b) => a - b);

  // A fund counts as shared in a year only when both sources report it then.
  const sharedMptf = new Set(
    Object.entries(sharedFunds)
      .filter(
        ([mptfId, ochaId]) =>
          (mptfAnnual?.funds[mptfId]?.[mptfMetric] ?? 0) > 0 &&
          (ochaAnnual?.funds[ochaId]?.[ochaMetric] ?? 0) > 0,
      )
      .map(([mptfId]) => mptfId),
  );
  const sharedOcha = new Set(
    [...sharedMptf].map((mptfId) => sharedFunds[mptfId]),
  );
  const markShared = flow === "in";

  // Tile areas compare only for money in, where both sides count paid cash.
  const positive = (values: (number | null | undefined)[]) =>
    values.reduce<number>((sum, value) => sum + Math.max(value ?? 0, 0), 0);
  const mptfTotal = mptfAnnual
    ? positive(Object.values(mptfAnnual.funds).map((f) => f[mptfMetric]))
    : 0;
  const ochaTotal = ochaAnnual
    ? positive(Object.values(ochaAnnual.funds).map((f) => f[ochaMetric]))
    : 0;
  const mptfRows = new Set(
    Object.values(mptfAnnual?.funds ?? {})
      .filter((f) => (f[mptfMetric] ?? 0) > 0)
      .map((f) => f.category ?? "Not specified"),
  ).size;
  const ochaRows = new Set(
    Object.entries(ochaAnnual?.funds ?? {})
      .filter(([, f]) => (f[ochaMetric] ?? 0) > 0)
      .map(([id]) => ochaData.funds[id].type),
  ).size;
  const [mptfHeight, ochaHeight] =
    comparable && mptfAnnual && ochaAnnual
      ? proportionalPlotHeights([mptfTotal, ochaTotal], [mptfRows, ochaRows], {
          max: MAX_PLOT_HEIGHT,
          band: TREEMAP_ROW_BAND_HEIGHT,
        })
      : [MAX_PLOT_HEIGHT, MAX_PLOT_HEIGHT];

  // Trend charts share the y-axis only when the measures compare.
  const trendMax = comparable
    ? Math.max(
        ...mptfData.annual.map(
          (row) =>
            sumPooledAmounts(
              Object.values(row.funds).map((f) => f[mptfMetric]),
            ) ?? 0,
        ),
        ...ochaData.annual.map(
          (row) =>
            sumOchaAmounts(
              Object.values(row.funds).map((f) => f[ochaMetric]),
            ) ?? 0,
        ),
      )
    : undefined;

  return (
    <>
      <div className="mb-6 flex flex-col gap-2">
        <SegmentedControl
          label="Pooled fund flow"
          value={flow}
          onValueChange={(value) => setFlow(value as PooledFundsFlow)}
          options={Object.entries(POOLED_FUNDS_FLOWS).map(([value, item]) => ({
            value,
            label: item.label,
            description: item.description,
          }))}
        />
        <p className="max-w-3xl text-sm text-gray-600">
          {definition.description}
        </p>
      </div>
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2">
        <Column
          heading="Multi-Partner Trust Fund Office"
          description="Multi-partner trust funds and joint programmes that UNDP’s MPTF Office administers for the UN System."
          measure={
            flow === "in" ? (
              <MeasureLabel>{POOLED_FUND_METRICS.deposits.label}</MeasureLabel>
            ) : (
              <SegmentedControl
                label="MPTF Office measure"
                value={mptfOut}
                onValueChange={(value) => setMptfOut(value as PooledFundMetric)}
                options={definition.mptf.map((metric) => ({
                  value: metric,
                  label: POOLED_FUND_METRICS[metric].shortLabel,
                  description: POOLED_FUND_METRICS[metric].note,
                }))}
              />
            )
          }
        >
          {mptfAnnual ? (
            <PooledFundsTreemap
              data={mptfData}
              annual={mptfAnnual}
              metric={mptfMetric}
              typology={typology}
              onTypology={setTypology}
              onFund={(id) => navigateToSidebar("mptf-fund", id)}
              plotHeight={mptfHeight}
              sharedIds={markShared ? sharedMptf : new Set()}
            />
          ) : (
            <YearNotice
              year={year}
              years={mptfData.meta.years}
              what="Multi-Partner Trust Fund Office data"
            />
          )}
          <p className="text-sm text-gray-600">
            {POOLED_FUND_METRICS[mptfMetric].note}
          </p>
          <SubsectionHeading className="mt-6">
            {POOLED_FUND_METRICS[mptfMetric].shortLabel} by fund category over
            time
          </SubsectionHeading>
          <PooledFundsTrendsChart
            data={mptfData}
            metric={mptfMetric}
            years={years}
            yAxisMax={trendMax}
          />
        </Column>
        <Column
          heading="OCHA humanitarian pooled funds"
          description="The Central Emergency Response Fund (CERF) and the country-based and regional pooled funds that OCHA manages."
          measure={
            <MeasureLabel>{OCHA_METRICS[ochaMetric].label}</MeasureLabel>
          }
        >
          {ochaAnnual ? (
            <OchaFundsTreemap
              data={ochaData}
              annual={ochaAnnual}
              metric={ochaMetric}
              fundType={fundType}
              onFundType={setFundType}
              onFund={(id) => navigateToSidebar("ocha-fund", id)}
              plotHeight={ochaHeight}
              sharedIds={markShared ? sharedOcha : new Set()}
            />
          ) : (
            <YearNotice
              year={year}
              years={ochaData.meta.years}
              what="OCHA pooled fund data"
            />
          )}
          <p className="text-sm text-gray-600">
            {OCHA_METRICS[ochaMetric].note}
          </p>
          <SubsectionHeading className="mt-6">
            {OCHA_METRICS[ochaMetric].label} by fund type over time
          </SubsectionHeading>
          <OchaFundsTrendsChart
            data={ochaData}
            metric={ochaMetric}
            years={years}
            yAxisMax={trendMax}
          />
        </Column>
      </div>
      <p className="mt-6 max-w-3xl text-sm text-gray-600">
        {comparable ? (
          <>
            Both treemaps and both trend charts use the same scale, so their
            areas and bars compare directly.{" "}
            {sharedMptf.size > 0 && (
              <>
                Tiles with a{" "}
                <span
                  className="inline-block h-3 w-3 border-[3px] align-[-1px]"
                  style={{ borderColor: SHARED_FUND_COLOR }}
                  aria-hidden="true"
                />{" "}
                border are funds that both sources report in {year}. Do not add
                the two totals together.
              </>
            )}
          </>
        ) : (
          <>
            Each treemap and trend chart has its own scale, because these
            measures do not compare year by year.
          </>
        )}
      </p>
      {mptfFund && mptfData.funds[mptfFund] && (
        <PooledFundsSidebar
          key={`mptf:${mptfFund}`}
          data={mptfData}
          fundId={mptfFund}
          onClose={() => {
            setMptfFund(null);
            clearSidebarHash();
          }}
        />
      )}
      {ochaFund && ochaData.funds[ochaFund] && (
        <OchaFundsSidebar
          key={`ocha:${ochaFund}`}
          data={ochaData}
          fundId={ochaFund}
          onClose={() => {
            setOchaFund(null);
            clearSidebarHash();
          }}
        />
      )}
      {((mptfFund && !mptfData.funds[mptfFund]) ||
        (ochaFund && !ochaData.funds[ochaFund])) && (
        <p role="status" className="mt-4 text-sm text-gray-600">
          This fund is not present in the source data.
        </p>
      )}
    </>
  );
}
