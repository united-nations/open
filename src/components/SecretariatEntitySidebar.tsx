"use client";
import { formatPercent } from "@un-eosg/ui/format-budget";

import { useEffect, useMemo, useState } from "react";
import {
  FinancialDetailPanel,
  type FinancialDetailPanelFundingBreakdown,
  type FinancialDetailPanelNotice,
} from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelBar,
  FinancialPanelRankedRow,
  FinancialPanelSection,
} from "@un-eosg/ui/components/financial-panel-parts";
import { SidebarControls } from "@/components/SidebarControls";
import {
  FUNDING_SOURCE_TREND_SERIES,
  type FinancingInstrumentDataPoint,
} from "@/components/SidebarStackedTrend";
import { FinancingInstrumentChart } from "@/components/charts/FinancingInstrumentChart";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { SecretariatBudgetBreakdown } from "@/components/SecretariatBudgetBreakdown";
import { Src } from "@/components/sources/Sourced";
import { loadYearData } from "@/lib/data";
import { formatBudget } from "@/lib/entities";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { FundingSourceLabel } from "@un-eosg/ui/components/funding-source-label";
import {
  PRIORITY_AREA_DISPLAY_ORDER,
  priorityAreaColor,
} from "@/lib/secretariatGroupings";
import {
  convertedAmount,
  cebPerimeterLine,
  type AmountRecord,
} from "@/lib/secretariatPerimeter";
import { fiscalYearFromEnd } from "@/lib/fiscalYears";
import { useYearRanges } from "@/lib/useYearRanges";
import type {
  SecretariatFundingSource,
  SecretariatOverviewData,
  SecretariatOverviewEntity,
} from "@/types";

const FUNDING_SOURCES: readonly SecretariatFundingSource[] = [
  "regular_budget",
  "other_assessed",
  "extrabudgetary",
];

interface SecretariatEntitySidebarProps {
  entity: SecretariatOverviewEntity;
  year: number;
  source: SecretariatOverviewData["meta"]["source"];
  selectedPriority: string | null;
  selectionScope?: string;
  /** The funding sources in `entity` (the treemap pills). */
  activeFundingSources?: readonly SecretariatFundingSource[];
  /** The year's overview records of this entity: they say where amounts come from. */
  records?: readonly AmountRecord[];
  showFundingBreakdown?: boolean;
  onClose: () => void;
}

interface DisplayedEntity {
  entity: SecretariatOverviewEntity;
  year: number;
  source: SecretariatOverviewData["meta"]["source"];
  records: readonly AmountRecord[];
}

function amountRows(
  entity: SecretariatOverviewEntity,
  key: "priority_area" | "funding_source",
) {
  const values = new Map<string, number>();
  for (const cell of entity.cells) {
    const label = cell[key];
    values.set(label, (values.get(label) ?? 0) + cell.amount);
  }
  return [...values.entries()].sort((a, b) => b[1] - a[1]);
}

function fundingAmounts(entity: SecretariatOverviewEntity) {
  const amounts: Record<SecretariatFundingSource, number> = {
    regular_budget: 0,
    other_assessed: 0,
    extrabudgetary: 0,
  };
  for (const cell of entity.cells) amounts[cell.funding_source] += cell.amount;
  return amounts;
}

export function SecretariatEntitySidebar({
  entity,
  year,
  source,
  selectedPriority,
  selectionScope,
  activeFundingSources = FUNDING_SOURCES,
  records = [],
  showFundingBreakdown = true,
  onClose,
}: SecretariatEntitySidebarProps) {
  const [displayed, setDisplayed] = useState<DisplayedEntity>({
    entity,
    year,
    source,
    records,
  });
  const [requestedYear, setRequestedYear] = useState<number | null>(null);
  const [yearError, setYearError] = useState<string | null>(null);
  const [fundingTrend, setFundingTrend] = useState<
    FinancingInstrumentDataPoint[] | null
  >(null);
  const [trendIncomplete, setTrendIncomplete] = useState(false);
  const years = useYearRanges().secretariatOverview.years;

  const priorities = useMemo(() => {
    const values = new Map(amountRows(displayed.entity, "priority_area"));
    for (const label of PRIORITY_AREA_DISPLAY_ORDER) {
      if (!values.has(label)) values.set(label, 0);
    }
    return [...values.entries()].sort(([a], [b]) => {
      const rank = (name: string) => {
        const index = PRIORITY_AREA_DISPLAY_ORDER.indexOf(name);
        return index < 0 ? PRIORITY_AREA_DISPLAY_ORDER.length : index;
      };
      return rank(a) - rank(b) || a.localeCompare(b);
    });
  }, [displayed.entity]);
  const maxPriorityAmount = Math.max(
    0,
    ...priorities.map(([, amount]) => amount),
  );
  const amounts = useMemo(
    () => fundingAmounts(displayed.entity),
    [displayed.entity],
  );
  const breakdownTotal = FUNDING_SOURCES.reduce(
    (sum, fundingSource) => sum + amounts[fundingSource],
    0,
  );
  const breakdownDifference = displayed.entity.total - breakdownTotal;
  const breakdownComplete = Math.abs(breakdownDifference) < 0.5;
  const selectedAmount = selectedPriority
    ? (priorities.find(([label]) => label === selectedPriority)?.[1] ?? 0)
    : null;

  useEffect(() => {
    if (requestedYear === null) return;
    let active = true;
    loadYearData<SecretariatOverviewData>("secretariat-overview", requestedYear)
      .then((data) => {
        if (!active) return;
        const match = data.entities.find((item) => item.code === entity.code);
        if (!match) {
          throw new Error(
            `${entity.code} is not available in the ${requestedYear} data.`,
          );
        }
        setDisplayed({
          entity: match,
          year: requestedYear,
          source: data.meta.source,
          records: data.records.filter((record) => record.code === match.code),
        });
        setYearError(null);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setYearError(
          reason instanceof Error
            ? reason.message
            : `Failed to load ${requestedYear} data.`,
        );
      })
      .finally(() => {
        if (active) setRequestedYear(null);
      });
    return () => {
      active = false;
    };
  }, [entity.code, requestedYear]);

  useEffect(() => {
    if (selectionScope) return;
    let active = true;
    Promise.all(
      years.map((trendYear) =>
        loadYearData<SecretariatOverviewData>("secretariat-overview", trendYear)
          .then((data) => ({ year: trendYear, data, failed: false }))
          .catch(() => ({ year: trendYear, data: null, failed: true })),
      ),
    ).then((rows) => {
      if (!active) return;
      setTrendIncomplete(
        rows.some(
          (row) =>
            row.failed ||
            !row.data?.entities.some((item) => item.code === entity.code),
        ),
      );
      setFundingTrend(
        rows.map(({ year: trendYear, data }) => {
          const match = data?.entities.find(
            (item) => item.code === entity.code,
          );
          return {
            year: String(trendYear),
            ...(match
              ? fundingAmounts(match)
              : {
                  regular_budget: null,
                  other_assessed: null,
                  extrabudgetary: null,
                }),
          };
        }),
      );
    });
    return () => {
      active = false;
    };
  }, [entity, years, selectionScope]);

  const titleId = "secretariat-entity-sidebar-title";
  const hasTrend =
    fundingTrend !== null &&
    fundingTrend.length >= 2 &&
    FUNDING_SOURCE_TREND_SERIES.some((series) =>
      fundingTrend.some(
        (point) =>
          typeof point[series.key] === "number" &&
          Number(point[series.key]) !== 0,
      ),
    );

  const fundingBreakdown: FinancialDetailPanelFundingBreakdown = {
    heading: "Expenditure by funding source",
    state:
      displayed.entity.cells.length === 0
        ? "empty"
        : breakdownComplete
          ? "ready"
          : "incomplete",
    status:
      displayed.entity.cells.length === 0
        ? `No funding-source breakdown is available for ${displayed.year}.`
        : breakdownComplete
          ? `Funding-source breakdown for ${displayed.year} is ready.`
          : `The funding-source breakdown differs from the displayed total by ${formatBudget(Math.abs(breakdownDifference))}.`,
    items: FUNDING_SOURCES.map((fundingSource) => ({
      id: fundingSource,
      label: (
        <FundingSourceLabel
          source={fundingSource}
          variant="inline"
          showMarker={false}
        />
      ),
      value: formatBudget(amounts[fundingSource]),
      marker: null,
      color: fundingSources[fundingSource].color,
      percent:
        (Math.max(0, amounts[fundingSource]) /
          Math.max(
            1,
            ...Object.values(amounts).map((amount) => Math.max(0, amount)),
          )) *
        100,
    })),
    content: selectionScope ? (
      <p>{selectionScope}</p>
    ) : (
      <div aria-busy={fundingTrend === null || undefined}>
        {hasTrend && fundingTrend && (
          <FinancingInstrumentChart
            data={fundingTrend}
            series={FUNDING_SOURCE_TREND_SERIES}
            compact
            allowNegative
            showLegend={false}
          />
        )}
        <p
          aria-live="polite"
          className={
            hasTrend && !trendIncomplete
              ? "sr-only"
              : "mt-2 text-sm text-gray-500"
          }
        >
          {fundingTrend === null
            ? "Loading funding-source trend."
            : !hasTrend
              ? "No multi-year funding-source trend is available."
              : trendIncomplete
                ? "Some years are unavailable; gaps do not represent zero expenditure."
                : "Funding-source trend is ready."}
        </p>
      </div>
    ),
    note: breakdownComplete
      ? undefined
      : `The published total and funding-source rows differ by ${formatBudget(Math.abs(breakdownDifference))}; the total is shown as published.`,
  };

  const perimeter = cebPerimeterLine(displayed.entity.code);
  const fiscalYear =
    displayed.entity.group === "pko"
      ? `Peacekeeping fiscal year ${fiscalYearFromEnd(displayed.year).label} (July to June).`
      : undefined;
  const estimate = activeFundingSources.includes("extrabudgetary")
    ? convertedAmount(displayed.records, displayed.entity.code)
    : null;

  const notice: FinancialDetailPanelNotice | undefined = yearError
    ? {
        tone: "error",
        title: "Year unavailable",
        description: `${yearError} Showing ${displayed.year} instead.`,
      }
    : undefined;

  return (
    <DetailDrawer titleId={titleId} onClose={onClose} className="sm:w-[32rem]">
      <FinancialDetailPanel
        title={
          <DrawerTitle>
            {displayed.entity.name || displayed.entity.code}
          </DrawerTitle>
        }
        titleId={titleId}
        subtitle={showFundingBreakdown ? undefined : selectionScope}
        controls={
          <SidebarControls
            shareHash={
              selectionScope
                ? undefined
                : `secretariat-entity=${encodeURIComponent(displayed.entity.code)}`
            }
            onClose={onClose}
            closeLabel="Close entity details"
          />
        }
        total={{
          label: selectionScope ? "Selected expenditure" : "Total expenditure",
          value: formatBudget(displayed.entity.total),
          details:
            selectedPriority && selectedAmount !== null ? (
              <>
                {formatBudget(selectedAmount)} (
                {displayed.entity.total > 0
                  ? formatPercent(
                      (selectedAmount / displayed.entity.total) * 100,
                    )
                  : "Unavailable"}
                ) was spent on {selectedPriority}.
              </>
            ) : undefined,
        }}
        yearSelectorPlacement="header"
        yearSelector={
          selectionScope
            ? undefined
            : {
                years: [...years].sort((a, b) => b - a),
                selected: displayed.year,
                label: "Select year",
                onChange: (nextYear) => {
                  if (nextYear !== displayed.year) {
                    setYearError(null);
                    setRequestedYear(nextYear);
                  }
                },
                pending: requestedYear !== null,
                pendingLabel:
                  requestedYear === null
                    ? undefined
                    : `Loading ${requestedYear}…`,
              }
        }
        fundingBreakdown={showFundingBreakdown ? fundingBreakdown : undefined}
        busy={requestedYear !== null}
        statusMessage={
          requestedYear === null
            ? undefined
            : `Loading ${requestedYear} data. Showing ${displayed.year} until it is ready.`
        }
        notice={notice}
        className="bg-white sm:w-full"
      >
        {(perimeter || estimate || fiscalYear) && (
          <ul className="mt-4 space-y-1 text-sm text-gray-600">
            {fiscalYear && <li>{fiscalYear}</li>}
            {perimeter && <li>{perimeter}</li>}
            {estimate && (
              <li>
                <span className="font-medium text-gray-800">
                  Converted amount:
                </span>{" "}
                the extrabudgetary amount,{" "}
                <Src
                  kind="data"
                  from={`secretariat-overview-${displayed.year}.json records[code=${displayed.entity.code}, extrabudgetary].amount · A/80/6 (Sect. 13) table 13.4`}
                >
                  {formatBudget(estimate.amount)}
                </Src>
                , is the expenditure that the budget document reports in Swiss
                francs, converted at the budget exchange rate. The
                organization’s own report in US dollars can differ.
              </li>
            )}
          </ul>
        )}
        <FinancialPanelSection heading="Priority areas">
          <div className="space-y-3">
            {priorities.map(([label, amount]) => (
              <FinancialPanelRankedRow
                key={label}
                label={label}
                labelClassName="w-1/2"
                value={formatBudget(amount)}
              >
                <FinancialPanelBar
                  percent={
                    maxPriorityAmount > 0
                      ? Math.max(0, amount / maxPriorityAmount) * 100
                      : 0
                  }
                  color={priorityAreaColor(label)}
                />
              </FinancialPanelRankedRow>
            ))}
          </div>
        </FinancialPanelSection>
        <SecretariatBudgetBreakdown
          code={displayed.entity.code}
          year={displayed.year}
          fundingSources={activeFundingSources}
          expenditureTotal={displayed.entity.total}
        />
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
