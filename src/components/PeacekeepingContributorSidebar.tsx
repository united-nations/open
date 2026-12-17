"use client";
import { SourceCalculation } from "@/components/SourceCalculation";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";

import { ChevronRight, ExternalLink } from "lucide-react";
import { usePanelLink } from "@/hooks/usePanelLink";
import { peacekeepingPageCodes } from "@/lib/peacekeepingPage";
import { useEffect, useMemo, useState } from "react";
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
        calendarYear={calendarYear}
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
  calendarYear,
  controls,
  onClose,
}: {
  contributor: PeacekeepingContributor;
  meta: PeacekeepingContributorsData["meta"];
  /** The page year: the calendar year in which the cycle ends. */
  calendarYear: number;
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
  const correctedMissions = missions.filter(
    (mission) => mission.source_corrections?.length,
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
              calendarYear={calendarYear}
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
            {correctedMissions.map((mission) => (
              <p
                key={`${mission.code}-corrected`}
                className="mt-2 text-xs text-gray-600"
              >
                <a
                  href={mission.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {mission.source_symbol}
                </a>{" "}
                prints the row for {contributor.name} under another name on{" "}
                {mission
                  .source_corrections!.map(
                    (item) =>
                      `page ${item.pdf_page} (section ${item.section}, printed as ${item.printed_name})`,
                  )
                  .join(" and ")}
                . The row&apos;s rates identify {contributor.name}, so the{" "}
                {mission.code} amount includes it. This is a reviewed source
                correction.
              </p>
            ))}
          </FinancialPanelSection>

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
  calendarYear,
}: {
  /** The page year: the calendar year in which the cycle ends. */
  calendarYear: number;
  missions: readonly PeacekeepingContributor["missions"][number][];
  meta: PeacekeepingContributorsData["meta"];
  contributorName: string;
  largestMission: number;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  // Missions that the Peacekeeping budget page shows in this cycle: only
  // they link there (a closed mission can still have assessments).
  const [linkable, setLinkable] = useState<ReadonlySet<string> | null>(null);
  const [linkError, setLinkError] = useState<unknown>(null);
  // A failed load is an error of the panel: it must not hide the links.
  if (linkError) throw linkError;
  useEffect(() => {
    let active = true;
    peacekeepingPageCodes(calendarYear).then(
      (codes) => {
        if (active) setLinkable(codes);
      },
      (error: unknown) => {
        if (active) setLinkError(error);
      },
    );
    return () => {
      active = false;
    };
  }, [calendarYear]);
  const panelLink = usePanelLink();
  const toggle = (code: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  return (
    <>
      <ExpandHint
        openDetail="the mission's budget"
        detail="its amounts and sources"
        toggle="details"
      />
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
            toggleKind="details"
            // Only missions on the Peacekeeping budget page in this cycle
            // link there (a closed mission can still have assessments).
            {...(linkable?.has(mission.code)
              ? panelLink({
                  drawer: "peacekeepingMission",
                  value: mission.code,
                  year: calendarYear,
                })
              : { href: null })}
            openLabel="open its budget"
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
