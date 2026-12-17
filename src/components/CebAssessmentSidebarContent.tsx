"use client";

import { useCallback, useState } from "react";
import { YearLink } from "@/components/YearLink";
import { SHOW_REGULAR_BUDGET_OUTSTANDING } from "@/lib/featureFlags";
import { loadYearData } from "@/lib/data";
import {
  REGULAR_BUDGET_CONTRIBUTORS_PATH,
  REGULAR_BUDGET_OUTSTANDING_SECTION,
} from "@/lib/regularBudgetOutstanding";
import type { RegularBudgetContributorsData } from "@/types";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { formatPercent } from "@un-eosg/ui/format-budget";
import {
  FinancialPanelBar,
  FinancialPanelHeading,
  FinancialPanelRankedRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { CebAssessmentTrendsChart } from "@/components/CebAssessmentTrendsChart";
import { PageSourceLink } from "@/components/PageSources";
import { useYearResource } from "@/hooks/useYearResource";
import {
  assessmentEntities,
  assessmentContributorsForEntity,
  assessmentTotals,
  assessmentCoverageNotes,
  assessmentMeasures,
  CEB_ASSESSMENT_COLORS,
  formatAssessmentAmount,
  loadCebAssessments,
  sumAssessments,
  systemAssessmentTrendPoint,
} from "@/lib/cebAssessments";
import { formatBudget } from "@/lib/contributors";
import { useYearRanges } from "@/lib/useYearRanges";

const colors = CEB_ASSESSMENT_COLORS;

/**
 * A link to the Member State's regular-budget panel (payment status and
 * outstanding balance), only for Member States in the latest assessment.
 */
function RegularBudgetMemberLink({ name }: { name: string }) {
  const { years } = useYearRanges().regularBudgetContributors;
  const latest = Math.max(...years);
  const load = useCallback(
    () =>
      loadYearData<RegularBudgetContributorsData>(
        "regular-budget-contributors",
        latest,
      ).then(({ contributors }) =>
        contributors.some((item) => item.name === name),
      ),
    [latest, name],
  );
  const { value: member, error } = useYearResource(
    `${latest}:${name}`,
    false,
    false,
    load,
    false,
  );
  if (error)
    return (
      <p role="status" className="text-sm text-red-700">
        Regular-budget membership could not be loaded.
      </p>
    );
  if (!member) return null;
  return (
    <p className="text-sm" data-regular-budget-link>
      <YearLink
        href={`${REGULAR_BUDGET_CONTRIBUTORS_PATH}#regular-budget-contributor=${encodeURIComponent(name)}`}
        className="text-un-blue-text underline underline-offset-2"
      >
        UN regular budget: honour-roll status
        {SHOW_REGULAR_BUDGET_OUTSTANDING && " and outstanding balance"} of{" "}
        {name}
      </YearLink>
    </p>
  );
}

export function useCebAssessmentHistory(
  id: string | undefined,
  name: string | undefined,
  entity?: string,
) {
  const { years } = useYearRanges().cebAssessments;
  const load = useCallback(async () => {
    const datasets = await Promise.all(years.map(loadCebAssessments));
    return datasets.map((data) => {
      const contributor = data.contributors.find((contributor) =>
        id
          ? contributor.id === id
          : contributor.name === name ||
            contributor.aliases.some((alias) => alias === name),
      );
      const contributors = entity
        ? assessmentContributorsForEntity(data.contributors, entity)
        : contributor
          ? [contributor]
          : [];
      return {
        year: data.year,
        name: entity ?? contributor?.name,
        aliases: contributor?.aliases,
        contributors,
        rows: contributors.flatMap(({ rows }) => rows),
      };
    });
  }, [id, name, entity, years]);
  return useYearResource(
    entity ?? id ?? name ?? "",
    null,
    !id && !name && !entity,
    load,
    null,
  );
}

export function CebAssessmentSidebarContent({
  resource: { value: history, loading, error },
  year,
  breakdown = "organizations",
}: {
  resource: ReturnType<typeof useCebAssessmentHistory>;
  year: number;
  breakdown?: "organizations" | "contributors";
}) {
  const [showAllEntities, setShowAllEntities] = useState(false);
  const measures = assessmentMeasures(year);
  const selected = history?.find((point) => point.year === year);
  const selectedRows = selected?.rows ?? [];
  const coverageNotes = assessmentCoverageNotes(year, selectedRows);
  const byContributor = breakdown === "contributors";
  const groups = byContributor
    ? (selected?.contributors ?? []).map((contributor) => ({
        entity: contributor.name,
        key: contributor.id,
        ...assessmentTotals([contributor]),
      }))
    : assessmentEntities(selectedRows).map((entry) => ({
        ...entry,
        key: entry.entity,
      }));
  const entities = groups
    .map((entity) => {
      const currentFill = Math.max(0, entity.current.value ?? 0);
      const priorFill = Math.max(0, entity.prior.value ?? 0);
      return {
        ...entity,
        currentFill,
        priorFill,
        stack: currentFill + entity.unknownCurrent + priorFill,
      };
    })
    .sort((a, b) => (b.assessed.value ?? 0) - (a.assessed.value ?? 0));
  const maxBar = Math.max(
    1,
    ...entities.map(({ assessed, stack }) =>
      Math.max(assessed.value ?? 0, stack),
    ),
  );
  const visibleEntities = showAllEntities ? entities : entities.slice(0, 10);
  const reported = (history ?? []).map(systemAssessmentTrendPoint);
  const totals = sumAssessments(selectedRows);
  const unknown = entities.reduce(
    (sum, entity) => sum + entity.unknownCurrent,
    0,
  );
  const hasHistory = reported.some(({ assessed, current, prior }) =>
    [assessed, current, prior].some(({ value }) => value !== null),
  );

  return (
    <section
      className="space-y-4 border-t border-gray-200 pt-5"
      aria-label="Assessments and payments"
    >
      <FinancialPanelHeading>Assessments and payments</FinancialPanelHeading>
      <p className="text-sm text-gray-600">
        {byContributor
          ? "Assessments are the amounts that the members of this organization must pay, as set by its governing body. The payments show how much of these amounts the organization received."
          : "Assessments are the amounts that the governing bodies of UN organizations set for this contributor. The payments show how much of these amounts the organizations received."}
      </p>
      {selectedRows.length > 0 && (
        <dl className="space-y-2 text-sm">
          {[
            {
              ...measures.assessed,
              color: colors.assessed,
              value: formatAssessmentAmount(totals.assessed),
            },
            {
              ...measures.current,
              color: colors.current,
              value: formatAssessmentAmount(totals.current),
            },
            ...(unknown > 0
              ? [
                  {
                    label: "Payment status unknown",
                    explanation: undefined,
                    color: colors.unknown,
                    value: formatBudget(unknown),
                  },
                ]
              : []),
            {
              ...measures.prior,
              color: colors.prior,
              value: formatAssessmentAmount(totals.prior),
            },
          ].map(({ label, explanation, color, value }) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-4"
            >
              <dt className="min-w-0">
                <LegendLabel
                  label={label}
                  explanation={explanation}
                  color={color}
                  variant="inline"
                  showMarker={false}
                />
              </dt>
              <dd className="shrink-0 text-right font-medium tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {loading && (
        <p role="status" className="text-sm text-gray-600">
          Loading assessments…
        </p>
      )}
      {error && (
        <p role="status" className="text-sm text-gray-600">
          Assessments could not be loaded.
        </p>
      )}
      {history && (
        <>
          {entities.length ? (
            <div className="space-y-2">
              <FinancialPanelHeading subheading>
                By {byContributor ? "contributor" : "organization"}
              </FinancialPanelHeading>
              <div className="flex justify-end gap-3 text-right text-xs font-medium text-gray-600">
                <span className="w-16">Assessment</span>
                <span className="flex min-w-14 justify-end whitespace-nowrap [&>*]:py-0 [&>*]:font-medium [&>*]:text-gray-600">
                  <LegendLabel
                    label="Paid %"
                    color="currentColor"
                    explanation={
                      <span data-paid-percent-note>
                        Paid % is the amount that the organization reported as
                        received in {year} towards its {year} assessment,
                        divided by that assessment. Payments received after the
                        reporting period are not included, so a low share or 0%
                        can also mean that the payment came later.
                      </span>
                    }
                    variant="inline"
                    showMarker={false}
                    tooltipWidth={320}
                  />
                </span>
              </div>
              {visibleEntities.map(
                ({
                  entity,
                  key,
                  assessed,
                  current,
                  prior,
                  unknownCurrent,
                  currentFill,
                  priorFill,
                  stack,
                }) => {
                  const amount = assessed.value ?? 0;
                  const assessmentPosition = `${(amount / maxBar) * 100}%`;
                  const paidLabel =
                    amount > 0 &&
                    !assessed.partial &&
                    current.value !== null &&
                    !current.partial
                      ? formatPercent((current.value / amount) * 100)
                      : null;
                  const receipts = [
                    {
                      label: measures.current.label,
                      value: formatAssessmentAmount(current),
                      amount: currentFill,
                      color: colors.current,
                    },
                    {
                      label: "Payment status unknown",
                      value: formatBudget(unknownCurrent),
                      amount: unknownCurrent,
                      color: colors.unknown,
                    },
                    {
                      label: measures.prior.label,
                      value: formatAssessmentAmount(prior),
                      amount: priorFill,
                      color: colors.prior,
                    },
                  ].filter(
                    ({ label, amount }) =>
                      label !== "Payment status unknown" || amount > 0,
                  );
                  const assessmentLabel = formatAssessmentAmount(assessed);
                  const tooltipRows = [
                    {
                      label: measures.assessed.label,
                      value: assessmentLabel,
                      marker: (
                        <span
                          aria-hidden="true"
                          className="flex w-2 shrink-0 justify-center"
                        >
                          <span
                            className="h-3 w-0.5 rounded-full"
                            style={{ backgroundColor: colors.assessed }}
                          />
                        </span>
                      ),
                    },
                    ...receipts,
                  ];
                  return (
                    <div key={key} className="flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <FinancialPanelRankedRow
                          label={entity}
                          value={assessmentLabel}
                        >
                          <Tooltip delayDuration={200}>
                            <TooltipTrigger asChild>
                              <div
                                tabIndex={0}
                                className="relative isolate flex min-w-0 flex-1 cursor-help"
                                aria-label={`${entity}. ${tooltipRows.map(({ label, value }) => `${label}: ${value}`).join(". ")}`}
                              >
                                {amount > 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-1/2 left-0 -z-10 h-px -translate-y-1/2 bg-gray-300"
                                    style={{ width: assessmentPosition }}
                                  />
                                )}
                                <FinancialPanelBar
                                  percent={(stack / maxBar) * 100}
                                  segments={receipts.map(
                                    ({ label, amount, color }) => ({
                                      id: label,
                                      percent:
                                        stack > 0 ? (amount / stack) * 100 : 0,
                                      color,
                                    }),
                                  )}
                                />
                                {assessed.value !== null && amount >= 0 && (
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                                    style={{
                                      left: assessmentPosition,
                                      backgroundColor: colors.assessed,
                                    }}
                                  />
                                )}
                              </div>
                            </TooltipTrigger>
                            <TooltipContent
                              side="top"
                              className="border border-slate-200 bg-white text-slate-800 shadow-lg"
                            >
                              <FinancialTooltip
                                title={entity}
                                rows={tooltipRows}
                              />
                            </TooltipContent>
                          </Tooltip>
                        </FinancialPanelRankedRow>
                      </div>
                      <span className="w-14 shrink-0 text-right text-xs text-gray-600 tabular-nums">
                        {paidLabel ?? (
                          <>
                            <span aria-hidden="true">—</span>
                            <span className="sr-only">
                              Payment percentage unavailable
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  );
                },
              )}
              {!showAllEntities && entities.length > visibleEntities.length && (
                <button
                  type="button"
                  onClick={() => setShowAllEntities(true)}
                  className="text-xs text-gray-600 underline hover:text-gray-900"
                >
                  Show all {entities.length} {breakdown}
                </button>
              )}
              <p className="text-xs text-gray-600">
                Paid %: share of the {year} assessment received in {year}; later
                payments are not included.
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-600">
              No assessment data for {year}.
            </p>
          )}
          {hasHistory && (
            <div className="space-y-2">
              <FinancialPanelHeading subheading>
                Payments by year received
              </FinancialPanelHeading>
              <CebAssessmentTrendsChart
                data={reported}
                accessibleTableLabel="Assessments and payments by year received"
              />
              <p className="text-xs text-gray-600">
                Figures reflect the amounts reported for each year. Coverage can
                vary between years.
              </p>
            </div>
          )}
          {!byContributor && selected?.name && (
            <RegularBudgetMemberLink name={selected.name} />
          )}
          {SHOW_REGULAR_BUDGET_OUTSTANDING &&
            byContributor &&
            selected?.name === "UN Secretariat" && (
              <p className="text-sm">
                <YearLink
                  href={`${REGULAR_BUDGET_CONTRIBUTORS_PATH}#${REGULAR_BUDGET_OUTSTANDING_SECTION}`}
                  className="text-un-blue-text underline underline-offset-2"
                >
                  Regular-budget balances by Member State
                </YearLink>
              </p>
            )}
          {coverageNotes.map((note) => (
            <p key={note} className="text-xs text-gray-600">
              {note}
            </p>
          ))}
          <p className="text-xs text-gray-600">
            Source: <PageSourceLink source="cebAssessments" />.
          </p>
        </>
      )}
    </section>
  );
}
