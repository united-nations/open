"use client";

import { useYearFiles } from "@/hooks/useYearFiles";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelHeading,
  FinancialPanelSection,
} from "@un-eosg/ui/components/financial-panel-parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { FinancialBreakdownRow } from "@un-eosg/ui/components/financial-breakdown-row";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { SidebarControls } from "@/components/SidebarControls";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { StageNotice } from "@/components/StageNotice";
import { YearNotice } from "@/components/YearNotice";
import {
  SidebarStackedTrend,
  type FinancingInstrumentDataPoint,
  type FinancingSeries,
} from "@/components/SidebarStackedTrend";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import {
  COST_CLASS_BAND_COLORS,
  COST_CLASS_KEYS,
  COST_CLASS_LABELS,
  COST_CLASS_SHORT,
  fiscalYearLabel,
  type CostClassKey,
} from "@/lib/budgetGroupings";
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import { formatBudget } from "@/lib/entities";
import { cycleLabel, peacekeepingCalendarYear } from "@/lib/globalYear";
import { useYearRanges } from "@/lib/useYearRanges";
import type { BudgetData, BudgetNodeSource } from "@/types";

import {
  PEACEKEEPING_METRICS,
  PEACEKEEPING_SIDEBAR_HASH,
  type PeacekeepingMetric,
} from "@/lib/peacekeepingBudget";

const COST_CLASS_TREND_SERIES: FinancingSeries[] = COST_CLASS_KEYS.map(
  (key) => ({
    key,
    label: COST_CLASS_SHORT[key] ?? COST_CLASS_LABELS[key] ?? key,
    color: COST_CLASS_BAND_COLORS[key]?.bg ?? "#6b7280",
  }),
);
const ADDITIONAL_AUTHORITY: FinancingSeries = {
  key: "commitment_authority",
  label: "Additional commitment authority",
  color: "#6b7280",
};

interface CostItem {
  references?: BudgetNodeSource[];
  label: string;
  amount: number;
}

/** Figures of one mission in the selected stage and cycle, from the page data. */
export interface PeacekeepingMissionFigures {
  fiscalYear: string;
  total: number | null;
  classes: Record<CostClassKey, number | null> | null;
  classReferences?: Partial<Record<CostClassKey, BudgetNodeSource[]>>;
  items: Record<CostClassKey, CostItem[]> | null;
  source?: BudgetNodeSource;
  references?: BudgetNodeSource[];
}

export interface PeacekeepingMissionSidebarProps {
  metric: PeacekeepingMetric;
  /** Calendar year in which the selected July–June cycle ends. */
  calendarYear: number;
  /** Calendar years with figures, per stage (for the stage notice). */
  stageYears: Record<PeacekeepingMetric, readonly number[]>;
  code: string;
  name: string;
  locationLabel: string | null;
  /** Null while the page data for the selected stage and cycle loads. */
  figures: PeacekeepingMissionFigures | null;
  /** The page data for the selected stage and cycle failed to load. */
  error?: string | null;
  onClose: () => void;
}

/** Every budget-pko file of one stage, keyed by dataset key (first year of the cycle). */
export function usePeacekeepingStageFiles(metric: PeacekeepingMetric) {
  const ranges = useYearRanges();
  const keys = (
    metric === "approved"
      ? ranges.budgetPkoApproved
      : metric === "proposed"
        ? ranges.budgetPkoProposed
        : ranges.budgetPko
  ).years;
  return useYearFiles<BudgetData>(`budget-pko-${metric}`, keys);
}

/** Calendar years (the year the cycle ends) in which a mission or account has figures. */
export function peacekeepingItemYears(
  files: readonly { key: number; data: BudgetData }[],
  code: string,
): number[] {
  return files
    .filter(({ data }) => missionTrendYear(data, code, 0).hasTotal)
    .map(({ key }) => peacekeepingCalendarYear(key));
}

function missionTrendYear(data: BudgetData, code: string, year: number) {
  const account = data.peacekeepingSupplement?.accounts.find(
    (row) => row.code === code,
  );
  const nodes = data.nodes.filter((node) => node.mission === code);
  const hasTotal = !!account || nodes.some((node) => node.tier === "mission");
  const point: FinancingInstrumentDataPoint = { year: fiscalYearLabel(year) };
  const sources: Record<string, BudgetNodeSource[]> = {};
  for (const key of COST_CLASS_KEYS) {
    const supplement = account?.breakdown.find(
      (row) => row.label === COST_CLASS_LABELS[key],
    );
    const node = nodes.find(
      (item) => item.tier === "class" && item.costClass === key,
    );
    point[key] = account
      ? (supplement?.amount ?? null)
      : (node?.amount ?? null);
    sources[key] = account
      ? supplement
        ? [supplement.source]
        : []
      : node
        ? collectBudgetNodeSources(node)
        : [];
  }
  const authority = account?.breakdown.find(
    (row) => row.label === ADDITIONAL_AUTHORITY.label,
  );
  point[ADDITIONAL_AUTHORITY.key] = authority?.amount ?? (hasTotal ? 0 : null);
  sources[ADDITIONAL_AUTHORITY.key] = authority ? [authority.source] : [];
  return { point, sources, hasTotal };
}

function CostClassBreakdownRow({
  metricLabel,
  label,
  amount,
  lines,
  maximum,
  color,
  references,
}: {
  metricLabel: string;
  references: BudgetNodeSource[];
  label: string;
  amount: number | null;
  lines: CostItem[];
  maximum: number;
  color: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const bar = (value: number | null) => (
    <span
      aria-hidden="true"
      className="relative h-1.5 overflow-hidden rounded-sm bg-gray-100"
    >
      <span
        className="absolute inset-y-0 start-0 rounded-sm bg-un-blue"
        style={{
          backgroundColor: color,
          width: `${maximum > 0 ? Math.min(100, (Math.max(0, value ?? 0) / maximum) * 100) : 0}%`,
        }}
      />
    </span>
  );
  const tooltip = (
    title: string,
    value: number | null,
    kind: string,
    sources: BudgetNodeSource[],
  ) => (
    <div className="space-y-2">
      <p className="text-xs text-gray-500">{kind}</p>
      <p className="text-sm font-medium">{title}</p>
      <p>
        {metricLabel}: {value === null ? "Unavailable" : formatBudget(value)}
      </p>
      <SourceReferenceLinks references={sources} />
    </div>
  );
  return (
    <FinancialBreakdownRow
      interactiveTooltip
      label={label}
      value={amount === null ? "—" : formatBudget(amount)}
      bar={bar(amount)}
      tooltip={tooltip(label, amount, "Budget group", references)}
      expanded={expanded}
      onToggle={lines.length ? () => setExpanded(!expanded) : undefined}
    >
      <ul className="mt-1 space-y-1">
        {lines.map((line, index) => (
          <FinancialBreakdownRow
            interactiveTooltip
            key={`${line.label}-${index}`}
            label={line.label}
            value={formatBudget(line.amount)}
            bar={bar(line.amount)}
            tooltip={tooltip(
              line.label,
              line.amount,
              `Class · ${label}`,
              line.references ?? [],
            )}
            depth={1}
          />
        ))}
      </ul>
    </FinancialBreakdownRow>
  );
}

export function PeacekeepingMissionSidebar({
  metric,
  calendarYear,
  stageYears,
  code,
  name,
  locationLabel,
  figures,
  error,
  onClose,
}: PeacekeepingMissionSidebarProps) {
  const metricLabel = PEACEKEEPING_METRICS[metric];
  const hasStage = stageYears[metric].includes(calendarYear);
  const stageFiles = usePeacekeepingStageFiles(metric);
  const itemYears = stageFiles.files
    ? peacekeepingItemYears(stageFiles.files, code)
    : null;
  const fiscalYear = figures?.fiscalYear ?? cycleLabel(calendarYear);
  const total = hasStage ? (figures?.total ?? null) : null;
  const classes = figures?.classes ?? null;
  const classReferences = figures?.classReferences;
  const items = figures?.items ?? null;
  const source = figures?.source;
  const references = figures?.references;
  const ready = hasStage && !error && total !== null;
  const trendRows = stageFiles.files?.map(({ key, data }) =>
    missionTrendYear(data, code, key),
  );
  const trendSources: Record<
    string,
    Record<string, BudgetNodeSource[]>
  > = Object.fromEntries(
    (trendRows ?? []).map(({ point, sources }) => [point.year, sources]),
  );
  const trend: FinancingInstrumentDataPoint[] | null =
    trendRows?.map(({ point }) => point) ?? null;

  const classRows = COST_CLASS_KEYS.map((key) => {
    const amount = classes?.[key] ?? null;
    const lines = items?.[key] ?? [];
    return { key, amount, lines };
  });
  const hasAdditionalAuthority = trend?.some(
    (point) => Number(point[ADDITIONAL_AUTHORITY.key]) > 0,
  );
  const trendSeries = hasAdditionalAuthority
    ? [...COST_CLASS_TREND_SERIES, ADDITIONAL_AUTHORITY]
    : COST_CLASS_TREND_SERIES;
  const titleId = "peacekeeping-mission-sidebar-title";

  return (
    <DetailDrawer titleId={titleId} onClose={onClose} className="sm:w-[32rem]">
      <FinancialDetailPanel
        title={<DrawerTitle>{code}</DrawerTitle>}
        titleId={titleId}
        busy={hasStage && !figures && !error}
        subtitle={
          <>
            {name}
            <br />
            {locationLabel ? `${locationLabel} · ` : ""}
            {fiscalYear}
          </>
        }
        controls={
          <>
            <PanelYearSelector
              years={itemYears ?? stageYears[metric]}
              kind="peacekeeping"
            />
            <SidebarControls
              shareHash={`${PEACEKEEPING_SIDEBAR_HASH}=${encodeURIComponent(code)}`}
              onClose={onClose}
              closeLabel="Close mission details"
            />
          </>
        }
        total={
          ready
            ? {
                label: metricLabel,
                value: (
                  <Tooltip
                    interactive
                    width={380}
                    content={
                      <SourceReferenceLinks
                        references={
                          references?.length
                            ? references
                            : source
                              ? [source]
                              : []
                        }
                      />
                    }
                  >
                    <SrcAggregate
                      partsId={partsId(
                        "budget-node",
                        "pko",
                        metric,
                        code,
                        fiscalYear,
                        total,
                      )}
                      from={`${metricLabel} ${fiscalYear}, ${code}: sum of cost classes`}
                      build={() =>
                        budgetRowsAggregate(
                          `${code} · ${metricLabel} · ${fiscalYear}`,
                          total,
                          classRows.flatMap((row) =>
                            row.amount === null
                              ? []
                              : [
                                  {
                                    label: row.key,
                                    amount: row.amount,
                                    references:
                                      classReferences?.[row.key] ?? [],
                                  },
                                ],
                          ),
                          {
                            value: total,
                            from: `budget-pko-${metric} · mission node amount (costClass total)`,
                          },
                        )
                      }
                    >
                      <span tabIndex={0}>{formatBudget(total)}</span>
                    </SrcAggregate>
                  </Tooltip>
                ),
              }
            : undefined
        }
        notice={
          ready || !hasStage
            ? undefined
            : error || stageFiles.error
              ? { tone: "error", description: error ?? stageFiles.error }
              : !figures || !itemYears
                ? { tone: "empty", description: "Loading mission details…" }
                : itemYears.length === 0
                  ? {
                      tone: "empty",
                      description: `No published ${metricLabel.toLowerCase()} for ${code} in any year.`,
                    }
                  : undefined
        }
        className="bg-white sm:w-full"
      >
        {!hasStage && (
          <StageNotice
            year={calendarYear}
            stage={metric}
            stages={stageYears}
            kind="peacekeeping"
          />
        )}
        {hasStage &&
          !ready &&
          !error &&
          figures &&
          itemYears &&
          itemYears.length > 0 && (
            <YearNotice
              year={calendarYear}
              years={itemYears}
              kind="peacekeeping"
              what={`${metricLabel} of ${code}`}
            />
          )}
        {ready && (
          <>
            {classRows.length > 0 && (
              <FinancialPanelSection
                heading={`${metricLabel} by budget group and class`}
              >
                <ul className="mt-3 space-y-1">
                  {classRows.map(({ key, amount, lines }) => (
                    <CostClassBreakdownRow
                      metricLabel={metricLabel}
                      key={`${code}-${fiscalYear}-${key}`}
                      label={COST_CLASS_LABELS[key] ?? key}
                      amount={amount}
                      references={classReferences?.[key] ?? []}
                      color={
                        COST_CLASS_BAND_COLORS[key]?.bg ??
                        "var(--color-un-blue)"
                      }
                      lines={lines}
                      maximum={Math.max(
                        0,
                        ...classRows.flatMap((row) => [
                          row.amount ?? 0,
                          ...row.lines.map((line) => line.amount),
                        ]),
                      )}
                    />
                  ))}
                </ul>
              </FinancialPanelSection>
            )}
            <div className="mt-4">
              <SidebarStackedTrend
                accessibleTableLabel={`${metricLabel} by budget group`}
                tooltipSources={(year, visibleKeys) =>
                  visibleKeys.flatMap((key) => trendSources[year]?.[key] ?? [])
                }
                showLegend={Boolean(hasAdditionalAuthority)}
                data={trend}
                series={trendSeries}
              />
            </div>

            {Boolean(references?.length || (source?.url && source.symbol)) && (
              <details
                key={`${code}-${fiscalYear}`}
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
                <div className="mt-3">
                  <SourceReferenceList
                    references={
                      references?.length
                        ? references
                        : source
                          ? [
                              {
                                ...source,
                                budgetItem: name,
                                label: metricLabel,
                              },
                            ]
                          : []
                    }
                  />
                </div>
              </details>
            )}
          </>
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
