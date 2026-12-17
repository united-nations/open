"use client";
import { useChartSearch } from "@/hooks/useChartSearch";

import { useCallback, useState } from "react";
import { GroupedTreemap } from "@un-eosg/ui/components/grouped-treemap";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { formatPercent } from "@un-eosg/ui/format-budget";
import { YearNotice } from "@/components/YearNotice";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";
import { navigateToSidebar, usePanelHashValue } from "@/hooks/useDeepLink";
import { useYearResource } from "@/hooks/useYearResource";
import {
  ASSESSMENT_ORGANIZATIONS_WITHOUT_ROWS,
  assessmentCoverageNotes,
  assessmentExcludedOrganizations,
  assessmentOrganizationGroups,
  assessmentTotals,
  assessmentMeasures,
  CEB_ASSESSMENT_COLORS,
  CEB_ASSESSMENTS_HASH,
  formatAssessmentAmount,
  loadCebAssessments,
} from "@/lib/cebAssessments";
import { formatBudget } from "@/lib/contributors";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { useListOptions } from "@/hooks/useListOptions";

const colors = CEB_ASSESSMENT_COLORS;

export function CebAssessmentsTreemap() {
  const chartSearch = useChartSearch("names");
  const listOptions = useListOptions();
  const { years } = useYearRanges().cebAssessments;
  const year = useGlobalYear();
  const hasYearData = years.includes(year);
  const [view, setView] = useState<"contributors" | "organizations">(
    "contributors",
  );
  const [showCurrent, setShowCurrent] = useState(true);
  const [showPrior, setShowPrior] = useState(true);
  const measures = assessmentMeasures(year);
  const load = useCallback(() => loadCebAssessments(year), [year]);
  const {
    value: data,
    loading,
    error,
  } = useYearResource(String(year), null, !hasYearData, load, null);
  const sourceContributors = data?.contributors ?? [];
  const organizationView = view === "organizations";
  const groups = organizationView
    ? assessmentOrganizationGroups(sourceContributors)
    : sourceContributors.map((contributor) => ({
        id: contributor.id,
        name: contributor.name,
        contributors: [contributor],
      }));
  const matches = groups.map((group) => ({
    ...group,
    ...assessmentTotals(group.contributors),
  }));
  const contributors = matches.flatMap((group) => group.contributors);
  const sourceRows = sourceContributors.flatMap(({ rows }) => rows);
  const coverageNotes = assessmentCoverageNotes(year, sourceRows);
  const absent = ASSESSMENT_ORGANIZATIONS_WITHOUT_ROWS[year];
  const organizationCount = new Set(sourceRows.map(([entity]) => entity)).size;
  const totals = assessmentTotals(contributors);
  const unknown = totals.unknownCurrent;
  const open = (id: string) =>
    navigateToSidebar(organizationView ? "entity" : CEB_ASSESSMENTS_HASH, id);
  // The panels live in CebAssessmentSidebars; the URL says which is open.
  const link = usePanelHashValue(
    organizationView ? "entity" : CEB_ASSESSMENTS_HASH,
  );
  // An organization link can end in `@outstanding` (a section marker).
  const selectedId = link?.split("@")[0] || null;
  if (!hasYearData)
    return <YearNotice year={year} years={years} what="Assessment data" />;
  const hasArea = (group: (typeof matches)[number]) =>
    (group.assessed.value ?? 0) > 0 ||
    (showPrior && (group.prior.value ?? 0) > 0);
  const leaves = matches.filter(hasArea).map((contributor) => {
    const assessed = Math.max(0, contributor.assessed.value ?? 0);
    const priorFill = showPrior ? Math.max(0, contributor.prior.value ?? 0) : 0;
    const unknownFill = Math.min(contributor.unknownCurrent, assessed);
    const fill = showCurrent
      ? Math.min(contributor.paidWithinAssessment, assessed - unknownFill)
      : 0;
    const layoutValue = Math.max(assessed, fill + unknownFill + priorFill);
    // Fills grow from the bottom, the dark same-year payments first. A
    // label sits on that dark fill at the bottom of the tile (white text),
    // or, when a third or more of the tile is white or there is no dark
    // fill, at the top in dark text: a tall, mostly unpaid tile then shows
    // its name on the first screen. A light backing keeps a top label
    // readable where it reaches into a fill.
    const whiteShare =
      layoutValue > 0
        ? (layoutValue - fill - unknownFill - priorFill) / layoutValue
        : 1;
    const darkFillBehindLabel = fill > 0 && whiteShare < 1 / 3;
    const currentAmount = formatAssessmentAmount(contributor.current);
    const priorAmount = formatAssessmentAmount(contributor.prior);
    const assessedAmount = formatAssessmentAmount(contributor.assessed);
    const paid = contributor.current.value;
    const showRate =
      showCurrent &&
      assessed > 0 &&
      !contributor.assessed.partial &&
      !contributor.current.partial &&
      paid !== null &&
      paid >= 0;
    const valueLabel = showRate
      ? `${formatPercent((paid / assessed) * 100)} of ${assessedAmount} paid in ${year} towards ${year}`
      : contributor.assessed.value === null
        ? "Assessment unknown"
        : `${assessedAmount} assessed`;
    return {
      key: contributor.id,
      label: contributor.name,
      value: assessed,
      layoutValue,
      color: "#fff",
      borderColor: colors.assessed,
      borderWidth: 2,
      borderFraction:
        layoutValue > assessed ? assessed / layoutValue : undefined,
      paleFill: fill < layoutValue,
      // The label can cross from the paid fill into the unpaid white area.
      labelHalo: darkFillBehindLabel && fill < layoutValue,
      textColor: darkFillBehindLabel ? "#fff" : "var(--color-gray-900)",
      valueLabel,
      listValueLabel: assessedAmount,
      // Short: the row already shows the assessed amount, and the totals
      // above name the payment year.
      listNote: [
        showRate
          ? `${formatPercent((paid / assessed) * 100)} paid towards ${year}`
          : contributor.assessed.value === null
            ? "Assessment unknown"
            : undefined,
        ...(showCurrent && !showRate
          ? [`${currentAmount} paid towards ${year}`]
          : []),
        ...(showPrior ? [`${priorAmount} towards earlier years`] : []),
      ]
        .filter(Boolean)
        .join(" · "),
      accessibleDescription: [
        showCurrent && fill === 0
          ? `${measures.current.label}: ${currentAmount}.`
          : "",
        showPrior && priorFill === 0
          ? `${measures.prior.label}: ${priorAmount}.`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
      data: contributor,
      segments: [
        {
          key: "current",
          label: measures.current.label,
          color: colors.current,
          value: fill,
          valueLabel: currentAmount,
        },
        {
          key: "unknownCurrent",
          label: "Payment status unknown",
          color: colors.unknown,
          value: unknownFill,
        },
        {
          key: "prior",
          label: measures.prior.label,
          color: colors.prior,
          value: priorFill,
          valueLabel: priorAmount,
        },
      ],
      onActivate: () => open(contributor.id),
    };
  });
  return (
    <div aria-busy={loading}>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <SegmentedControl
          label="Group assessments by"
          options={[
            { value: "contributors", label: "By contributor" },
            { value: "organizations", label: "By organization" },
          ]}
          value={view}
          onValueChange={(value) =>
            setView(
              value === "organizations" ? "organizations" : "contributors",
            )
          }
        />
      </div>
      <GroupedTreemap
        search={chartSearch}
        // Filter and colour key: directly above the chart, below search.
        secondaryControls={
          <div
            role="group"
            aria-label="Assessment measures"
            className="mt-3 flex flex-wrap gap-2"
          >
            <LegendLabel
              {...measures.assessed}
              label={`${measures.assessed.label} in ${year}`}
              color={colors.assessed}
              marker={
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 border-2"
                  style={{ borderColor: colors.assessed }}
                />
              }
            />
            <LegendLabel
              label={`Not covered by payments received in ${year}`}
              explanation={`The white part of a tile: the part of the ${year} assessment that the payments shown do not cover.`}
              color="#fff"
              marker={
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 border border-gray-400 bg-white"
                />
              }
            />
            <LegendLabel
              {...measures.current}
              color={colors.current}
              selected={showCurrent}
              onToggle={() => setShowCurrent((current) => !current)}
            />
            {unknown > 0 && (
              <LegendLabel
                label="Payment status unknown"
                color={colors.unknown}
              />
            )}
            <LegendLabel
              {...measures.prior}
              color={colors.prior}
              selected={showPrior}
              onToggle={() => setShowPrior((current) => !current)}
            />
          </div>
        }
        narrowView="chart"
        listOptions={listOptions}
        viewControlPlacement="start"
        rows={[{ key: "assessments", label: "Assessments", leaves }]}
        additionalListItems={matches
          .filter((group) => !hasArea(group))
          .map((group) => ({
            id: group.id,
            label: group.name,
            amount: group.assessed.value ?? 0,
            value: formatAssessmentAmount(group.assessed),
            description: [
              ...(showCurrent
                ? [
                    `${measures.current.label}: ${formatAssessmentAmount(group.current)}`,
                  ]
                : []),
              ...(showPrior
                ? [
                    `${measures.prior.label}: ${formatAssessmentAmount(group.prior)}`,
                  ]
                : []),
            ].join(". "),
            onOpen: () => open(group.id),
          }))}
        layout={{ leafGap: 1.5 }}
        showRowLabels={false}
        selectedId={selectedId}
        // Reverse decorative fills only; keep tooltips in measure order. The
        // fractional assessment outline follows the fill up from the bottom.
        plotClassName={`${BIG_CHART_HEIGHT_CLASS} [&_[aria-hidden].flex-col]:flex-col-reverse [&_[aria-hidden][style*='box-shadow'][style*='height']]:top-auto [&_button[style*='--color-gray-900']_span[aria-hidden].h-full.items-end]:items-start [&_button[style*='--color-gray-900']_span[aria-hidden].h-full.items-end>span]:rounded-sm [&_button[style*='--color-gray-900']_span[aria-hidden].h-full.items-end>span]:bg-white/85 [&_button[style*='--color-gray-900']_span[aria-hidden].h-full.items-end>span]:px-0.5 [&_button:not([style*='--color-gray-900'])]:[text-shadow:0_1px_2px_rgba(0,0,0,.85),0_0_1px_rgba(0,0,0,.85)]`}
        totalLabel={measures.assessed.label}
        summaries={[
          {
            key: "assessed",
            label: "Assessments payable",
            value: formatAssessmentAmount(totals.assessed),
          },
          {
            key: "current",
            label: `Paid towards ${year}`,
            value: formatAssessmentAmount(totals.current),
          },
          ...(unknown > 0
            ? [
                {
                  key: "unknown",
                  label: "Payment status unknown",
                  value: formatBudget(unknown),
                },
              ]
            : []),
          {
            key: "prior",
            label: "Paid towards earlier years",
            value: formatAssessmentAmount(totals.prior),
          },
        ]}
        showLeafValues
        formatValue={formatBudget}
        footer={
          <div className="space-y-2">
            {data && (
              <p className="text-sm text-gray-600">
                This view covers {organizationCount} organizations in {year}.
                Payments count in the year that the organization reported
                receiving them, so a {year} assessment paid later does not
                appear as paid towards {year}. Coverage varies by year. Totals
                include all reported amounts for included organizations and are
                marked partial if some amounts are missing. A payment appears in
                a tile only when the organization reported an assessment for the
                same year. The List view also shows records that have no tile.
              </p>
            )}
            {data && absent && (
              <p className="text-sm text-gray-600">
                Absent from the {year} annual assessments and payments data
                among organizations covered in 2020–2025: {absent.join(", ")}.
              </p>
            )}
            {data && (
              <p className="text-sm text-gray-600">
                Excluded from this view because payment data is unavailable:{" "}
                {assessmentExcludedOrganizations(year).join(", ")}.
              </p>
            )}
            {coverageNotes.map((note) => (
              <p key={note} className="text-sm text-gray-600">
                {note}
              </p>
            ))}
          </div>
        }
        emptyContent={
          <div className="flex h-full items-center justify-center text-sm text-gray-600">
            {loading
              ? "Loading assessments…"
              : error
                ? "Assessments could not be loaded."
                : showPrior
                  ? "No positive assessments or earlier-year payments."
                  : "No positive assessments."}
          </div>
        }
      />
    </div>
  );
}
