"use client";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import { TREEMAP_ROW_BAND_HEIGHT } from "@/components/charts/treemapSizing";
import { SectionHeading } from "@/components/ContentHeading";
import { SHOW_REGULAR_BUDGET_OUTSTANDING } from "@/lib/featureFlags";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { SourceCalculation } from "@/components/SourceCalculation";
import { formatAssessmentRate } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { PaymentChartScaleProvider } from "@/components/PaymentChartScale";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
  type GroupedTreemapTooltipContext,
} from "@un-eosg/ui/components/grouped-treemap";
import { useEffect, useMemo, useState } from "react";
import { YearNotice } from "@/components/YearNotice";
import { useGlobalYear } from "@/lib/globalYear";
import { RegularBudgetPaymentTimelineCard } from "@/components/RegularBudgetPaymentTimelineCard";
import { RegularBudgetPaymentStatusTrends } from "@/components/RegularBudgetPaymentStatusTrends";
import { useYearRanges } from "@/lib/useYearRanges";
import type {
  RegularBudgetContributor,
  RegularBudgetContributorsData,
  RegularBudgetPaymentStatus,
} from "@/types";

import {
  REGULAR_BUDGET_STATUS_ORDER as STATUS_ORDER,
  REGULAR_BUDGET_STATUS_STYLES as STATUS_STYLES,
  formatAssessmentCurrency as formatCurrency,
  formatAssessmentDate as formatDate,
  regularBudgetAssessmentSources,
} from "@/lib/regularBudgetContributors";
import { RegularBudgetContributorSidebar } from "@/components/RegularBudgetContributorSidebar";
import { RegularBudgetOutstandingView } from "@/components/RegularBudgetOutstandingView";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

function statusCount(
  data: RegularBudgetContributorsData,
  status: RegularBudgetPaymentStatus,
): number {
  if (status === "paid_on_time") return data.meta.paid_on_time_count;
  if (status === "paid_late") return data.meta.paid_late_count;
  return data.meta.not_paid_in_full_count;
}

function matchesContributor(name: string, query: string): boolean {
  return name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

function ContributorTooltip({
  context,
  asOf,
  data,
}: {
  context: GroupedTreemapTooltipContext<
    RegularBudgetPaymentStatus,
    never,
    RegularBudgetContributor,
    never
  >;
  asOf: string;
  data: RegularBudgetContributorsData;
}) {
  const contributor = context.leaf.data;
  if (!contributor) return null;
  const status = STATUS_STYLES[contributor.payment_status];
  const paymentDetail =
    contributor.payment_status === "not_paid_in_full"
      ? `Not listed as paid in full as of ${formatDate(asOf)}`
      : contributor.payment_date
        ? `${status.label} on ${formatDate(contributor.payment_date)}`
        : status.label;

  return (
    <FinancialTooltip
      title={contributor.name}
      total={{
        label: "Assessment",
        value: formatCurrency(contributor.assessment_amount),
      }}
      rows={[
        {
          label: "Assessment rate",
          value: formatAssessmentRate(contributor.assessment_rate),
        },
      ]}
      notes={
        <>
          <p>{paymentDetail}</p>
          <SourceReferenceLinks
            references={regularBudgetAssessmentSources(contributor, data)}
          />
        </>
      }
      actionHint="Click to explore details"
    />
  );
}

export function RegularBudgetContributorsTreemap() {
  const years = useYearRanges().regularBudgetContributors;
  const selectedYear = useGlobalYear();
  const hasYear = years.years.includes(selectedYear);
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadedData, setLoadedData] =
    useState<RegularBudgetContributorsData | null>(null);
  const [loadError, setLoadError] = useState<{
    year: number;
    message: string;
  } | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [sidebarYear, setSidebarYear] = useState<number | undefined>();
  const [pending, setPending] = useDeepLink({
    hashPrefix: "regular-budget-contributor",
    onNavigateAway: () => {
      setSelectedName(null);
      setSidebarYear(undefined);
    },
  });
  const activeName =
    pending && loadedData?.contributors.some((item) => item.name === pending)
      ? pending
      : selectedName;
  const data = loadedData;
  const matchingAssessments = (data?.contributors ?? []).filter(
    (item) =>
      !hiddenGroups.includes(item.payment_status) &&
      matchesContributor(item.name, searchQuery),
  );
  const matchingTotal = matchingAssessments.reduce(
    (sum, item) => sum + item.assessment_amount,
    0,
  );
  const printedTotal = data?.meta.assessment_source_control;
  const hasPrintedTotal =
    !searchQuery.trim() &&
    !hiddenGroups.length &&
    printedTotal?.amount === matchingTotal;
  const error = loadError?.year === selectedYear ? loadError.message : null;
  const loading = data === null && error === null;

  useEffect(() => {
    if (!hasYear) return;
    const controller = new AbortController();
    fetch(`${basePath}/data/regular-budget-contributors-${selectedYear}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Failed to load regular-budget data for ${selectedYear}`,
          );
        }
        return response.json() as Promise<RegularBudgetContributorsData>;
      })
      .then((payload) => {
        if (!controller.signal.aborted) setLoadedData(payload);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setLoadError({
          year: selectedYear,
          message:
            reason instanceof Error ? reason.message : "Failed to load data",
        });
      });
    return () => controller.abort();
  }, [selectedYear, hasYear]);

  const rows = useMemo(() => {
    if (!data) return [];
    return STATUS_ORDER.map((status) => ({
      key: status,
      label: STATUS_STYLES[status].label,
      labelColor: STATUS_STYLES[status].textColor,
      color: STATUS_STYLES[status].color,
      data: status,
      leaves: data.contributors
        .filter(
          (contributor) =>
            contributor.payment_status === status &&
            Number.isFinite(contributor.assessment_amount) &&
            contributor.assessment_amount > 0,
        )
        .sort(
          (a, b) =>
            b.assessment_amount - a.assessment_amount ||
            a.name.localeCompare(b.name),
        )
        .map((contributor) => ({
          key: contributor.name,
          label: contributor.name,
          value: contributor.assessment_amount,
          color: STATUS_STYLES[contributor.payment_status].color,
          paleFill: contributor.payment_status === "not_paid_in_full",
          textColor: STATUS_STYLES[contributor.payment_status].textColor,
          borderColor: STATUS_STYLES[contributor.payment_status].borderColor,
          data: contributor,
          onActivate: () => {
            setSidebarYear(data.meta.year);
            setPending(null);
            setSelectedName(contributor.name);
            replaceToSidebar("regular-budget-contributor", contributor.name);
          },
        })),
    })).filter((row) => row.leaves.length > 0) satisfies GroupedTreemapRow<
      RegularBudgetPaymentStatus,
      never,
      RegularBudgetContributor,
      never
    >[];
  }, [data, setPending]);

  return (
    <div
      id="regular-budget-contributors"
      className="relative w-full scroll-mt-40"
    >
      {SHOW_REGULAR_BUDGET_OUTSTANDING && (
        <SectionHeading anchor="regular-budget-contributors" className="mb-3">
          Assessed contributions
        </SectionHeading>
      )}
      {!hasYear && (
        <YearNotice
          year={selectedYear}
          years={years.years}
          what="Regular budget assessment data"
        />
      )}
      {hasYear && (
        <DelayedChartLoading
          pending={loadedData?.meta.year !== selectedYear}
          requestKey={selectedYear}
        />
      )}
      {hasYear && data && (
        <>
          <GroupedTreemap<
            RegularBudgetPaymentStatus,
            never,
            RegularBudgetContributor,
            never
          >
            interactiveTooltip
            filterControls={
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Payment statuses"
              >
                {STATUS_ORDER.map((status) => {
                  const style = STATUS_STYLES[status];
                  return (
                    <LegendLabel
                      key={status}
                      label={`${style.label} (${statusCount(data, status)})`}
                      color={style.color}
                      selected={!hiddenGroups.includes(status)}
                      onToggle={() =>
                        setHiddenGroups((current) =>
                          current.includes(status)
                            ? current.filter((key) => key !== status)
                            : [...current, status],
                        )
                      }
                    />
                  );
                })}
              </div>
            }
            rows={rows
              .filter((row) => !hiddenGroups.includes(row.key))
              .map((row) => ({
                ...row,
                value: (data?.contributors ?? [])
                  .filter(
                    (item) =>
                      item.payment_status === row.key &&
                      matchesContributor(item.name, searchQuery),
                  )
                  .reduce((sum, item) => sum + item.assessment_amount, 0),
              }))}
            search={{
              value: searchQuery,
              onChange: setSearchQuery,
              label: "Search Member States",
              placeholder: "Search Member States...",
              predicate: (leafLabel, _subgroupLabel, _rowLabel, query) =>
                matchesContributor(leafLabel, query),
            }}
            summaries={[
              {
                key: "net",
                label: searchQuery ? "Matching total" : "Total",
                value: (
                  <Tooltip
                    interactive
                    width={380}
                    content={
                      <SourceCalculation
                        amount={matchingTotal}
                        references={
                          hasPrintedTotal && printedTotal
                            ? [
                                {
                                  ...data.meta.sources.assessment_document,
                                  pdfPage: printedTotal.pdfPage,
                                  pdfPageScope: "row",
                                  rowLabel: "Total",
                                  columnHeader: printedTotal.column,
                                  operand: {
                                    amount: printedTotal.amount,
                                    currency: "USD",
                                  },
                                },
                              ]
                            : matchingAssessments.flatMap((item) =>
                                regularBudgetAssessmentSources(item, data),
                              )
                        }
                      />
                    }
                  >
                    <SrcAggregate
                      partsId={partsId(
                        "contributor-rows",
                        "regular-budget",
                        data.meta.year,
                        searchQuery,
                        hiddenGroups.join("+"),
                      )}
                      from={`regular-budget-contributors-${data.meta.year}.json · contributors[].assessment_amount (sum)`}
                      build={() =>
                        budgetRowsAggregate(
                          `Regular budget assessments ${data.meta.year}, as shown`,
                          matchingTotal,
                          matchingAssessments.map((item) => ({
                            label: item.name,
                            amount: item.assessment_amount,
                            references: regularBudgetAssessmentSources(
                              item,
                              data,
                            ),
                          })),
                          !searchQuery.trim() && !hiddenGroups.length
                            ? {
                                value: data.meta.assessment_total,
                                from: `regular-budget-contributors-${data.meta.year}.json · meta.assessment_total`,
                              }
                            : undefined,
                        )
                      }
                    >
                      <span tabIndex={0} className="cursor-help">
                        {formatCurrency(matchingTotal)}
                      </span>
                    </SrcAggregate>
                  </Tooltip>
                ),
              },
            ]}
            totalLabel="Total"
            layout={{
              rowOrder: "input",
              consolidateSmallRows: false,
              leafGap: 2,
            }}
            plotClassName="h-[560px] sm:h-[680px] lg:h-[780px]"
            rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
            selectedId={activeName}
            formatValue={(value) => formatCurrency(value)}
            formatAccessibleValue={(value) => formatCurrency(value)}
            showLeafValues
            renderTooltip={(context) => (
              <ContributorTooltip
                context={context}
                asOf={data.meta.as_of}
                data={data}
              />
            )}
            emptyContent={
              <div className="flex h-full items-center justify-center">
                <p className="text-sm text-gray-500">
                  No Member States match the selected statuses and search.
                </p>
              </div>
            }
          />
        </>
      )}

      {hasYear && loading && (
        <div className="flex h-[560px] items-center justify-center bg-gray-100 sm:h-[680px] lg:h-[780px]">
          <p className="text-sm text-gray-500">
            Loading regular-budget assessments...
          </p>
        </div>
      )}
      {hasYear && !loading && error && (
        <div className="flex h-80 items-center justify-center bg-gray-100 px-6 text-center">
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}
      {hasYear && activeName && data && (
        <RegularBudgetContributorSidebar
          key={`${activeName}-${pending ? selectedYear : (sidebarYear ?? selectedYear)}`}
          name={activeName}
          initialData={data}
          initialYear={pending ? selectedYear : sidebarYear}
          years={years.years}
          onClose={() => {
            setSelectedName(null);
            setSidebarYear(undefined);
            setPending(null);
            clearSidebarHash();
          }}
        />
      )}
      <PaymentChartScaleProvider>
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-x-6 lg:gap-y-0">
          <RegularBudgetPaymentStatusTrends
            headingLevel={SHOW_REGULAR_BUDGET_OUTSTANDING ? "h3" : "h2"}
          />
          <RegularBudgetPaymentTimelineCard
            headingLevel={SHOW_REGULAR_BUDGET_OUTSTANDING ? "h3" : "h2"}
          />
        </div>
      </PaymentChartScaleProvider>
      {SHOW_REGULAR_BUDGET_OUTSTANDING && (
        <RegularBudgetOutstandingView
          onSelect={(name, year) => {
            setPending(null);
            setSidebarYear(year);
            setSelectedName(name);
            replaceToSidebar("regular-budget-contributor", name);
          }}
        />
      )}
    </div>
  );
}
