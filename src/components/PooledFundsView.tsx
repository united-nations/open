"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { ChartHeading, SectionHeading } from "@/components/ContentHeading";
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
import {
  formatPooledAmount,
  POOLED_FUND_METRICS,
  sumPooledAmounts,
} from "@/lib/pooledFunds";
import { OCHA_METRICS, sumOchaAmounts } from "@/lib/ochaFunds";
import {
  POOLED_FUNDS_FLOWS,
  proportionalPlotHeights,
  SHARED_FUND_COLOR,
  type PooledFundsFlow,
} from "@/lib/pooledFundsOverlap";

/** Tallest treemap plot; the other one is scaled to it when measures compare. */
const MAX_PLOT_HEIGHT = 520;
/** Below the lg breakpoint the columns stack, so the plots are lower. */
const MAX_STACKED_PLOT_HEIGHT = 360;
const WIDE_QUERY = "(min-width: 1024px)";

function useWideLayout() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

/**
 * One portfolio. On wide screens the two columns share three grid rows
 * (introduction, treemap, trends), so the two trend charts line up.
 */
function Column({
  heading,
  description,
  treemap,
  trends,
}: {
  heading: string;
  description: ReactNode;
  treemap: ReactNode;
  trends: ReactNode;
}) {
  return (
    <section className="grid min-w-0 content-start gap-y-6 lg:row-span-3 lg:grid-rows-subgrid">
      <div className="space-y-2">
        <SectionHeading>{heading}</SectionHeading>
        <p className="text-sm text-gray-600">{description}</p>
      </div>
      <div className="min-w-0 space-y-3">{treemap}</div>
      <div className="min-w-0 space-y-3">{trends}</div>
    </section>
  );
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
  const wide = useWideLayout();
  const [flow, setFlow] = useState<PooledFundsFlow>("in");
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
  const mptfMetric = definition.mptf;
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
  const sharedMptfAmount = sumPooledAmounts(
    [...sharedMptf].map((id) => mptfAnnual?.funds[id]?.[mptfMetric] ?? null),
  );
  const sharedOchaAmount = sumOchaAmounts(
    [...sharedOcha].map((id) => ochaAnnual?.funds[id]?.[ochaMetric]),
  );

  // Tile areas compare only for money in, where both sides count paid cash.
  const positive = (values: (number | null | undefined)[]) =>
    values.reduce<number>((sum, value) => sum + Math.max(value ?? 0, 0), 0);
  // The treemap filters apply here too, so filtered tiles keep the scale.
  const mptfShown = Object.values(mptfAnnual?.funds ?? {}).filter(
    (f) => typology === "all" || (f.typology ?? "Not specified") === typology,
  );
  const ochaShown = Object.entries(ochaAnnual?.funds ?? {}).filter(
    ([id]) => fundType === "all" || ochaData.funds[id].type === fundType,
  );
  const mptfTotal = positive(mptfShown.map((f) => f[mptfMetric]));
  const ochaTotal = positive(ochaShown.map(([, f]) => f[ochaMetric]));
  // Row bands before the treemap merges small rows into "Other"; the small
  // error that this can give in short plots is accepted.
  const mptfRows = new Set(
    mptfShown
      .filter((f) => (f[mptfMetric] ?? 0) > 0)
      .map((f) => f.category ?? "Not specified"),
  ).size;
  const ochaRows = new Set(
    ochaShown
      .filter(([, f]) => (f[ochaMetric] ?? 0) > 0)
      .map(([id]) => ochaData.funds[id].type),
  ).size;
  const maxHeight = wide ? MAX_PLOT_HEIGHT : MAX_STACKED_PLOT_HEIGHT;
  const [mptfHeight, ochaHeight] =
    comparable && mptfAnnual && ochaAnnual
      ? proportionalPlotHeights([mptfTotal, ochaTotal], [mptfRows, ochaRows], {
          max: maxHeight,
          band: TREEMAP_ROW_BAND_HEIGHT,
        })
      : [maxHeight, maxHeight];

  // Trend charts share the y-axis only when the measures compare.
  // Positive sums bound the stacked bars, also when one fund is unreported.
  const trendMax = comparable
    ? Math.max(
        ...mptfData.annual.map((row) =>
          positive(Object.values(row.funds).map((f) => f[mptfMetric])),
        ),
        ...ochaData.annual.map((row) =>
          positive(Object.values(row.funds).map((f) => f[ochaMetric])),
        ),
      )
    : undefined;

  return (
    <>
      <div className="mb-10 flex max-w-3xl flex-col gap-3">
        <SegmentedControl
          label="Pooled fund flow"
          value={flow}
          onValueChange={(value) => setFlow(value as PooledFundsFlow)}
          options={Object.entries(POOLED_FUNDS_FLOWS).map(([value, item]) => ({
            value,
            label: item.label,
          }))}
        />
        <p className="text-sm text-gray-700">{definition.description}</p>
        <p className="text-sm text-gray-700">
          {comparable ? (
            <>
              Compare tile sizes between the two treemaps: they use the same
              scale. The plot heights differ also because of the row labels. The
              two trend charts share one axis.
            </>
          ) : (
            <>Each treemap and trend chart has its own scale.</>
          )}{" "}
          <strong className="font-semibold">
            Do not add the two portfolios together.
          </strong>{" "}
          {markShared && sharedMptfAmount != null && sharedMptfAmount > 0 && (
            <>
              Tiles with a{" "}
              <span
                className="inline-block size-3 border-[3px] align-[-1px]"
                style={{ borderColor: SHARED_FUND_COLOR }}
                aria-hidden="true"
              />{" "}
              dark outline are funds that both sources report. In {year}, the
              MPTF Office reports {formatPooledAmount(sharedMptfAmount)} for
              them and OCHA reports {formatPooledAmount(sharedOchaAmount)}.
            </>
          )}
        </p>
      </div>
      <div className="grid gap-x-10 gap-y-12 lg:grid-cols-2 lg:gap-y-6">
        <Column
          heading="Multi-Partner Trust Fund Office"
          description="Multi-partner trust funds and joint programmes that UNDP’s MPTF Office administers for the UN System."
          treemap={
            <>
              <ChartHeading as="h3">
                {POOLED_FUND_METRICS[mptfMetric].shortLabel} by fund, {year}
              </ChartHeading>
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
            </>
          }
          trends={
            <>
              <ChartHeading as="h3">
                {POOLED_FUND_METRICS[mptfMetric].shortLabel} by fund category
                over time
              </ChartHeading>
              <PooledFundsTrendsChart
                data={mptfData}
                metric={mptfMetric}
                years={years}
                yAxisMax={trendMax}
              />
            </>
          }
        />
        <Column
          heading="OCHA humanitarian pooled funds"
          description="The Central Emergency Response Fund (CERF) and the country-based and regional pooled funds that OCHA manages."
          treemap={
            <>
              <ChartHeading as="h3">
                {OCHA_METRICS[ochaMetric].label} by fund, {year}
              </ChartHeading>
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
            </>
          }
          trends={
            <>
              <ChartHeading as="h3">
                {OCHA_METRICS[ochaMetric].label} by fund type over time
              </ChartHeading>
              <OchaFundsTrendsChart
                data={ochaData}
                metric={ochaMetric}
                years={years}
                yAxisMax={trendMax}
              />
            </>
          }
        />
      </div>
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
