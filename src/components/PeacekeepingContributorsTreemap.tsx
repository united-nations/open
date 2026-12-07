"use client";
import { RegionFilter } from "@/components/RegionFilter";
import { inRegions, memberStateRegion, regionOptions } from "@/lib/regions";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
  type GroupedTreemapTooltipContext,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PeacekeepingContributorSidebar } from "@/components/PeacekeepingContributorSidebar";
import { YearNotice } from "@/components/YearNotice";
import {
  peacekeepingCalendarYear,
  peacekeepingKey,
  useGlobalYear,
} from "@/lib/globalYear";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { useYearRanges } from "@/lib/useYearRanges";
import type {
  PeacekeepingContributor,
  PeacekeepingContributorsData,
} from "@/types";

import { peacekeepingContributorSources } from "@/lib/peacekeepingSources";
import { PEACEKEEPING_ASSESSMENT_COLOR } from "@/lib/peacekeepingBudget";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const currency = sharedFormatBudget;

function inSelectedRegions(name: string, regions: readonly string[]) {
  return inRegions(regions, memberStateRegion(name));
}

function ContributorTooltip({
  context,
  meta,
}: {
  meta: PeacekeepingContributorsData["meta"];
  context: GroupedTreemapTooltipContext<
    "member-states",
    never,
    PeacekeepingContributor,
    never
  >;
}) {
  const contributor = context.leaf.data;
  if (!contributor) return null;
  return (
    <FinancialTooltip
      title={contributor.name}
      total={{
        label: "Net assessment",
        value: currency(contributor.net_assessment),
      }}
      notes={
        <div className="space-y-2">
          <p>
            Calculated across missions by adding assessment sections and
            subtracting credits. Source pages show the component amounts.
          </p>
          <SourceReferenceLinks
            references={peacekeepingContributorSources(
              contributor.missions,
              meta,
              contributor.name,
            )}
          />
        </div>
      }
      actionHint="Click to explore details"
    />
  );
}

export function PeacekeepingContributorsTreemap() {
  const years = useYearRanges().peacekeepingContributors;
  // The global calendar year selects the cycle that ends in it.
  const calendarYear = useGlobalYear();
  const year = peacekeepingKey(calendarYear);
  const hasYear = years.years.includes(year);
  const [regions, setRegions] = useState<string[]>([]);
  const [data, setData] = useState<PeacekeepingContributorsData | null>(null);
  const [loadError, setLoadError] = useState<{
    year: number;
    message: string;
  } | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "peacekeeping-contributor",
    onNavigateAway: () => setSelectedName(null),
  });

  useEffect(() => {
    if (!hasYear) return;
    const controller = new AbortController();
    fetch(`${basePath}/data/peacekeeping-contributors-${year}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Failed to load peacekeeping data for ${year}`);
        }
        return response.json() as Promise<PeacekeepingContributorsData>;
      })
      .then((payload) => {
        if (!controller.signal.aborted) setData(payload);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setLoadError({
          year,
          message:
            reason instanceof Error ? reason.message : "Failed to load data",
        });
      });
    return () => controller.abort();
  }, [year, hasYear]);

  const current = data;
  const error = loadError?.year === year ? loadError.message : null;
  // The panel follows the global cycle; it stays open without figures.
  const openName = pending ?? selectedName;
  const panelData = current?.meta.cycle_year === year ? current : null;

  const open = useCallback(
    (contributor: PeacekeepingContributor) => {
      setPending(null);
      setSelectedName(contributor.name);
      replaceToSidebar("peacekeeping-contributor", contributor.name);
    },
    [setPending],
  );
  const positiveContributors = useMemo(
    () =>
      current?.contributors.filter(
        (contributor) =>
          contributor.net_assessment > 0 &&
          inSelectedRegions(contributor.name, regions),
      ) ?? [],
    [current, regions],
  );
  const rows = useMemo(
    () => [
      {
        key: "member-states",
        label: "Member States",
        color: PEACEKEEPING_ASSESSMENT_COLOR,
        data: "member-states" as const,
        subgroups: positiveContributors
          .slice()
          .sort(
            (a, b) =>
              b.net_assessment - a.net_assessment ||
              a.name.localeCompare(b.name),
          )
          .map((contributor) => ({
            key: contributor.name,
            label: contributor.name,
            labelVisibility: "tooltip-only" as const,
            leaves: [
              {
                key: contributor.name,
                label: contributor.name,
                value: contributor.net_assessment,
                color: PEACEKEEPING_ASSESSMENT_COLOR,
                textColor: "var(--color-un-white)",
                data: contributor,
                onActivate: () => open(contributor),
              },
            ],
          })),
      } satisfies GroupedTreemapRow<
        "member-states",
        never,
        PeacekeepingContributor,
        never
      >,
    ],
    [open, positiveContributors],
  );
  const signedContributors = (current?.contributors ?? []).filter((item) =>
    inSelectedRegions(item.name, regions),
  );
  const visibleTotal = signedContributors.reduce(
    (sum, contributor) => sum + contributor.net_assessment,
    0,
  );

  const panel = openName && (
    <PeacekeepingContributorSidebar
      key={openName}
      name={openName}
      calendarYear={calendarYear}
      data={hasYear ? panelData : null}
      error={error}
      onClose={() => {
        setSelectedName(null);
        setPending(null);
        clearSidebarHash();
      }}
    />
  );

  if (!hasYear)
    return (
      <>
        <YearNotice
          year={calendarYear}
          years={years.years.map(peacekeepingCalendarYear)}
          kind="peacekeeping"
          what="Peacekeeping assessment data"
        />
        {panel}
      </>
    );
  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={data?.meta.cycle_year !== year}
        requestKey={year}
      />
      {current && (
        <>
          <GroupedTreemap<
            "member-states",
            never,
            PeacekeepingContributor,
            never
          >
            controls={undefined}
            showRowLabels={false}
            selectedId={openName}
            rows={rows.map((row) => ({ ...row, value: visibleTotal }))}
            searchAccessory={
              <RegionFilter
                options={regionOptions(
                  current.contributors.map((item) =>
                    memberStateRegion(item.name),
                  ),
                )}
                selected={regions}
                onChange={setRegions}
              />
            }
            summaries={[
              {
                key: "visible-total",
                label: regions.length
                  ? "Total in selected regions"
                  : "Displayed total",
                value: (
                  <Tooltip
                    interactive
                    width={380}
                    content={
                      <div className="space-y-2 text-start font-normal">
                        <p>
                          Calculated sum of signed net assessments
                          {regions.length
                            ? " in the selected regions"
                            : " in this view"}
                          . Assessment sections are added and credits
                          subtracted; source pages show the component amounts.
                          Open a contributor for its specific rows.
                        </p>
                        <SourceReferenceLinks
                          references={signedContributors.flatMap(
                            (contributor) =>
                              peacekeepingContributorSources(
                                contributor.missions,
                                current.meta,
                                contributor.name,
                              ),
                          )}
                        />
                      </div>
                    }
                  >
                    <SrcAggregate
                      partsId={partsId(
                        "contributor-rows",
                        "peacekeeping",
                        current.meta.cycle_year,
                        regions.join("+"),
                      )}
                      from={`peacekeeping-contributors-${current.meta.cycle_year}.json · contributors[].net_assessment (sum)`}
                      build={() =>
                        budgetRowsAggregate(
                          `Peacekeeping net assessments ${current.meta.fiscal_year}, as shown`,
                          visibleTotal,
                          signedContributors.map((contributor) => ({
                            label: contributor.name,
                            amount: contributor.net_assessment,
                            references: peacekeepingContributorSources(
                              contributor.missions,
                              current.meta,
                              contributor.name,
                            ),
                          })),
                          !regions.length
                            ? {
                                value: current.meta.total_net_assessment,
                                from: `peacekeeping-contributors-${current.meta.cycle_year}.json · meta.total_net_assessment`,
                              }
                            : undefined,
                        )
                      }
                    >
                      <span tabIndex={0}>{currency(visibleTotal)}</span>
                    </SrcAggregate>
                  </Tooltip>
                ),
              },
            ]}
            totalLabel="Total"
            plotClassName="h-[560px] sm:h-[680px] lg:h-[780px]"
            formatValue={(value) => currency(value)}
            formatAccessibleValue={(value) => currency(value)}
            interactiveTooltip
            renderTooltip={(context) => (
              <ContributorTooltip context={context} meta={data.meta} />
            )}
            emptyContent={
              <div className="flex h-full items-center justify-center text-sm text-gray-500">
                No contributors in the selected regions.
              </div>
            }
          />
        </>
      )}

      {!current && !error && (
        <div className="flex h-[560px] items-center justify-center bg-gray-100 text-sm text-gray-500">
          Loading peacekeeping assessments…
        </div>
      )}
      {error && (
        <div className="flex h-80 items-center justify-center bg-gray-100 text-sm text-red-700">
          {error}
        </div>
      )}
      {panel}
    </div>
  );
}
