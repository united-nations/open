"use client";
import { SourceCalculation } from "@/components/SourceCalculation";
import {
  formatBudget as sharedFormatBudget,
  formatAssessmentRate,
} from "@un-eosg/ui/format-budget";

import { ChevronRight, ExternalLink } from "lucide-react";
import { useMemo } from "react";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelSection,
  FinancialPanelHeading,
  FinancialPanelRankedRow,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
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
  const rateExceptions = meta.verification.source_rate_anomalies.filter(
    (exception) => exception.contributor === contributor.name,
  );
  const derivedRows =
    meta.verification.rows_derived_from_printed_totals.flatMap((exception) =>
      exception.rows
        .filter((row) => row.contributor === contributor.name)
        .map((row) => ({ ...exception, row })),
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
          value: (
            <Tooltip
              interactive
              width={380}
              content={
                <div className="space-y-2">
                  <p>
                    Calculated across missions: assessment sections are added
                    and credit sections subtracted. The linked pages show the
                    component amounts, rather than this combined total.
                  </p>
                  <SourceCalculation
                    references={references}
                    amount={contributor.net_assessment}
                  />
                </div>
              }
            >
              <span tabIndex={0}>{currency(contributor.net_assessment)}</span>
            </Tooltip>
          ),
        }}
        className="bg-white sm:w-full"
      >
        <>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-gray-600">Gross assessment</dt>
            <dd className="text-right text-gray-900">
              <Tooltip
                interactive
                width={380}
                content={
                  <div className="space-y-2">
                    <p>
                      Calculated from gross assessment sections, less gross
                      credit sections, across the missions shown below.
                    </p>
                    <SourceCalculation
                      references={grossReferences}
                      amount={contributor.gross_assessment}
                    />
                  </div>
                }
              >
                <span tabIndex={0}>
                  {currency(contributor.gross_assessment)}
                </span>
              </Tooltip>
            </dd>
            <dt className="text-gray-600">Tax equalization adjustment</dt>
            <dd className="text-right text-gray-900">
              <Tooltip
                interactive
                width={380}
                content={
                  <div className="space-y-2">
                    <p>
                      Calculated as net assessed amount minus gross assessment.
                      The linked rows show the gross and net amounts used in the
                      calculation.
                    </p>
                    <p>Net assessed amount</p>
                    <SourceCalculation
                      references={references}
                      amount={contributor.net_assessment}
                    />
                    <p>Less gross assessment</p>
                    <SourceCalculation
                      references={grossReferences}
                      amount={contributor.gross_assessment}
                    />
                  </div>
                }
              >
                <span tabIndex={0}>
                  {currency(contributor.tax_equalization_adjustment)}
                </span>
              </Tooltip>
            </dd>
          </dl>

          <FinancialPanelSection heading="Mission assessments">
            <div className="space-y-3">
              {missions.map((mission) => (
                <Tooltip
                  interactive
                  key={mission.code}
                  width={380}
                  content={
                    <div className="space-y-2">
                      <p className="font-medium">{mission.name}</p>
                      <p>Net assessment: {currency(mission.net_assessment)}</p>
                      <p>
                        Gross assessment: {currency(mission.gross_assessment)}
                      </p>
                      <p>
                        Calculated for the cycle by adding assessment sections
                        and subtracting credits. The linked pages show the
                        component amounts.
                      </p>
                      <SourceCalculation
                        amount={mission.net_assessment}
                        references={peacekeepingContributorSources(
                          [mission],
                          meta,
                          contributor.name,
                        )}
                      />
                      <SourceCalculation
                        amount={mission.gross_assessment}
                        references={peacekeepingContributorSources(
                          [mission],
                          meta,
                          contributor.name,
                          "gross",
                        )}
                      />
                    </div>
                  }
                >
                  <div
                    tabIndex={0}
                    className="rounded-sm focus-visible:outline-2 focus-visible:outline-un-blue"
                  >
                    <FinancialPanelRankedRow
                      label={mission.code}
                      value={currency(mission.net_assessment)}
                    >
                      <FinancialPanelBar
                        percent={
                          largestMission > 0
                            ? (mission.net_assessment / largestMission) * 100
                            : 0
                        }
                        color="var(--color-un-blue)"
                      />
                    </FinancialPanelRankedRow>
                  </div>
                </Tooltip>
              ))}
            </div>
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
              {(rateExceptions.length > 0 || derivedRows.length > 0) && (
                <div className="border-l-4 border-amber-500 bg-amber-50 p-4 text-sm text-amber-950">
                  <p className="font-semibold">Source-data exception</p>
                  {rateExceptions.map((exception) => (
                    <p
                      key={`${exception.symbol}-${exception.section}`}
                      className="mt-1"
                    >
                      {exception.symbol}, section {exception.section}, prints a
                      peacekeeping rate of{" "}
                      {formatAssessmentRate(
                        exception.printed_peacekeeping_rate,
                      )}
                      ; the dollar amount implies{" "}
                      {formatAssessmentRate(
                        exception.implied_rate_from_gross_amount,
                      )}
                      . The printed dollar amount is used.
                    </p>
                  ))}
                  {derivedRows.map((exception) => (
                    <p
                      key={`${exception.symbol}-${exception.section}`}
                      className="mt-1"
                    >
                      {exception.symbol}, section {exception.section}, omits
                      this Member State row. Its {currency(exception.row.net)}{" "}
                      net amount is the residual required to match the printed
                      section total.
                    </p>
                  ))}
                </div>
              )}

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
