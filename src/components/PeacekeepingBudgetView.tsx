"use client";

import {
  peacekeepingAccountKind as pointKind,
  peacekeepingBudgetRowNodes,
  peacekeepingMetricLabel,
  peacekeepingMissionCode,
  resolvePeacekeepingLocation as resolveLocation,
} from "@/lib/peacekeepingBudgetRows";
import { useMapSearch } from "@/components/MapSearch";
import { viewOptionIcons } from "@/components/viewOptionIcons";
import {
  BIG_CHART_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { missionLocationLabel } from "@/lib/missionLocations";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { budgetRowsAggregate } from "@/lib/sources/budgetSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { RankedDetailList } from "@/components/RankedDetailList";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNarrowDefault } from "@/hooks/useNarrowDefault";
import { createPortal } from "react-dom";
import { YearLink } from "@/components/YearLink";
import {
  FinancialBubbleMap,
  MapBubbleLegendCircle,
} from "@/components/FinancialBubbleMap";
import { bubbleRadiusInput } from "@/lib/map-bubbles";
import { PeacekeepingMissionSidebar } from "@/components/PeacekeepingMissionSidebar";
import { PeacekeepingAccountSidebar } from "@/components/PeacekeepingAccountSidebar";
import { StageFallbackNotice, StageNotice } from "@/components/StageNotice";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { loadStaticData, loadYearData } from "@/lib/data";
import { formatBudget } from "@/lib/entities";
import { cn } from "@/lib/utils";
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import {
  COST_CLASS_KEYS,
  COST_CLASS_SHORT,
  type CostClassKey,
} from "@/lib/budgetGroupings";
import {
  cycleLabel,
  peacekeepingCalendarYear,
  peacekeepingKey,
  setBudgetStage,
  useBudgetStage,
  useGlobalYear,
} from "@/lib/globalYear";
import { pageYears } from "@/lib/pageYears";
import type {
  BudgetData,
  BudgetNode,
  BudgetNodeSource,
  PeacekeepingBudgetAccount,
  SecretariatEntitiesData,
  SecretariatMissionLocation,
} from "@/types";

import {
  PEACEKEEPING_METRICS,
  PEACEKEEPING_SIDEBAR_HASH,
  peacekeepingPeriod,
  type PeacekeepingMetric,
} from "@/lib/peacekeepingBudget";
import { useListOptions } from "@/hooks/useListOptions";

type PointKind = PeacekeepingBudgetAccount["category"];

const KIND_LABEL: Record<PointKind, string> = {
  pko: "Peacekeeping missions",
  support_office: "Support offices",
  support: "Service centres",
  support_account: "Peacekeeping support account",
};
const KIND_COLOR: Record<PointKind, string> = {
  pko: "#009edb",
  support_office: "var(--color-un-purple)",
  support: "#a0665c",
  support_account: "#287b69",
};
const GEOGRAPHIC_KINDS = ["pko", "support_office", "support"] as const;
const SUPPORT_ACCOUNT_CODE = "PK-SUPPORT";

const PAGE_STAGES = pageYears("/secretariat/peacekeeping-budget")?.stages;
if (!PAGE_STAGES)
  throw new Error("pageYears: no stages for /secretariat/peacekeeping-budget");
/** Calendar years (the year in which the cycle ends) with figures, per stage. */
const METRIC_YEARS: Record<PeacekeepingMetric, number[]> = PAGE_STAGES;

/** "2024/25 (July 2024 – June 2025)" for the calendar year 2025. */
function cycleTitle(calendarYear: number): string {
  return `${cycleLabel(calendarYear)} (July ${calendarYear - 1} – June ${calendarYear})`;
}

const MAX_MISSION_RADIUS_PX = 28;
const DOLLARS_PER_RADIUS_PIXEL_SQUARED = 1_500_000;

function proportionalAreaRadiusInput(amount: number) {
  return bubbleRadiusInput(
    amount,
    DOLLARS_PER_RADIUS_PIXEL_SQUARED * MAX_MISSION_RADIUS_PX ** 2,
    MAX_MISSION_RADIUS_PX,
  );
}

interface CostItem {
  references: BudgetNodeSource[];
  label: string;
  amount: number;
}

interface MissionRow {
  metricLabel: string;
  references: BudgetNodeSource[];
  classReferences: Record<CostClassKey, BudgetNodeSource[]>;
  code: string;
  name: string;
  location: SecretariatMissionLocation | undefined;
  kind: PointKind;
  total: number;
  classes: Record<CostClassKey, number | null>;
  items: Record<CostClassKey, CostItem[]>;
  source: BudgetNode["source"];
  account?: PeacekeepingBudgetAccount;
}

interface MissionCostClassLeaf {
  mission: MissionRow;
}

function buildRows(data: BudgetData, entities: SecretariatEntitiesData) {
  const metricLabel = peacekeepingMetricLabel(data);
  const { missions, accounts } = peacekeepingBudgetRowNodes(data);
  const classNodes = data.nodes.filter((node) => node.tier === "class");
  const itemNodes = data.nodes.filter((node) => node.tier === "item");
  const rows: MissionRow[] = missions.map((mission) => {
    const code = peacekeepingMissionCode(mission);
    const location = resolveLocation(code, entities);
    const classes = Object.fromEntries(
      COST_CLASS_KEYS.map((key) => {
        const match = classNodes.find(
          (node) => node.mission === code && node.costClass === key,
        );
        return [key, match ? match.amount : null];
      }),
    ) as Record<CostClassKey, number | null>;
    const classReferences = Object.fromEntries(
      COST_CLASS_KEYS.map((key) => [
        key,
        classNodes
          .filter((node) => node.mission === code && node.costClass === key)
          .flatMap((node) => collectBudgetNodeSources(node)),
      ]),
    ) as Record<CostClassKey, BudgetNodeSource[]>;
    const items = Object.fromEntries(
      COST_CLASS_KEYS.map((key) => {
        const lines = itemNodes
          .filter((node) => node.mission === code && node.costClass === key)
          .map((node) => ({
            label: node.label,
            amount: node.amount,
            references: collectBudgetNodeSources(node),
          }))
          .sort(
            (a, b) => b.amount - a.amount || a.label.localeCompare(b.label),
          );
        return [key, lines];
      }),
    ) as Record<CostClassKey, CostItem[]>;
    return {
      code,
      metricLabel,
      references: collectBudgetNodeSources(mission),
      classReferences,
      name: mission.label,
      location,
      kind: pointKind(code, location),
      total: mission.amount,
      classes,
      items,
      source: mission.source,
    };
  });
  for (const account of accounts) {
    rows.push({
      code: account.code,
      name: account.label,
      metricLabel,
      kind: account.category,
      location: resolveLocation(account.code, entities),
      total: account.amount,
      source: account.source,
      references: [account.source],
      classReferences: {
        military_police_personnel: [],
        civilian_personnel: [],
        operational_costs: [],
      },
      classes: {
        military_police_personnel: null,
        civilian_personnel: null,
        operational_costs: null,
      },
      items: {
        military_police_personnel: [],
        civilian_personnel: [],
        operational_costs: [],
      },
      account,
    });
  }
  rows.sort((a, b) => b.total - a.total || a.code.localeCompare(b.code));
  return rows;
}

interface MapPoint {
  lat: number;
  long: number;
  radius: number;
  color: PointKind;
  label: string;
  data: MissionRow;
}

function MissionTooltip({ mission }: { mission: MissionRow }) {
  const color = KIND_COLOR[mission.kind];
  const account = mission.account;
  return (
    <FinancialTooltip
      title={mission.name}
      parents={
        mission.kind === "support_account"
          ? []
          : [
              { label: KIND_LABEL[mission.kind], color },
              { label: mission.code },
            ]
      }
      context={account?.note ?? missionLocationLabel(mission.location)}
      total={{ label: mission.metricLabel, value: formatBudget(mission.total) }}
      rows={
        account
          ? account.breakdown.map(({ label, amount }) => ({
              label,
              value: formatBudget(amount),
              color,
            }))
          : COST_CLASS_KEYS.map((key) => ({
              label: COST_CLASS_SHORT[key] ?? key,
              value:
                mission.classes[key] === null
                  ? "Not published"
                  : formatBudget(mission.classes[key]!),
              color,
              share:
                mission.classes[key] !== null &&
                mission.classes[key]! >= 0 &&
                mission.total > 0
                  ? mission.classes[key]! / mission.total
                  : undefined,
            }))
      }
      notes={
        <SourceReferenceLinks
          references={[
            ...mission.references,
            ...Object.values(mission.classReferences).flat(),
          ]}
        />
      }
      actionHint="Select to explore details"
    />
  );
}

function MissionCostClassTreemap({
  rows,
  onOpen,
}: {
  rows: MissionRow[];
  onOpen: (code: string) => void;
}) {
  const listOptions = useListOptions();
  const treemapRows = rows.flatMap((mission) => {
    if (mission.total <= 0) return [];
    const color = KIND_COLOR[mission.kind];
    const groups =
      mission.account?.breakdown.map(({ label, amount }) => ({
        label,
        amount,
        key: label,
      })) ??
      COST_CLASS_KEYS.flatMap((costClass) => {
        const amount = mission.classes[costClass];
        return amount === null
          ? []
          : [
              {
                key: costClass,
                label: COST_CLASS_SHORT[costClass] ?? costClass,
                amount,
              },
            ];
      });
    const leaves = groups
      .filter(({ amount }) => amount > 0)
      .map(({ key, label, amount }) => ({
        key,
        label,
        value: amount,
        color,
        data: { mission },
        onActivate: () => onOpen(mission.code),
      }));
    if (leaves.length === 0) {
      leaves.push({
        key: "total",
        label: mission.name,
        value: mission.total,
        color,
        data: { mission },
        onActivate: () => onOpen(mission.code),
      });
    }
    return [
      {
        key: mission.code,
        label:
          mission.kind === "support_account" ? "Support account" : mission.code,
        value: mission.total,
        color,
        data: mission,
        leaves,
      } satisfies GroupedTreemapRow<
        MissionRow,
        never,
        MissionCostClassLeaf,
        never
      >,
    ];
  });

  return (
    <div>
      <GroupedTreemap<MissionRow, never, MissionCostClassLeaf, never>
        narrowView="chart"
        listOptions={listOptions}
        viewControlPlacement="start"
        hideHeader
        hideList
        rows={treemapRows}
        totalLabel="Total"
        plotClassName={BIG_CHART_HEIGHT_CLASS}
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        formatValue={(value) => formatBudget(value)}
        formatAccessibleValue={(value) => formatBudget(value)}
        showLeafValues
      />
    </div>
  );
}

/**
 * Place the mission tooltip beside the pointer, on the side with more room,
 * so that it never covers the pointer or the bubble under it. Vertically it
 * starts near the pointer and stays in the viewport (max height 32rem/80vh).
 */
/**
 * Map tooltip above the pointer, centred on it, as chart tooltips are; below
 * it only where there is too little room above. The tooltip grows away from
 * the pointer, so it never covers the bubble under the pointer.
 */
function mapTooltipPosition({ x, y }: { x: number; y: number }) {
  const width = 320;
  const gap = 12;
  const margin = 8;
  const left = Math.max(
    margin,
    Math.min(x - width / 2, window.innerWidth - width - margin),
  );
  const roomAbove = y - gap - margin;
  const roomBelow = window.innerHeight - y - gap - margin;
  return roomAbove >= 240 || roomAbove >= roomBelow
    ? { left, bottom: window.innerHeight - y + gap, maxHeight: roomAbove }
    : { left, top: y + gap, maxHeight: roomBelow };
}

/**
 * What the figures of the selected stage are, for which period and from
 * which documents: the peacekeeping counterpart of the programme-budget
 * stage line.
 */
function PeacekeepingStageSentence({
  data,
  metric,
}: {
  data: BudgetData;
  metric: PeacekeepingMetric;
}) {
  const period = peacekeepingPeriod(
    data.meta.fiscalYearEnd ?? peacekeepingCalendarYear(data.meta.year),
  );
  const supplement = data.peacekeepingSupplement;
  const symbols = [
    ...new Set(
      [
        ...data.nodes.map((node) => node.source),
        ...(supplement?.accounts ?? []).flatMap((account) => [
          account.source,
          ...account.breakdown.map((row) => row.source),
        ]),
        supplement?.publishedTotal.source,
      ]
        .map((source) => source?.symbol)
        .filter((symbol): symbol is string => Boolean(symbol)),
    ),
  ];
  const what =
    metric === "expenditure"
      ? "Expenditure"
      : metric === "approved"
        ? "Approved resources"
        : "Proposed resources";
  // One document for all accounts, or several: then each panel cites its own.
  const documents =
    symbols.length === 1 ? (
      <>
        as reported in{" "}
        <a
          className="underline decoration-gray-400 underline-offset-2 hover:text-un-blue"
          href={`https://docs.un.org/${symbols[0]}`}
          target="_blank"
          rel="noreferrer"
        >
          {symbols[0]}
        </a>
      </>
    ) : (
      "from the budget documents that each panel cites"
    );
  return (
    <>
      {what} for {period}, {documents}.
      {data.meta.scopeWarning.startsWith("Gross") && " Amounts are gross."}
    </>
  );
}

export function PeacekeepingBudgetView() {
  const listOptions = useListOptions();
  const metric: PeacekeepingMetric = useBudgetStage();
  // Calendar year in which the selected July–June cycle ends.
  const calendarYear = useGlobalYear();
  const [openedCode, setSelectedCode] = useState<string | null>(null);
  // The panel hash names only the mission or account; the stage and cycle
  // come from `?stage` and `?year`.
  const [pending, setPending] = useDeepLink({
    hashPrefix: PEACEKEEPING_SIDEBAR_HASH,
    onNavigateAway: () => setSelectedCode(null),
  });
  // Dataset key: the first year of the cycle.
  const year = peacekeepingKey(calendarYear);
  const hasData = METRIC_YEARS[metric].includes(calendarYear);
  const budgetCache = useRef(new Map<string, BudgetData>());
  const [budget, setBudget] = useState<BudgetData | null>(null);
  const [entities, setEntities] = useState<SecretariatEntitiesData | null>(
    null,
  );
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const requestKey = `${metric}-${year}`;
  const error =
    failure?.key === requestKey || failure?.key === "locations"
      ? failure.message
      : null;
  const [view, setView] = useState("map");
  useNarrowDefault(() => setView("list"));
  const showMap = view === "map";
  const [hiddenKinds, setHiddenKinds] = useState<PointKind[]>([]);
  const [mapTooltip, setMapTooltip] = useState<{
    mission: MissionRow;
    x: number;
    y: number;
  } | null>(null);
  const changeMetric = (next: PeacekeepingMetric) => {
    setBudgetStage(next);
    setMapTooltip(null);
  };
  const mapPointer = useRef({ x: 0, y: 0 });
  const tooltipCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepMapTooltip = () => {
    if (tooltipCloseTimer.current) clearTimeout(tooltipCloseTimer.current);
  };
  const closeMapTooltipSoon = () => {
    keepMapTooltip();
    tooltipCloseTimer.current = setTimeout(() => setMapTooltip(null), 180);
  };
  useEffect(() => {
    return () => {
      if (tooltipCloseTimer.current) clearTimeout(tooltipCloseTimer.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadStaticData<SecretariatEntitiesData>("secretariat-entities.json")
      .then((data) => {
        if (active) setEntities(data);
      })
      .catch(() => {
        if (active)
          setFailure({
            key: "locations",
            message: "Failed to load mission locations.",
          });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    // A stage without figures for the cycle shows a notice; nothing to load.
    if (!hasData) return;
    let active = true;
    const cached = budgetCache.current.get(requestKey);
    (cached
      ? Promise.resolve(cached)
      : loadYearData<BudgetData>(`budget-pko-${metric}`, year)
    )
      .then((data) => {
        budgetCache.current.set(requestKey, data);
        if (active) {
          setFailure(null);
          setBudget(data);
        }
      })
      .catch(() => {
        if (active)
          setFailure({
            key: requestKey,
            message: `Failed to load ${PEACEKEEPING_METRICS[metric].toLowerCase()} for ${cycleLabel(calendarYear)}.`,
          });
      });
    return () => {
      active = false;
    };
  }, [calendarYear, hasData, year, metric, requestKey]);

  const waitingForData =
    budget?.meta.year !== year ||
    budget?.meta.measure !== (metric === "approved" ? "appropriation" : metric);
  // Keep the loaded measure attached to its data until the replacement arrives.
  // Never show another stage or cycle in place of the selected one.
  const current = error || !hasData ? null : budget;
  const displayedMetric =
    current?.meta.measure === "appropriation"
      ? "approved"
      : current?.meta.measure === "proposed"
        ? "proposed"
        : "expenditure";
  const metricLabel = PEACEKEEPING_METRICS[current ? displayedMetric : metric];
  const openMission = useCallback(
    (code: string) => {
      setMapTooltip(null);
      setPending(null);
      setSelectedCode(code);
      replaceToSidebar(PEACEKEEPING_SIDEBAR_HASH, code);
    },
    [setPending],
  );
  const closeSidebar = () => {
    setPending(null);
    setSelectedCode(null);
    clearSidebarHash();
  };
  const rows = useMemo(() => {
    if (!current || !entities) return [];
    return buildRows(current, entities);
  }, [current, entities]);

  const selectedCode = pending ?? openedCode;
  // Figures for the panel only from the data of the selected stage and cycle.
  const panelData = hasData && !waitingForData && !error ? current : null;

  const visibleRows = useMemo(
    () => rows.filter((row) => !hiddenKinds.includes(row.kind)),
    [rows, hiddenKinds],
  );
  const missionFilters = (
    [...GEOGRAPHIC_KINDS, "support_account"] as const
  ).map((kind) => (
    <LegendLabel
      key={kind}
      label={KIND_LABEL[kind]}
      color={KIND_COLOR[kind]}
      selected={!hiddenKinds.includes(kind)}
      onToggle={() => {
        setMapTooltip(null);
        setHiddenKinds((current) =>
          current.includes(kind)
            ? current.filter((item) => item !== kind)
            : [...current, kind],
        );
      }}
    />
  ));

  const points = useMemo<MapPoint[]>(() => {
    return visibleRows
      .filter((row) => row.location)
      .map((row) => ({
        lat: row.location!.lat,
        long: row.location!.long,
        radius: proportionalAreaRadiusInput(row.total),
        color: row.kind,
        label: row.code,
        data: row,
      }));
  }, [visibleRows]);
  // The support account has no location, but its marker on the map is found
  // and highlighted like the located missions.
  const searchItems = useMemo(
    () =>
      visibleRows
        .filter((row) => row.location || row.kind === "support_account")
        .map((row) => ({ label: row.code, data: row })),
    [visibleRows],
  );
  const mapSearch = useMapSearch(
    searchItems,
    (item) => [item.data.code, item.data.name],
    "missions",
  );

  if (!entities) {
    return (
      <div className="flex h-[36rem] items-center justify-center bg-gray-50 text-gray-500">
        {error ?? "Loading peacekeeping budget…"}
      </div>
    );
  }

  const selectedRow = rows.find((row) => row.code === selectedCode);
  const supportAccount = visibleRows.find(
    (row) => row.kind === "support_account",
  );
  const visibleTotal = visibleRows.reduce((sum, row) => sum + row.total, 0);
  const inKind = current?.peacekeepingSupplement?.inKind;
  const selectedLocation =
    selectedCode && entities
      ? resolveLocation(selectedCode, entities)
      : undefined;

  return (
    <div className="relative flex w-full flex-col">
      <ChartFrame
        header={
          <div className="space-y-4">
            <div
              className="flex flex-wrap items-center gap-3"
              data-testid="peacekeeping-primary-controls"
            >
              <SegmentedControl
                label="Budget metric"
                value={metric}
                onValueChange={(value) => {
                  if (
                    value === "proposed" ||
                    value === "approved" ||
                    value === "expenditure"
                  )
                    changeMetric(value);
                }}
                options={(
                  [
                    {
                      value: "proposed",
                      label: "Proposed",
                      description:
                        "Proposed resources for the selected July–June financial year.",
                    },
                    {
                      value: "approved",
                      label: "Approved",
                      description:
                        "Approved appropriations printed in the mission budget reports.",
                    },
                    {
                      value: "expenditure",
                      label: "Expenditure",
                      description:
                        "Actual expenditure for the selected July–June financial year.",
                    },
                  ] as const
                ).map((option) => {
                  // A stage without figures stays selectable: the chart then
                  // names the cycles and stages that have figures.
                  const missing =
                    !METRIC_YEARS[option.value].includes(calendarYear);
                  return {
                    ...option,
                    label: missing ? `${option.label} · no data` : option.label,
                    description: missing
                      ? `No ${option.label} figures for ${cycleLabel(calendarYear)}.`
                      : option.description,
                  };
                })}
              />
            </div>
            <ChartHeader
              controls={
                <SegmentedControl
                  label="Peacekeeping view"
                  iconOnly
                  options={[
                    {
                      value: "treemap",
                      label: "Chart",
                      icon: viewOptionIcons.chart,
                    },
                    { value: "map", label: "Map", icon: viewOptionIcons.map },
                    {
                      value: "list",
                      label: "List",
                      icon: viewOptionIcons.list,
                    },
                  ]}
                  value={view}
                  onValueChange={(value) => {
                    setView(value);
                    setMapTooltip(null);
                  }}
                />
              }
              summaries={[
                {
                  key: "total",
                  label:
                    waitingForData && current
                      ? `${metricLabel} · ${cycleLabel(peacekeepingCalendarYear(current.meta.year))}`
                      : hiddenKinds.length
                        ? `Matching ${metricLabel.toLowerCase()}`
                        : metricLabel,
                  value: current ? (
                    <Tooltip
                      interactive
                      width={380}
                      content={
                        <div className="space-y-2 text-start font-normal">
                          <p className="font-medium">
                            {metricLabel} ·{" "}
                            {cycleTitle(
                              peacekeepingCalendarYear(current.meta.year),
                            )}
                          </p>
                          <p>
                            Sum of the peacekeeping accounts
                            {hiddenKinds.length
                              ? " matching the current filters"
                              : " in this view"}
                            . The source pages show the individual amounts.
                          </p>
                          {inKind && (
                            <p>
                              Voluntary contributions in kind are reported
                              separately ({formatBudget(inKind.amount)}).
                            </p>
                          )}
                          <SourceReferenceLinks
                            references={[
                              ...visibleRows.flatMap((row) => row.references),
                              ...(inKind ? [inKind.source] : []),
                              ...(current.peacekeepingSupplement
                                ? [
                                    current.peacekeepingSupplement
                                      .publishedTotal.source,
                                    ...(
                                      current.peacekeepingSupplement
                                        .adjustments ?? []
                                    ).flatMap(({ previous, source }) => [
                                      previous,
                                      source,
                                    ]),
                                  ]
                                : []),
                            ]}
                          />
                        </div>
                      }
                    >
                      <SrcAggregate
                        partsId={partsId(
                          "budget-node",
                          "pko-view",
                          metric,
                          current.meta.fiscalYear,
                          hiddenKinds.join("+"),
                        )}
                        from={`budget-pko-${metric} ${current.meta.fiscalYear} · sum of the shown accounts`}
                        build={() =>
                          budgetRowsAggregate(
                            `${metricLabel} ${current.meta.fiscalYear}`,
                            visibleTotal,
                            visibleRows.map((row) => ({
                              label: `${row.code} · ${row.name}`,
                              amount: row.total,
                              references: row.references,
                            })),
                          )
                        }
                      >
                        <span tabIndex={0}>{formatBudget(visibleTotal)}</span>
                      </SrcAggregate>
                    </Tooltip>
                  ) : (
                    "Unavailable"
                  ),
                },
              ]}
            />
          </div>
        }
      >
        <p className="mb-3 text-sm text-gray-600" data-peacekeeping-stage>
          <StageFallbackNotice
            year={calendarYear}
            stage={metric}
            stages={METRIC_YEARS}
            kind="peacekeeping"
            inline
          />
          {current && (
            <PeacekeepingStageSentence
              data={current}
              metric={displayedMetric}
            />
          )}{" "}
          The UN Truce Supervision Organization and the UN Military Observer
          Group in India and Pakistan are financed from the regular budget, so
          they are in{" "}
          <YearLink
            href="/secretariat/programme-budget/#regular-budget=section-5"
            className="underline decoration-gray-400 underline-offset-2 hover:text-un-blue"
          >
            section 5 of the programme budget
          </YearLink>
          , not on this page.
        </p>
        {showMap && hasData && <div className="mb-3">{mapSearch.field}</div>}
        {/* Filter and colour key: the control directly above the chart. */}
        <div
          role="group"
          aria-label="Peacekeeping budget categories"
          className="mb-3 flex flex-wrap gap-2"
        >
          {missionFilters}
        </div>
        <div
          className="relative"
          aria-busy={hasData && waitingForData && !error}
        >
          <DelayedChartLoading
            pending={hasData && waitingForData && !error}
            requestKey={requestKey}
          />
          {waitingForData && current && (
            <p
              role="status"
              className="absolute end-0 top-0 z-10 bg-white px-2 text-xs text-gray-600"
            >
              Loading {PEACEKEEPING_METRICS[metric].toLowerCase()}{" "}
              {cycleLabel(calendarYear)}; showing {current.meta.fiscalYear}{" "}
              until ready…
            </p>
          )}
          {!hasData ? (
            <StageNotice
              year={calendarYear}
              stage={metric}
              stages={METRIC_YEARS}
              kind="peacekeeping"
            />
          ) : (
            !current && (
              <p role="status" className="p-6">
                {error ?? "Loading peacekeeping budget…"}
              </p>
            )
          )}
          {hasData && view === "treemap" && (
            <section className="order-1">
              <MissionCostClassTreemap
                rows={visibleRows}
                onOpen={openMission}
              />
            </section>
          )}
          {hasData && view === "list" && (
            <section className="order-1">
              <RankedDetailList
                {...listOptions}
                label="Peacekeeping budget accounts"
                items={visibleRows.map((row) => ({
                  id: row.code,
                  label: row.name,
                  // The acronym of every mission and office, as the
                  // other rows show it; the support account has none.
                  description:
                    row.kind === "support_account"
                      ? row.account?.note
                      : row.account?.note
                        ? `${row.code} · ${row.account.note}`
                        : row.code,
                  amount: row.total,
                  value: formatBudget(row.total),
                  group: {
                    key: row.kind,
                    label: KIND_LABEL[row.kind],
                    color: KIND_COLOR[row.kind],
                  },
                  color: KIND_COLOR[row.kind],
                  onOpen: () => openMission(row.code),
                }))}
              />
            </section>
          )}
          <section className="order-3" hidden={!showMap || !hasData}>
            <div className="relative">
              <FinancialBubbleMap
                subject="mission"
                className="pko-dot-map relative border border-gray-200 bg-white"
                onPointerMoveCapture={(event) => {
                  mapPointer.current = { x: event.clientX, y: event.clientY };
                }}
                data={points}
                colorDomain={[...GEOGRAPHIC_KINDS]}
                colors={GEOGRAPHIC_KINDS.map((kind) => KIND_COLOR[kind])}
                radius={MAX_MISSION_RADIUS_PX}
                height={520}
                highlightedDataPoints={
                  selectedCode ? [selectedCode] : (mapSearch.highlighted ?? [])
                }
                dimmedOpacity={
                  selectedCode ? undefined : mapSearch.dimmedOpacity
                }
                onSeriesMouseClick={(point: MapPoint | undefined) => {
                  const code =
                    point?.data?.code ??
                    (typeof point?.label === "string"
                      ? point.label
                      : undefined);
                  if (code) openMission(code);
                }}
                ariaLabel={`Map of peacekeeping ${metricLabel.toLowerCase()} in ${cycleTitle(calendarYear)}`}
                onSeriesMouseOver={(point: MapPoint | undefined) => {
                  if (!point) {
                    closeMapTooltipSoon();
                    return;
                  }
                  keepMapTooltip();
                  setMapTooltip({ mission: point.data, ...mapPointer.current });
                }}
                overlay={
                  supportAccount &&
                  ((radiusScale) => {
                    const selected = selectedCode === supportAccount.code;
                    // Dimmed like the map bubbles that the selection or the
                    // search leaves out.
                    const dimmed = selectedCode
                      ? !selected
                      : mapSearch.highlighted !== undefined &&
                        !mapSearch.highlighted.includes(supportAccount.code);
                    const amount = formatBudget(supportAccount.total);
                    return (
                      <Tooltip
                        content={<MissionTooltip mission={supportAccount} />}
                        interactive
                        width={320}
                      >
                        <button
                          type="button"
                          aria-label={`Support account, ${amount}, no location`}
                          aria-current={selected ? "true" : undefined}
                          data-map-overlay-point=""
                          className={cn(
                            "flex min-h-11 items-center gap-2 rounded-sm border bg-white/95 px-3 py-2 text-start text-xs text-gray-700 shadow-sm transition-opacity hover:border-gray-400 focus-visible:outline-2 focus-visible:outline-un-blue max-sm:shadow-none",
                            selected
                              ? "border-un-blue outline-2 outline-un-blue"
                              : "border-gray-200",
                            dimmed && "opacity-30",
                          )}
                          onClick={() => openMission(supportAccount.code)}
                        >
                          <MapBubbleLegendCircle
                            color={KIND_COLOR.support_account}
                            radius={
                              Math.sqrt(
                                Math.max(0, supportAccount.total) /
                                  DOLLARS_PER_RADIUS_PIXEL_SQUARED,
                              ) * radiusScale
                            }
                          />
                          <span className="flex flex-col">
                            <span className="font-medium text-gray-900">
                              Support account
                            </span>
                            <span>{amount} · no location</span>
                          </span>
                        </button>
                      </Tooltip>
                    );
                  })
                }
              />
            </div>
            <div
              className="mt-3 max-w-2xl space-y-2 text-xs leading-relaxed text-gray-500"
              data-map-notes
            >
              <p>
                Geographic dots show representative locations. The support
                account marker represents shared support for peacekeeping
                operations.
              </p>
            </div>
          </section>
        </div>
      </ChartFrame>

      {mapTooltip &&
        showMap &&
        !selectedCode &&
        createPortal(
          <div
            role="dialog"
            aria-label={`${mapTooltip.mission.code} expenditure and sources`}
            className="fixed z-[100] max-h-[min(32rem,80vh)] w-80 overflow-y-auto rounded-md border border-gray-200 bg-white p-3 shadow-lg"
            style={mapTooltipPosition(mapTooltip)}
            onMouseEnter={keepMapTooltip}
            onMouseLeave={closeMapTooltipSoon}
            onFocusCapture={keepMapTooltip}
            onBlurCapture={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                closeMapTooltipSoon();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setMapTooltip(null);
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <MissionTooltip mission={mapTooltip.mission} />
          </div>,
          document.body,
        )}
      {selectedCode &&
        (selectedRow?.account ||
        selectedCode === SUPPORT_ACCOUNT_CODE ||
        // Without figures for this cycle, the latest loaded data still tells
        // whether the code is an account (only for the kind of panel).
        (!selectedRow &&
          budget?.peacekeepingSupplement?.accounts.some(
            (account) => account.code === selectedCode,
          )) ? (
          <PeacekeepingAccountSidebar
            key={selectedCode}
            code={selectedCode}
            metric={metric}
            calendarYear={calendarYear}
            stageYears={METRIC_YEARS}
            data={panelData}
            error={error}
            onClose={closeSidebar}
          />
        ) : (
          <div className="order-4">
            <PeacekeepingMissionSidebar
              key={selectedCode}
              metric={metric}
              calendarYear={calendarYear}
              stageYears={METRIC_YEARS}
              code={selectedCode}
              name={selectedRow?.name ?? selectedLocation?.name ?? selectedCode}
              locationLabel={
                missionLocationLabel(
                  selectedRow?.location ?? selectedLocation,
                ) ?? null
              }
              figures={
                panelData
                  ? {
                      fiscalYear: panelData.meta.fiscalYear,
                      total: selectedRow ? selectedRow.total : null,
                      classes: selectedRow ? selectedRow.classes : null,
                      items: selectedRow ? selectedRow.items : null,
                      classReferences: selectedRow?.classReferences,
                      source: selectedRow?.source,
                      references: panelData.nodes
                        .filter((node) => node.mission === selectedCode)
                        .flatMap((node) => collectBudgetNodeSources(node)),
                    }
                  : null
              }
              error={error}
              onClose={closeSidebar}
            />
          </div>
        ))}
    </div>
  );
}
