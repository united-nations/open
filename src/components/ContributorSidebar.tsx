"use client";
import { SHOW_POOLED_FUNDS } from "@/lib/featureFlags";
import { PooledFundsProfileSection } from "@/components/PooledFundsProfileSection";
import { revenueCoverage } from "@/lib/revenueCoverage";
import { useSidebarSectionScroll } from "@/hooks/useSidebarSectionScroll";
import { useYearResource } from "@/hooks/useYearResource";
import { navigateToSidebar } from "@/hooks/useDeepLink";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import {
  CebAssessmentSidebarContent,
  useCebAssessmentHistory,
} from "@/components/CebAssessmentSidebarContent";
import { CEB_ASSESSMENTS_HASH, sumAssessments } from "@/lib/cebAssessments";
import memberStates from "@/lib/search/member-states.json";
import { KOSOVO_NOTE } from "@/components/CebNotes";

import { useCallback, useEffect, useRef, useState } from "react";
import { useGlobalYear } from "@/lib/globalYear";
import { loadYearData } from "@/lib/data";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { YearNotice } from "@/components/YearNotice";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebFrom, contributorAggregate } from "@/lib/sources/cebSrc";
import {
  calculatedBalanceKind,
  contributorOriginLabel,
  contributorFinancingPoint,
  Contributor,
  formatBudget,
  getContributionTypeOrder,
  getTotalContributions,
  isGovernmentDonor,
} from "@/lib/contributors";
import { SidebarControls } from "@/components/SidebarControls";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelHeading,
  FinancialPanelTotalRow,
  FinancialPanelBreakdownRow,
  FinancialPanelRankedRow,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { useYearRanges } from "@/lib/useYearRanges";
import {
  FinancingInstrumentChart,
  FinancingInstrumentDataPoint,
} from "@/components/charts/FinancingInstrumentChart";
import { FinancingInstrumentLabel } from "@/components/FinancingInstrumentLabel";
import {
  getFinancingInstrumentColor,
  getFinancingInstrumentLabel,
} from "@/lib/financingInstruments";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

interface ContributorTrendsData {
  meta: { years: number[] };
  aggregates: Record<
    string,
    {
      year: number;
      available?: boolean;
      financingIncomplete?: boolean;
      unresolved?: number;
      assessed: number;
      voluntary_earmarked: number;
      voluntary_unearmarked: number;
    }[]
  >;
  contributors: Record<
    string,
    {
      year: number;
      available?: boolean;
      financingIncomplete?: boolean;
      unresolved?: number;
      other: number;
      assessed: number;
      voluntary_earmarked: number;
      voluntary_unearmarked: number;
    }[]
  >;
}

interface ContributorSidebarProps {
  /** Names the contributor; the panel loads the data of the page year. */
  contributor?: Contributor;
  assessmentId?: string;
  initialSection?: "assessments";
  onClose: () => void;
}

const getContributionBreakdown = (
  contributions: Record<string, Record<string, number>>,
): Record<string, number> => {
  const breakdown: Record<string, number> = {};
  Object.values(contributions).forEach((entityContribs) => {
    Object.entries(entityContribs).forEach(([type, amount]) => {
      breakdown[type] = (breakdown[type] || 0) + amount;
    });
  });
  return breakdown;
};

const formatBudgetFixed = sharedFormatBudget;

interface ContributorStanding {
  /** 1 for the largest Member State of the year; null for other contributors. */
  rank: number | null;
  /** Member States in the data of the year. */
  memberStates: number;
  /** All revenue rows of the year, as the Total revenue of the page. */
  totalRevenue: number;
}

interface YearContributor {
  contributor: Contributor;
  /** Null for reported aggregates and calculated balances. */
  standing: ContributorStanding | null;
}

/** The UN Member State with this name or alias, if any. */
function findMemberState(name: string) {
  return memberStates.memberStates.find(
    (state) =>
      state.name === name || state.aliases.some((alias) => alias === name),
  );
}

/**
 * The share of the revenue total of the year, and for UN Member States the
 * rank among the Member States in the data. Other contributors, including
 * other governments, get no rank.
 */
function contributorStanding(
  data: Record<string, Contributor>,
  name: string,
): ContributorStanding | null {
  if (data[name].record_kind !== "reported_named") return null;
  const own = getTotalContributions(data[name].contributions);
  const isMemberState = Boolean(findMemberState(name));
  let count = 0;
  let larger = 0;
  let totalRevenue = 0;
  for (const [rowName, row] of Object.entries(data)) {
    const total = getTotalContributions(row.contributions);
    totalRevenue += total;
    if (row.record_kind !== "reported_named") continue;
    if (!findMemberState(rowName)) continue;
    count += 1;
    if (total > own) larger += 1;
  }
  return {
    rank: isMemberState ? larger + 1 : null,
    memberStates: count,
    totalRevenue,
  };
}

/** CEB's notes on names, shown in the panel of the contributor concerned. */
const CONTRIBUTOR_NAME_NOTES: Record<string, string> = {
  Kosovo: KOSOVO_NOTE,
  "Taiwan Province of China":
    "CEB notes that Chinese Taipei is World Trade Organization terminology for the territory referred to by the United Nations as Taiwan Province of China.",
};

/**
 * A note for trend years without contributor detail for this kind of
 * contributor (see revenue-coverage.json). The chart leaves them blank.
 */
function coverageGapNote(years: number[], government: boolean): string | null {
  const gaps = years.filter((year) => {
    const coverage = revenueCoverage(year);
    if (!coverage) return false;
    return government ? !coverage.government : !coverage.nonGovernment;
  });
  if (gaps.length === 0) return null;
  const span =
    gaps.length > 1 && gaps.at(-1)! - gaps[0] === gaps.length - 1
      ? `${gaps[0]}–${gaps.at(-1)}`
      : gaps.join(", ");
  return `${government ? "Government" : "Non-government"} contributor detail is unavailable for ${span}; the chart leaves ${gaps.length > 1 ? "these years" : "this year"} blank.`;
}

/** One line that explains a calculated balance, in place of the contributor text. */
function calculatedBalanceText(contributor: Contributor): string | null {
  if (contributor.record_kind !== "calculated_balance") return null;
  switch (calculatedBalanceKind(contributor.name)) {
    case "unattributed":
      return "Calculated remainder: revenue that organizations reported in their totals but not under any contributor or contributor category.";
    case "not-itemized":
      return "Calculated remainder: the part of a category total that organizations reported without naming the contributors.";
    case null:
      // A new balance name fails the data check
      // (src/lib/tests/calculatedBalances.test.mjs); the panel stays usable.
      return "Calculated remainder between the totals that organizations reported and their contributor detail.";
  }
}

function formatShare(share: number): string {
  const percent = share * 100;
  if (percent > 0 && percent < 0.1) return "<0.1%";
  return `${percent.toFixed(percent < 10 ? 1 : 0)}%`;
}

export function ContributorSidebar({
  contributor,
  assessmentId,
  initialSection,
  onClose,
}: ContributorSidebarProps) {
  const [showAllEntities, setShowAllEntities] = useState(false);

  // Year selection
  const yearRanges = useYearRanges();
  const availableYears =
    initialSection === "assessments"
      ? [...yearRanges.cebAssessments.years].reverse()
      : [...yearRanges.donors.years].reverse();
  const selectedYear = useGlobalYear();
  const hasYearData = availableYears.includes(selectedYear);
  const hasDonorYear = yearRanges.donors.years.includes(selectedYear);
  const assessmentHistory = useCebAssessmentHistory(
    assessmentId,
    contributor?.record_kind === "reported_aggregate" ||
      contributor?.record_kind === "calculated_balance"
      ? undefined
      : contributor?.name,
  );
  const assessmentContributor = assessmentHistory.value?.find(
    ({ name }) => name,
  );
  const revenueName = contributor?.name ?? assessmentContributor?.name;
  const revenueAliases = assessmentContributor?.aliases;
  const title = revenueName ?? "Assessed contributor";
  const loadYear = useCallback(async (): Promise<YearContributor | null> => {
    const data = await loadYearData<Record<string, Contributor>>(
      "donors",
      selectedYear,
    );
    const name = [revenueName, ...(revenueAliases ?? [])].find(
      (candidate) => candidate && Object.hasOwn(data, candidate),
    );
    if (!name) return null;
    return {
      contributor: { ...data[name], name },
      standing: contributorStanding(data, name),
    };
  }, [selectedYear, revenueName, revenueAliases]);
  const {
    value: yearResult,
    loading: loadingYear,
    error: yearError,
  } = useYearResource<YearContributor | null>(
    `${revenueName}-${selectedYear}`,
    null,
    !revenueName || !hasDonorYear,
    loadYear,
    null,
  );
  const yearContributor = yearResult?.contributor ?? null;
  const standing = yearResult?.standing ?? null;

  // Trends data for chart
  const [trendsData, setTrendsData] = useState<FinancingInstrumentDataPoint[]>(
    [],
  );
  const trendYears = trendsData.map(({ year }) => Number(year));

  const focusTrapRef = useRef<HTMLDivElement>(null);
  useSidebarSectionScroll(
    focusTrapRef,
    initialSection,
    !loadingYear && !assessmentHistory.loading,
  );

  // Fetch contributor trends data on mount
  const trendName = yearContributor?.name ?? revenueName;
  const trendCategory = contributor?.category ?? yearContributor?.category;
  useEffect(() => {
    if (!trendName) return;
    let active = true;
    fetch(`${basePath}/data/contributor-trends.json`)
      .then((res) => res.json())
      .then((data: ContributorTrendsData) => {
        const contributorData = data.contributors[trendName];
        if (active) {
          setTrendsData(
            (contributorData ?? []).map((item) =>
              contributorFinancingPoint(
                item,
                !(
                  revenueCoverage(item.year)?.government === false &&
                  trendCategory === "Government"
                ),
              ),
            ),
          );
        }
      })
      .catch(() => {
        if (active) setTrendsData([]);
      });
    return () => {
      active = false;
    };
  }, [trendName, trendCategory]);

  if (!contributor && !assessmentId) return null;

  // Use year-specific data when available
  const displayContributor = yearContributor;
  const totalContributions = getTotalContributions(
    displayContributor?.contributions ?? {},
  );
  const breakdown = getContributionBreakdown(
    displayContributor?.contributions ?? {},
  );
  const breakdownEntries = Object.entries(breakdown).sort(
    (a, b) => getContributionTypeOrder(a[0]) - getContributionTypeOrder(b[0]),
  );

  const entityContributions = Object.entries(
    displayContributor?.contributions ?? {},
  )
    .map(([entity, types]) => {
      const total = Object.values(types).reduce((sum, val) => sum + val, 0);
      return {
        entity,
        total,
        typeBreakdown: types,
      };
    })
    .sort((a, b) => b.total - a.total);

  // The note on the two assessed figures shows only when both are shown and
  // they differ as displayed.
  const assessmentRows =
    assessmentHistory.value?.find((point) => point.year === selectedYear)
      ?.rows ?? [];
  const payable =
    assessmentRows.length > 0 ? sumAssessments(assessmentRows).assessed : null;
  const assessedDiffers =
    payable !== null &&
    payable.value !== null &&
    (breakdown.Assessed ?? 0) !== 0 &&
    formatBudget(payable.value) !== formatBudget(breakdown.Assessed ?? 0);
  const trendGapNote = coverageGapNote(
    trendYears,
    trendCategory === "Government",
  );

  // Years for which CEB has no detail for this kind of contributor: their
  // revenue is in the Unattributed balance.
  const yearCoverage = revenueCoverage(selectedYear);
  const detailGap =
    trendCategory === "Government"
      ? yearCoverage?.government === false
        ? "government"
        : null
      : trendCategory && yearCoverage?.nonGovernment === false
        ? "non-government"
        : null;
  const trendChart =
    trendsData.length > 0 ? (
      <div className="mt-3">
        <FinancingInstrumentChart
          data={trendsData}
          allowNegative
          compact
          showLegend={false}
        />
        {trendGapNote && (
          <p className="mt-1 text-xs leading-relaxed text-gray-500">
            {trendGapNote}
          </p>
        )}
      </div>
    ) : null;

  // A Member State is also a location: link to the expenditure there (the
  // location panel links back here).
  const memberState = revenueName ? findMemberState(revenueName) : undefined;
  const locationLink = memberState && (
    <button
      type="button"
      className="text-un-blue underline underline-offset-2 hover:text-un-blue-dark"
      onClick={() => navigateToSidebar("country", memberState.iso3)}
    >
      UN System expenditure in {memberState.name}
    </button>
  );

  const sidebarTitleId = `contributor-sidebar-title`;
  const assessmentContent =
    assessmentId || assessmentHistory.value?.some(({ rows }) => rows.length) ? (
      <CebAssessmentSidebarContent
        resource={assessmentHistory}
        year={selectedYear}
      />
    ) : null;

  return (
    <DetailDrawer
      titleId={sidebarTitleId}
      onClose={onClose}
      ref={focusTrapRef}
      swipeToClose
      className="overflow-hidden sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <FinancialDetailPanel
        contentClassName="sidebar-scroll-content"
        title={<DrawerTitle>{title}</DrawerTitle>}
        titleId={sidebarTitleId}
        className="sm:w-full"
        controls={
          <>
            <PanelYearSelector years={availableYears} />
            <SidebarControls
              shareHash={
                assessmentId
                  ? `${CEB_ASSESSMENTS_HASH}=${encodeURIComponent(assessmentId)}`
                  : `donor=${encodeURIComponent(title)}`
              }
              onClose={onClose}
              closeLabel="Close sidebar"
            />
          </>
        }
      >
        <div className="relative space-y-6">
          {!hasYearData && (
            <YearNotice
              year={selectedYear}
              years={availableYears}
              what={
                initialSection === "assessments"
                  ? "Assessment data"
                  : "Contribution data"
              }
            />
          )}
          {displayContributor?.record_kind === "reported_aggregate" && (
            <p className="text-sm text-gray-600">
              {contributorOriginLabel(displayContributor.record_kind)}
            </p>
          )}
          {revenueName && CONTRIBUTOR_NAME_NOTES[revenueName] && (
            <p className="text-xs text-gray-500">
              {CONTRIBUTOR_NAME_NOTES[revenueName]}
            </p>
          )}
          {displayContributor &&
            displayContributor.categories &&
            displayContributor.categories.length > 1 && (
              <div className="space-y-2 text-sm">
                <FinancialPanelHeading subheading>
                  CEB contributor categories
                </FinancialPanelHeading>
                {displayContributor.categories.map((category) => (
                  <FinancialPanelTotalRow
                    key={category}
                    label={category}
                    value={formatBudget(
                      getTotalContributions(
                        displayContributor.categoryContributions?.[category] ??
                          {},
                      ),
                    )}
                  />
                ))}
              </div>
            )}
          <DelayedChartLoading
            pending={loadingYear && !initialSection}
            requestKey={selectedYear}
          />
          {revenueName && hasDonorYear && !displayContributor && (
            <div className="space-y-3">
              {loadingYear ? (
                <p className="text-sm text-gray-500 italic">Loading…</p>
              ) : yearError ? (
                <p className="text-sm text-gray-500 italic">
                  Data could not be loaded for {selectedYear}.
                </p>
              ) : detailGap ? (
                <div
                  role="status"
                  className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700"
                >
                  <p>
                    The CEB data have no {detailGap} contributor detail for{" "}
                    {selectedYear}. Revenue from {detailGap} contributors in{" "}
                    {selectedYear} is under Unattributed.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateToSidebar("donor", "Unattributed")}
                    className="mt-2 rounded-full bg-white px-3 py-1 font-medium text-un-blue-text ring-1 ring-gray-300 hover:ring-un-blue focus-visible:outline-2 focus-visible:outline-un-blue"
                  >
                    Show Unattributed
                  </button>
                </div>
              ) : (
                <p className="text-sm text-gray-500 italic">
                  No contributions from {title} are recorded for {selectedYear}.
                </p>
              )}
              {!loadingYear && locationLink && (
                <p className="text-xs text-gray-500">{locationLink}</p>
              )}
              {!loadingYear && trendChart}
            </div>
          )}
          {displayContributor && (
            <>
              {!isGovernmentDonor(displayContributor.status) &&
                displayContributor.category &&
                displayContributor.category !== "Non-Government" &&
                displayContributor.category !== "Multiple categories" && (
                  <div>
                    <span className="text-sm font-semibold text-gray-900">
                      Category
                    </span>
                    <div className="mt-0.5">
                      <span className="inline-block rounded-full bg-slate-200 px-3 py-1 text-sm font-medium text-slate-700">
                        {displayContributor.category}
                      </span>
                    </div>
                  </div>
                )}

              <div>
                <FinancialPanelTotalRow
                  label={
                    calculatedBalanceText(displayContributor)
                      ? `Amount in ${selectedYear}`
                      : `Contributions recorded in ${selectedYear}`
                  }
                  value={
                    <SrcAggregate
                      partsId={partsId(
                        "ceb-contributors",
                        displayContributor.name,
                        selectedYear,
                      )}
                      from={cebFrom(
                        "donors",
                        selectedYear,
                        `[${JSON.stringify(displayContributor.name)}].contributions (sum)`,
                      )}
                      build={() =>
                        contributorAggregate(
                          selectedYear,
                          displayContributor,
                          displayContributor.contributions,
                          totalContributions,
                        )
                      }
                    >
                      {formatBudget(totalContributions)}
                    </SrcAggregate>
                  }
                />
                <p className="mt-1 text-xs leading-relaxed text-gray-500">
                  {calculatedBalanceText(displayContributor) ?? (
                    <>
                      Revenue that UN System organizations recorded from this
                      contributor for the year. It can include amounts not yet
                      paid.
                    </>
                  )}
                  {locationLink && <> {locationLink}</>}
                </p>
                {standing && (
                  <p className="mt-2 text-sm text-gray-700">
                    {standing.rank !== null && (
                      <>
                        Rank {standing.rank} of {standing.memberStates} Member
                        States with recorded revenue ·{" "}
                      </>
                    )}
                    {formatShare(totalContributions / standing.totalRevenue)} of
                    total revenue ({formatBudget(standing.totalRevenue)})
                  </p>
                )}

                <div className="mt-4">
                  <FinancialPanelHeading subheading>
                    By financing instrument
                  </FinancialPanelHeading>
                  <div className="mt-2 space-y-2">
                    {breakdownEntries.map(([type, amount]) => (
                      <FinancialPanelBreakdownRow
                        key={type}
                        label={
                          <FinancingInstrumentLabel
                            type={type}
                            showMarker={false}
                          />
                        }
                        value={formatBudget(amount)}
                        color={getFinancingInstrumentColor(type)}
                        percent={
                          (Math.max(0, amount) /
                            Math.max(
                              1,
                              ...breakdownEntries.map(([, value]) =>
                                Math.max(0, value),
                              ),
                            )) *
                          100
                        }
                      />
                    ))}
                  </div>
                  {assessedDiffers && (
                    <p className="mt-2 text-xs leading-relaxed text-gray-500">
                      Assessed contributions payable, below, come from a
                      separate CEB dataset with different organization coverage.
                    </p>
                  )}
                  {trendChart}
                </div>

                <div className="mt-4">
                  <FinancialPanelHeading subheading>
                    By organization
                  </FinancialPanelHeading>
                  <div className="mt-2 space-y-1.5">
                    {(() => {
                      const displayedEntities = showAllEntities
                        ? entityContributions
                        : entityContributions.slice(0, 10);
                      const maxTotal = Math.max(
                        ...entityContributions.map((c) => c.total),
                      );

                      return (
                        <>
                          {displayedEntities.map((contrib) => {
                            const typeEntries = Object.entries(
                              contrib.typeBreakdown,
                            ).sort(
                              (a, b) =>
                                getContributionTypeOrder(a[0]) -
                                getContributionTypeOrder(b[0]),
                            );
                            const normalizedWidth =
                              (contrib.total / maxTotal) * 100;

                            return (
                              <FinancialPanelRankedRow
                                key={contrib.entity}
                                label={contrib.entity}
                                value={formatBudgetFixed(contrib.total)}
                                onClick={() =>
                                  navigateToSidebar("entity", contrib.entity)
                                }
                              >
                                <Tooltip delayDuration={200}>
                                  <TooltipTrigger asChild>
                                    <div className="flex flex-1 cursor-help flex-col gap-px">
                                      <FinancialPanelBar
                                        percent={normalizedWidth}
                                        segments={typeEntries
                                          .filter(([, amount]) => amount > 0)
                                          .map(([type, amount]) => ({
                                            id: type,
                                            percent:
                                              (amount / contrib.total) * 100,
                                            color:
                                              getFinancingInstrumentColor(type),
                                          }))}
                                      />
                                    </div>
                                  </TooltipTrigger>
                                  <TooltipContent
                                    side="top"
                                    className="border border-slate-200 bg-white text-slate-800 shadow-lg"
                                  >
                                    <div className="space-y-1 text-xs">
                                      <p className="font-medium">
                                        {contrib.entity}
                                      </p>
                                      {typeEntries.map(([type, amount]) => (
                                        <div
                                          key={type}
                                          className="flex items-center justify-between gap-4"
                                        >
                                          <span className="flex items-center gap-1.5">
                                            <span
                                              className="h-2 w-2 rounded-full"
                                              style={{
                                                backgroundColor:
                                                  getFinancingInstrumentColor(
                                                    type,
                                                  ),
                                              }}
                                            />
                                            {getFinancingInstrumentLabel(type)}
                                          </span>
                                          <span className="font-medium">
                                            {formatBudgetFixed(amount)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </TooltipContent>
                                </Tooltip>
                              </FinancialPanelRankedRow>
                            );
                          })}

                          {!showAllEntities &&
                            entityContributions.length > 10 && (
                              <button
                                onClick={() => setShowAllEntities(true)}
                                className="mt-2 text-xs text-gray-600 underline hover:text-gray-900"
                              >
                                Show all {entityContributions.length}{" "}
                                organizations
                              </button>
                            )}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>
            </>
          )}
          {assessmentContent}
          {SHOW_POOLED_FUNDS && revenueName && (
            <PooledFundsProfileSection
              kind="contributor"
              name={revenueName}
              year={selectedYear}
            />
          )}
        </div>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
