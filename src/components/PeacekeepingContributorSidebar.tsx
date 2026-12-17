"use client";
import { SourceCalculation } from "@/components/SourceCalculation";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";

import { ChevronRight, ExternalLink } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { YearLink } from "@/components/YearLink";
import { FinancialBreakdownRow } from "@un-eosg/ui/components/financial-breakdown-row";
import { ExpandHint } from "@/components/ExpandHint";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelSection,
  FinancialPanelHeading,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { RowDetails, RowDetailsAmount } from "@/components/RowDetails";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { peacekeepingContributorSources } from "@/lib/peacekeepingSources";
import { SidebarControls } from "@/components/SidebarControls";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useYearFiles } from "@/hooks/useYearFiles";
import { YearNotice } from "@/components/YearNotice";
import { cycleLabel, peacekeepingCalendarYear } from "@/lib/globalYear";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import type {
  PeacekeepingContributor,
  PeacekeepingContributorsData,
} from "@/types";

import { useYearRanges } from "@/lib/useYearRanges";
import { useYearResource } from "@/hooks/useYearResource";
import { CEB_ASSESSMENTS_HASH, loadCebAssessments } from "@/lib/cebAssessments";
import { isRouteEnabled, SYSTEM_ASSESSMENTS_PATH } from "@/lib/navigation";
import memberStates from "@/lib/search/member-states.json";

/** CEB's row for the peacekeeping accounts in its assessment data. */
const CEB_PEACEKEEPING_ROW = "Peacekeeping Operations";

/**
 * Every name of a Member State: the peacekeeping circulars write some names
 * differently from CEB ("United Kingdom", "Czech Republic").
 */
function memberStateNames(name: string): string[] {
  const state = memberStates.memberStates.find(
    (item) => item.name === name || item.aliases.includes(name),
  );
  return state ? [state.name, ...state.aliases] : [name];
}

/**
 * This page has assessments only. Payments are in the CEB assessment data on
 * System → Assessed Contributions, by calendar year and for all peacekeeping
 * accounts together: say so, and link to this contributor's panel there.
 */
function PeacekeepingPaymentsLink({ name }: { name: string }) {
  const { years } = useYearRanges().cebAssessments;
  const latest = Math.max(...years);
  const enabled = isRouteEnabled(SYSTEM_ASSESSMENTS_PATH);
  const load = useCallback(
    () =>
      loadCebAssessments(latest).then(({ contributors }) => {
        const names = memberStateNames(name);
        return (
          contributors.find(
            (item) =>
              (names.includes(item.name) ||
                item.aliases.some((alias) => names.includes(alias))) &&
              item.rows.some(([entity]) => entity === CEB_PEACEKEEPING_ROW),
          )?.id ?? null
        );
      }),
    [latest, name],
  );
  const { value: id, error } = useYearResource<string | null>(
    `${latest}:${name}`,
    null,
    !enabled,
    load,
    null,
  );
  if (error)
    return (
      <p role="alert" className="mt-4 text-sm text-red-700">
        The CEB assessment data could not be loaded.
      </p>
    );
  return (
    <FinancialPanelSection heading="Payments">
      <p className="text-sm text-gray-700" data-peacekeeping-payments>
        Payments and outstanding balances by mission are not shown here.
        {enabled && id && (
          <>
            {" "}
            <YearLink
              href={`${SYSTEM_ASSESSMENTS_PATH}/#${CEB_ASSESSMENTS_HASH}=${encodeURIComponent(id)}`}
              className="text-un-blue-text underline underline-offset-2"
            >
              Peacekeeping assessments and payments of {name} by calendar year
              (CEB data)
            </YearLink>
          </>
        )}
      </p>
    </FinancialPanelSection>
  );
}

const currency = sharedFormatBudget;

export function PeacekeepingContributorSidebar({
  name,
  calendarYear,
  data,
  error,
  onClose,
}: {
  name: string;
  /** Calendar year in which the selected July–June cycle ends. */
  calendarYear: number;
  /** Page data of the selected cycle; null while it loads or when it has none. */
  data: PeacekeepingContributorsData | null;
  error?: string | null;
  onClose: () => void;
}) {
  const keys = useYearRanges().peacekeepingContributors.years;
  const years = keys.map(peacekeepingCalendarYear);
  const hasYear = years.includes(calendarYear);
  const contributor = data?.contributors.find((item) => item.name === name);
  const files = useYearFiles<PeacekeepingContributorsData>(
    "peacekeeping-contributors",
    keys,
  );
  const itemYears = files.files
    ?.filter(({ data: file }) =>
      file.contributors.some((item) => item.name === name),
    )
    .map(({ key }) => peacekeepingCalendarYear(key));
  const controls = (
    <>
      <PanelYearSelector years={itemYears ?? years} kind="peacekeeping" />
      <SidebarControls
        shareHash={`peacekeeping-contributor=${encodeURIComponent(name)}`}
        onClose={onClose}
        closeLabel="Close sidebar"
      />
    </>
  );
  if (hasYear && !error && data && contributor)
    return (
      <PeacekeepingContributorDetails
        contributor={contributor}
        meta={data.meta}
        controls={controls}
        onClose={onClose}
      />
    );
  const loading = hasYear && !error && (!data || (!itemYears && !files.error));
  return (
    <DetailDrawer
      titleId="peacekeeping-contributor-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{name}</DrawerTitle>}
        titleId="peacekeeping-contributor-title"
        subtitle={`Peacekeeping assessments · ${cycleLabel(calendarYear)}`}
        busy={loading}
        controls={controls}
        notice={
          !hasYear
            ? undefined
            : error || files.error
              ? { tone: "error", description: error ?? files.error }
              : loading
                ? { tone: "empty", description: "Loading contributor details…" }
                : itemYears?.length === 0
                  ? {
                      tone: "empty",
                      description:
                        "No peacekeeping assessment is published for this Member State in any cycle.",
                    }
                  : undefined
        }
        className="bg-white sm:w-full"
      >
        {!hasYear && (
          <YearNotice
            year={calendarYear}
            years={years}
            kind="peacekeeping"
            what="Peacekeeping assessment data"
          />
        )}
        {hasYear && !loading && !error && itemYears && itemYears.length > 0 && (
          <YearNotice
            year={calendarYear}
            years={itemYears}
            kind="peacekeeping"
            what={`The peacekeeping assessment of ${name}`}
          />
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

function PeacekeepingContributorDetails({
  contributor,
  meta,
  controls,
  onClose,
}: {
  contributor: PeacekeepingContributor;
  meta: PeacekeepingContributorsData["meta"];
  controls: React.ReactNode;
  onClose: () => void;
}) {
  const missions = useMemo(
    () =>
      [...contributor.missions].sort(
        (a, b) =>
          b.net_assessment - a.net_assessment || a.code.localeCompare(b.code),
      ),
    [contributor],
  );
  const largestMission = Math.max(
    ...missions.map((mission) => mission.net_assessment),
    0,
  );
  const incompleteMissions = missions.filter(
    (mission) => mission.sections_without_row?.length,
  );
  const references = peacekeepingContributorSources(
    missions,
    meta,
    contributor.name,
  );
  const grossReferences = peacekeepingContributorSources(
    missions,
    meta,
    contributor.name,
    "gross",
  );

  return (
    <DetailDrawer
      titleId="peacekeeping-contributor-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{contributor.name}</DrawerTitle>}
        titleId="peacekeeping-contributor-title"
        subtitle={`Peacekeeping assessments · ${meta.cycle_year}/${String(meta.cycle_year + 1).slice(-2)}`}
        controls={controls}
        total={{
          label: "Net assessed amount",
          value: currency(contributor.net_assessment),
        }}
        className="bg-white sm:w-full"
      >
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-gray-600">Gross assessment</dt>
            <dd className="text-right text-gray-900 tabular-nums">
              {currency(contributor.gross_assessment)}
            </dd>
            <dt className="text-gray-600">Tax equalization adjustment</dt>
            <dd className="text-right text-gray-900 tabular-nums">
              {currency(contributor.tax_equalization_adjustment)}
            </dd>
          </dl>
          <details
            key={`calculation-${contributor.name}-${meta.fiscal_year}`}
            className="group/calculation mt-2"
          >
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 text-xs text-un-blue [&::-webkit-details-marker]:hidden">
              How these amounts are calculated
              <ChevronRight
                aria-hidden="true"
                className="size-3 transition-transform group-open/calculation:rotate-90"
              />
            </summary>
            <div className="mt-2 space-y-3 border-s border-gray-200 ps-3 text-xs text-gray-700">
              <div className="space-y-1">
                <RowDetailsAmount
                  label="Net assessed amount"
                  value={currency(contributor.net_assessment)}
                />
                <p>
                  Calculated across missions: assessment sections are added and
                  credit sections subtracted. The linked pages show the
                  component amounts, rather than this combined total.
                </p>
                <SourceCalculation
                  references={references}
                  amount={contributor.net_assessment}
                />
              </div>
              <div className="space-y-1">
                <RowDetailsAmount
                  label="Gross assessment"
                  value={currency(contributor.gross_assessment)}
                />
                <p>
                  Calculated from gross assessment sections, less gross credit
                  sections, across the missions shown below.
                </p>
                <SourceCalculation
                  references={grossReferences}
                  amount={contributor.gross_assessment}
                />
              </div>
              <div className="space-y-1">
                <RowDetailsAmount
                  label="Tax equalization adjustment"
                  value={currency(contributor.tax_equalization_adjustment)}
                />
                <p>
                  Calculated as net assessed amount minus gross assessment, from
                  the two amounts above.
                </p>
              </div>
            </div>
          </details>

          <FinancialPanelSection heading="Mission assessments">
            <MissionAssessmentRows
              missions={missions}
              meta={meta}
              contributorName={contributor.name}
              largestMission={largestMission}
            />
            {incompleteMissions.map((mission) => (
              <p key={mission.code} className="mt-2 text-xs text-gray-600">
                <a
                  href={mission.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {mission.source_symbol}
                </a>{" "}
                has no row for {contributor.name} in section
                {mission.sections_without_row!.length > 1 ? "s" : ""}{" "}
                {mission.sections_without_row!.join(", ")}. The {mission.code}{" "}
                amount covers the other sections.
              </p>
            ))}
          </FinancialPanelSection>

          <PeacekeepingPaymentsLink name={contributor.name} />

          <details
            key={`${contributor.name}-${meta.fiscal_year}`}
            className="group/sources mt-4"
          >
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
              <FinancialPanelHeading subheading>
                Source references
              </FinancialPanelHeading>
              <ChevronRight
                aria-hidden="true"
                className="size-3 transition-transform group-open/sources:rotate-90"
              />
            </summary>
            <div className="mt-3 space-y-3">
              <p className="text-sm text-gray-700">
                Assessment sections are added and credit sections are
                subtracted. These are amounts assessed for the cycle, not
                amounts paid or outstanding.
              </p>
              <p className="text-sm text-gray-600">
                Row references open the page containing this Member State.
                Section references locate the table when a row is absent or
                unavailable. Some credit tables omit Member States with no
                credit. Cycle totals combine the linked sections and may not be
                printed in any single source.
              </p>
              <SourceReferenceList references={references} />

              <a
                href={meta.source_page}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-sm text-un-blue hover:underline"
              >
                Committee on Contributions source index
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </details>
        </>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

/**
 * One row per mission. A row opens to show the gross and net assessment and
 * their sources; the hover tooltip only names the mission.
 */
function MissionAssessmentRows({
  missions,
  meta,
  contributorName,
  largestMission,
}: {
  missions: readonly PeacekeepingContributor["missions"][number][];
  meta: PeacekeepingContributorsData["meta"];
  contributorName: string;
  largestMission: number;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (code: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  return (
    <>
      <ExpandHint detail="its amounts and sources" />
      <ul className="space-y-0.5">
        {missions.map((mission) => (
          <FinancialBreakdownRow
            key={mission.code}
            label={mission.code}
            tooltip={mission.name}
            value={currency(mission.net_assessment)}
            bar={
              <FinancialPanelBar
                percent={
                  largestMission > 0
                    ? (mission.net_assessment / largestMission) * 100
                    : 0
                }
                color="var(--color-un-blue)"
              />
            }
            expanded={expanded.has(mission.code)}
            onToggle={() => toggle(mission.code)}
          >
            <RowDetails>
              <p className="font-medium text-gray-900">{mission.name}</p>
              <p>
                Calculated for the cycle by adding assessment sections and
                subtracting credits.
              </p>
              {(["net", "gross"] as const).map((column) => (
                <div key={column}>
                  <RowDetailsAmount
                    label={
                      column === "net" ? "Net assessment" : "Gross assessment"
                    }
                    value={currency(
                      column === "net"
                        ? mission.net_assessment
                        : mission.gross_assessment,
                    )}
                  />
                  <SourceCalculation
                    amount={
                      column === "net"
                        ? mission.net_assessment
                        : mission.gross_assessment
                    }
                    references={peacekeepingContributorSources(
                      [mission],
                      meta,
                      contributorName,
                      column,
                    )}
                  />
                </div>
              ))}
            </RowDetails>
          </FinancialBreakdownRow>
        ))}
      </ul>
    </>
  );
}
