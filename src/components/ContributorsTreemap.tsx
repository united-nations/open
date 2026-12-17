"use client";
import { useChartSearch } from "@/hooks/useChartSearch";
import { CONTROL_ROW_CLASS } from "@/lib/controlRow";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { revenueCoverage } from "@/lib/revenueCoverage";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { CEB_ASSESSMENTS_HASH } from "@/lib/cebAssessments";
import { ColorKeyDisclosure } from "@/components/ColorKeyDisclosure";
import { KEY_ACTIVE_GROUP_COLOR, keyLabelColor } from "@/lib/colorKey";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "@/components/OrganizationHierarchySelect";
import { useYearResource } from "@/hooks/useYearResource";
import { loadStaticData, loadYearData } from "@/lib/data";
import type { Entity } from "@/types";
import { withQueryParam } from "@/lib/urlParams";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ContributorSidebar } from "@/components/ContributorSidebar";
import { YearNotice } from "@/components/YearNotice";
import { UnknownValueNotice } from "@/components/UnknownValueNotice";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import {
  contributorCategoryViews,
  availableContributionTypes,
  CONTRIBUTION_TYPES,
  type Contributor,
  type ContributorData,
  formatBudget,
  getContributionTypeOrder,
  getDisplayName,
  getTotalContributions,
  isGovernmentDonor,
  isUnattributed,
} from "@/lib/contributors";
import {
  FINANCING_INSTRUMENT_TOOLTIPS,
  getFinancingInstrumentLabel,
  getFinancingInstrumentColor,
} from "@/lib/financingInstruments";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { useListOptions } from "@/hooks/useListOptions";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const emptyMetadata: Entity[] = [];
const loadMetadata = () => loadStaticData<Entity[]>("entities.json");

type ContributorRow = "government" | "non-government" | "unattributed";

/** Financing instruments with a light fill: dark labels on them. */
const LIGHT_FINANCING_INSTRUMENTS = ["Other"];

const ROWS: Record<
  ContributorRow,
  { label: string; color: string; textColor: string }
> = {
  government: {
    label: "Government",
    color: "var(--color-un-blue)",
    textColor: "#ffffff",
  },
  "non-government": {
    label: "Non-Government",
    color: "var(--color-smoky)",
    textColor: "#ffffff",
  },
  unattributed: {
    label: "Unattributed",
    color: "var(--color-dusty-gray)",
    textColor: "#ffffff",
  },
};

function getContributionBreakdown(
  contributions: Record<string, Record<string, number>>,
): Record<string, number> {
  const breakdown: Record<string, number> = {};
  Object.values(contributions).forEach((entityContributions) => {
    Object.entries(entityContributions).forEach(([type, amount]) => {
      breakdown[type] = (breakdown[type] ?? 0) + amount;
    });
  });
  return breakdown;
}

function describeSignedBreakdown(
  breakdown: readonly (readonly [string, number])[],
  netTotal: number,
): string {
  const instruments = breakdown
    .map(
      ([type, value]) =>
        `${getFinancingInstrumentLabel(type)}: ${formatBudget(value)}${value < 0 ? " (negative adjustment)" : ""}`,
    )
    .join("; ");
  return `Revenue including signed adjustments: ${formatBudget(netTotal)}. Financing instruments: ${instruments}.`;
}

const ORGANIZATION_PARAM = "organization";

export function ContributorsTreemap() {
  const chartSearch = useChartSearch("contributors");
  const listOptions = useListOptions();
  const yearRanges = useYearRanges();
  const years = yearRanges.donors.years;
  const [contributors, setContributors] = useState<Contributor[]>([]);
  const [selectedContributor, setSelectedContributor] =
    useState<Contributor | null>(null);
  const [loading, setLoading] = useState(true);
  // The organization filter is kept in `?organization=` (replaceState, so
  // Back still leaves the page or closes the panel). The treemap draws
  // nothing before its data loads, so reading the URL on the first client
  // render gives the same hydrated HTML.
  const [organization, setOrganizationState] = useState(() =>
    typeof window === "undefined"
      ? "all"
      : (new URLSearchParams(window.location.search)
          .get(ORGANIZATION_PARAM)
          ?.trim() ??
          "all") ||
        "all",
  );
  const setOrganization = useCallback((next: string) => {
    setOrganizationState(next);
    const href = withQueryParam(
      window.location.href,
      ORGANIZATION_PARAM,
      next === "all" ? null : next,
    );
    window.history.replaceState(window.history.state, "", href);
  }, []);
  // While the financing key is open (or previewed), tiles are colored by
  // financing instrument instead of by contributor group.
  const [byFunding, setByFunding] = useState(false);
  const { value: metadata, loading: loadingMetadata } = useYearResource(
    "contributor-organization-metadata",
    emptyMetadata,
    false,
    loadMetadata,
    emptyMetadata,
  );
  const [selectedFunding, setSelectedFunding] = useState<string[]>(() =>
    CONTRIBUTION_TYPES.map(({ type }) => type),
  );
  const selectedYear = useGlobalYear();
  const hasYearData = years.includes(selectedYear);
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink({
    hashPrefix: "donor",
    onNavigateAway: () => setSelectedContributor(null),
  });
  const [assessmentLink, setAssessmentLink] = useDeepLink({
    hashPrefix: CEB_ASSESSMENTS_HASH,
  });
  const assessmentId = assessmentLink ?? undefined;

  // A name that is not in the page year (or a page year without data)
  // still opens the panel: the panel says why there is no amount for the
  // year. The contributor's identity comes from the latest year or, for
  // contributors of earlier years only, from the trend data. A name that is
  // in no year gives a short message.
  const [unknownDonor, setUnknownDonor] = useState<string | null>(null);
  const resolveOtherYear = useCallback(
    async (name: string): Promise<Contributor | null> => {
      const latest = await loadYearData<Record<string, ContributorData>>(
        "donors",
        Math.max(...years),
      );
      if (Object.hasOwn(latest, name)) {
        const info = latest[name];
        return {
          ...info,
          name,
          category:
            info.category ||
            (isGovernmentDonor(info.status) ? "Government" : "Non-Government"),
        };
      }
      const trends = await loadStaticData<{
        meta: { governmentContributors: string[] };
        contributors: Record<string, unknown>;
      }>("contributor-trends.json");
      if (!Object.hasOwn(trends.contributors, name)) return null;
      const government = trends.meta.governmentContributors.includes(name);
      // The status only places the contributor in the government or the
      // non-government group; the panel reads the year data itself.
      return {
        name,
        status: government ? "member" : "organization",
        category: government ? "Government" : "Non-Government",
        contributions: {},
      };
    },
    [years],
  );

  useEffect(() => {
    if (!pendingDeepLink) return;
    if (hasYearData && (loading || loadedYear !== selectedYear)) return;
    const contributor = hasYearData
      ? contributors.find((candidate) => candidate.name === pendingDeepLink)
      : undefined;
    if (contributor) {
      setUnknownDonor(null);
      setSelectedContributor(contributor);
      setPendingDeepLink(null);
      return;
    }
    let current = true;
    resolveOtherYear(pendingDeepLink).then((resolved) => {
      if (!current) return;
      if (resolved) {
        setUnknownDonor(null);
        setSelectedContributor(resolved);
      } else {
        setUnknownDonor(pendingDeepLink);
        setSelectedContributor(null);
        clearSidebarHash();
      }
      setPendingDeepLink(null);
    });
    return () => {
      current = false;
    };
  }, [
    contributors,
    hasYearData,
    loading,
    loadedYear,
    pendingDeepLink,
    resolveOtherYear,
    selectedYear,
    setPendingDeepLink,
  ]);

  useEffect(() => {
    if (!hasYearData) {
      setContributors([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetch(`${basePath}/data/donors-${selectedYear}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok)
          throw new Error(`Failed to load ${selectedYear} data`);
        return response.json() as Promise<Record<string, ContributorData>>;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setContributors(
          Object.entries(data).map(([name, info]) => ({
            ...info,
            name,
            status: info.status,
            category:
              info.category ||
              (isGovernmentDonor(info.status)
                ? "Government"
                : "Non-Government"),
            contributions: info.contributions,
            is_other: info.is_other,
          })),
        );
        setLoadedYear(selectedYear);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        console.error("Failed to load donors data:", reason);
        setContributors([]);
        setLoading(false);
      });
    return () => controller.abort();
  }, [hasYearData, selectedYear]);

  const open = useCallback(
    (contributor: Contributor) => {
      setAssessmentLink(null);
      setSelectedContributor(
        contributors.find((item) => item.name === contributor.name) ??
          contributor,
      );
      replaceToSidebar("donor", contributor.name);
    },
    [contributors, setAssessmentLink],
  );

  const organizationGroups = useMemo(
    () =>
      organizationHierarchyGroups(
        contributors.flatMap((contributor) =>
          Object.keys(contributor.contributions),
        ),
        metadata,
      ),
    [contributors, metadata],
  );
  const organizationGroup = organizationGroups.find(
    (group) => group.id === organization,
  );
  const organizationLabel = organizationGroup?.label ?? organization;
  const organizationUnavailable =
    organization !== "all" &&
    !organizationGroup &&
    !organizationGroups.some((group) => group.children.includes(organization));

  const signedContributors = useMemo(
    () =>
      contributors.flatMap(contributorCategoryViews).map((contributor) => ({
        ...contributor,
        contributions: Object.fromEntries(
          Object.entries(contributor.contributions)
            .filter(
              ([entity]) =>
                organization === "all" ||
                entity === organization ||
                organizationGroup?.children.includes(entity),
            )
            .map(([entity, amounts]) => [
              entity,
              Object.fromEntries(
                Object.entries(amounts).filter(([type]) =>
                  selectedFunding.includes(type),
                ),
              ),
            ]),
        ),
      })),
    [contributors, selectedFunding, organization, organizationGroup],
  );

  const positiveContributors = useMemo(
    () =>
      signedContributors.filter(
        (item) => getTotalContributions(item.contributions) > 0,
      ),
    [signedContributors],
  );
  const availableFunding = availableContributionTypes(contributors);

  const toLeaf = useCallback(
    (contributor: Contributor) => {
      const breakdown = getContributionBreakdown(contributor.contributions);
      const breakdownEntries = Object.entries(breakdown)
        .filter(([, value]) => value !== 0)
        .sort(
          ([left], [right]) =>
            getContributionTypeOrder(left) - getContributionTypeOrder(right),
        );
      const row = isUnattributed(contributor)
        ? ROWS.unattributed
        : isGovernmentDonor(contributor.status)
          ? ROWS.government
          : ROWS["non-government"];
      const hasNegativeAdjustment = breakdownEntries.some(
        ([, value]) => value < 0,
      );
      // Tiles draw only the positive instruments, scaled to fill the tile.
      // The signed breakdown stays in the sidebar.
      const positiveEntries = breakdownEntries.filter(([, value]) => value > 0);
      const netTotal = getTotalContributions(contributor.contributions);
      return {
        key: `${contributor.name}:${contributor.category}`,
        label: getDisplayName(contributor.name),
        fullLabel: contributor.name,
        value: netTotal,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : row.color,
        textColor:
          byFunding && !isUnattributed(contributor)
            ? keyLabelColor(
                // The label sits on the last drawn segment, the first
                // financing instrument in order.
                positiveEntries[0]?.[0],
                LIGHT_FINANCING_INSTRUMENTS,
              )
            : row.textColor,
        accessibleDescription: hasNegativeAdjustment
          ? describeSignedBreakdown(breakdownEntries, netTotal)
          : undefined,
        data: contributor,
        segments: !isUnattributed(contributor)
          ? [...positiveEntries].reverse().map(([type, value]) => ({
              key: type,
              label: getFinancingInstrumentLabel(type),
              value,
              // By default the tile keeps its group hue; the split shows
              // only while the financing key is active.
              color: byFunding ? getFinancingInstrumentColor(type) : row.color,
              data: type,
            }))
          : undefined,
        onActivate: () => open(contributor),
      };
    },
    [open, byFunding],
  );

  const rows = useMemo(() => {
    const government = positiveContributors
      .filter(
        (contributor) =>
          isGovernmentDonor(contributor.status) && !isUnattributed(contributor),
      )
      .sort(
        (left, right) =>
          getTotalContributions(right.contributions) -
            getTotalContributions(left.contributions) ||
          left.name.localeCompare(right.name),
      );
    const nonGovernment = positiveContributors.filter(
      (contributor) =>
        !isGovernmentDonor(contributor.status) && !isUnattributed(contributor),
    );
    const unattributed = positiveContributors
      .filter(isUnattributed)
      .sort(
        (left, right) =>
          getTotalContributions(right.contributions) -
            getTotalContributions(left.contributions) ||
          left.name.localeCompare(right.name),
      );

    const groupedCategories = nonGovernment.reduce<
      Record<string, Contributor[]>
    >((result, contributor) => {
      const category = contributor.category || "Other";
      (result[category] ??= []).push(contributor);
      return result;
    }, {});
    const categories = Object.entries(groupedCategories)
      .map(([category, members]) => ({
        key: category,
        label: category,
        data: category,
        labelVisibility: "tooltip-only" as const,
        leaves: members
          .sort(
            (left, right) =>
              getTotalContributions(right.contributions) -
                getTotalContributions(left.contributions) ||
              left.name.localeCompare(right.name),
          )
          .map(toLeaf),
      }))
      .sort(
        (left, right) =>
          right.leaves.reduce((sum, leaf) => sum + leaf.value, 0) -
            left.leaves.reduce((sum, leaf) => sum + leaf.value, 0) ||
          left.label.localeCompare(right.label),
      );

    return [
      {
        key: "government",
        label: ROWS.government.label,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : ROWS.government.color,
        data: "government" as const,
        subgroups: government.map((contributor) => ({
          key: contributor.name,
          label: getDisplayName(contributor.name),
          data: contributor.name,
          labelVisibility: "tooltip-only" as const,
          leaves: [toLeaf(contributor)],
        })),
      },
      {
        key: "non-government",
        label: ROWS["non-government"].label,
        color: byFunding
          ? KEY_ACTIVE_GROUP_COLOR
          : ROWS["non-government"].color,
        data: "non-government" as const,
        subgroups: categories,
      },
      {
        key: "unattributed",
        label: ROWS.unattributed.label,
        color: byFunding ? KEY_ACTIVE_GROUP_COLOR : ROWS.unattributed.color,
        data: "unattributed" as const,
        leaves: unattributed.map(toLeaf),
      },
    ].filter(
      (row) => (row.leaves?.length ?? row.subgroups?.length ?? 0) > 0,
    ) satisfies GroupedTreemapRow<
      ContributorRow,
      string,
      Contributor,
      string
    >[];
  }, [positiveContributors, toLeaf, byFunding]);

  const allFunding = availableFunding.every(({ type }) =>
    selectedFunding.includes(type),
  );
  const revenueLabel = `${
    revenueCoverage(selectedYear)?.controls === false
      ? "Partial reported revenue"
      : allFunding
        ? "Total revenue"
        : "Selected revenue"
  }${organization === "all" || organizationUnavailable ? "" : ` of ${organizationLabel}`}`;

  const [keyPanel, setKeyPanel] = useState<HTMLDivElement | null>(null);

  return (
    <div className="relative w-full" aria-busy={loading}>
      <DelayedChartLoading pending={loading} requestKey={selectedYear} />
      {!hasYearData && (
        <YearNotice year={selectedYear} years={years} what="Contributor data" />
      )}
      {unknownDonor && (
        <UnknownValueNotice
          message={`No contributor named “${unknownDonor}” is in the data. Pick a contributor in the chart or use the search.`}
          onDismiss={() => setUnknownDonor(null)}
        />
      )}
      {organizationUnavailable && contributors.length > 0 && (
        <UnknownValueNotice
          message={`No organization “${organization}” has contribution data for ${selectedYear}.`}
          actionLabel="Show all organizations"
          onDismiss={() => setOrganization("all")}
        />
      )}
      {contributors.length > 0 && (
        <>
          <GroupedTreemap<ContributorRow, string, Contributor, string>
            search={chartSearch}
            narrowView="chart"
            listSegments
            listOptions={listOptions}
            layout={{
              rowOrder: "input",
              orderedBands: true,
              minBandHeight: 28,
              rowGap: 3,
            }}
            // One row: Chart / List as a small icon toggle at the very left,
            // then the organization filter and the financing key. The open
            // key appears below the row.
            viewControlPlacement="start"
            controlsClassName={CONTROL_ROW_CLASS}
            leadingControls={
              <>
                {!loadingMetadata && (
                  <OrganizationHierarchySelect
                    groups={organizationGroups}
                    selected={organization}
                    onChange={setOrganization}
                    allLabel="All organizations"
                  />
                )}
                <ColorKeyDisclosure
                  title="Financing instruments"
                  label="Color by financing instrument"
                  note="Contributors are colored by financing instrument while this key is open. Close it to color them by contributor group again."
                  onActiveChange={setByFunding}
                  panelTarget={keyPanel}
                  items={availableFunding.map(({ type }) => ({
                    key: type,
                    label: getFinancingInstrumentLabel(type),
                    explanation: FINANCING_INSTRUMENT_TOOLTIPS[type],
                    color: getFinancingInstrumentColor(type),
                    selected: selectedFunding.includes(type),
                    onToggle: () =>
                      setSelectedFunding((current) =>
                        current.includes(type)
                          ? current.filter((item) => item !== type)
                          : [...current, type],
                      ),
                  }))}
                />
              </>
            }
            secondaryControls={<div ref={setKeyPanel} />}
            rows={rows.map((row) => ({
              ...row,
              value: signedContributors
                .filter(
                  (item) =>
                    (isUnattributed(item)
                      ? "unattributed"
                      : isGovernmentDonor(item.status)
                        ? "government"
                        : "non-government") === row.key,
                )
                .reduce(
                  (sum, item) =>
                    sum + getTotalContributions(item.contributions),
                  0,
                ),
            }))}
            summaries={[
              {
                key: "net",
                label: revenueLabel,
                value: organizationUnavailable ? (
                  "Unavailable"
                ) : (
                  <SrcAggregate
                    partsId={partsId(
                      "ceb-contributors",
                      "treemap",
                      selectedYear,
                      signedContributors.length,
                    )}
                    from={cebFrom(
                      "donors",
                      selectedYear,
                      "[contributor].contributions (sum, filters applied)",
                    )}
                    build={() =>
                      cebAggregate(
                        "donors",
                        selectedYear,
                        `Revenue ${selectedYear} by contributor, as shown`,
                        signedContributors.reduce(
                          (sum, item) =>
                            sum + getTotalContributions(item.contributions),
                          0,
                        ),
                        signedContributors.map((item) => [
                          item.name,
                          getTotalContributions(item.contributions),
                          `[${JSON.stringify(item.name)}].contributions (filtered)`,
                        ]),
                      )
                    }
                  >
                    {formatBudget(
                      signedContributors.reduce(
                        (sum, item) =>
                          sum + getTotalContributions(item.contributions),
                        0,
                      ),
                    )}
                  </SrcAggregate>
                ),
              },
            ]}
            totalLabel={revenueLabel}
            plotClassName={BIG_CHART_HEIGHT_CLASS}
            showLeafValues
            rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
            selectedId={
              selectedContributor && !assessmentId
                ? `${selectedContributor.name}:${selectedContributor.category}`
                : null
            }
            formatValue={formatBudget}
            formatAccessibleValue={formatBudget}
            emptyContent={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                {organizationUnavailable
                  ? `No contribution data is available for this organization selection in ${selectedYear}.`
                  : !availableFunding.some(({ type }) =>
                        selectedFunding.includes(type),
                      )
                    ? "Select a financing instrument to show revenue."
                    : "No contributors match the selected organizations, financing instruments."}
              </div>
            }
          />
        </>
      )}

      {loading && contributors.length === 0 && (
        <div
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-lg text-gray-500">Loading contributors...</p>
        </div>
      )}

      {hasYearData && !loading && contributors.length === 0 && (
        <div
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-lg text-gray-500">No revenue data available</p>
        </div>
      )}

      {(selectedContributor || assessmentId) && (
        <ContributorSidebar
          key={assessmentLink ?? selectedContributor?.name}
          contributor={
            assessmentId ? undefined : (selectedContributor ?? undefined)
          }
          assessmentId={assessmentId}
          initialSection={assessmentId ? "assessments" : undefined}
          onClose={() => {
            setSelectedContributor(null);
            setAssessmentLink(null);
            clearSidebarHash();
          }}
        />
      )}
    </div>
  );
}
