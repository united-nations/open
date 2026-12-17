"use client";

import { PanelNotFound } from "@/components/PanelNotFound";
import { viewOptionIcons } from "@/components/viewOptionIcons";
import { isNarrowScreen } from "@/hooks/useNarrowDefault";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";
import { TreemapLabel } from "@/components/charts/TreemapLabel";
import styles from "./SDGsGrid.module.css";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import {
  TreemapTileInteractionCue,
  activateTreemapTileOnKeyDown,
  treemapTileFillInteractionClassName,
  treemapTileInteractionClassName,
  treemapTileLayoutTransitionClassName,
  treemapTileBaseBorderClassName,
} from "@un-eosg/ui/components/treemap-tile-interaction";
import { squarifyDense } from "@/lib/treemapLayout";

import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import SDGModal from "./SDGModal";
import { RankedDetailList } from "@/components/RankedDetailList";
import { YearNotice } from "@/components/YearNotice";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "@/components/OrganizationHierarchySelect";
import { loadStaticData } from "@/lib/data";
import type { Entity } from "@/types";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { SegmentedControl } from "@un-eosg/ui/components/segmented-control";
import { formatBudget } from "@/lib/entities";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import {
  SDG,
  SDGExpensesData,
  SDG_EXTRA_GROUPS,
  getSDGKey,
  getSDGLabel,
  getSDGColor,
  getSDGDetail,
  getSDGNumber,
  sdgGroupTotal,
} from "@/lib/sdgs";
import { useListOptions } from "@/hooks/useListOptions";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface TreemapItem {
  value: number;
  name: string;
}

// Match the shared treemap's group gutter: 0.4% of plot height.
// Convert horizontal gaps by the aspect ratio to keep both axes equal in pixels.
const SDG_GAP = 0.4;
const SDG_LABEL_INSET = 1;
const SDG_TRANSITION_MS = 1400;
const ITEMS_PER_ROW = 6;

// Grid layout: equal squares with room for names on phones.
// Positions are percentages of the container, so cellHeight must be scaled by
// the container's width/height for the tiles to paint as squares.
function gridLayout(
  items: TreemapItem[],
  containerAspect: number,
  perRow = ITEMS_PER_ROW,
  stackLabels = false,
): (Rect & { data: TreemapItem })[] {
  if (items.length === 0 || !(containerAspect > 0)) return [];
  const columnGap = SDG_GAP / containerAspect;
  const numRows = Math.ceil(items.length / perRow);
  const cols = Math.min(perRow, items.length);
  const totalColGaps = (cols - 1) * columnGap;
  const totalRowGaps = (numRows - 1) * SDG_GAP;

  let cellWidth = (100 - (perRow - 1) * columnGap) / perRow;
  let cellHeight = cellWidth * containerAspect * (stackLabels ? 1.25 : 1);
  const unscaledHeight = numRows * cellHeight + totalRowGaps;
  if (unscaledHeight > 100) {
    cellHeight = (100 - totalRowGaps) / numRows;
    if (!stackLabels) cellWidth = cellHeight / containerAspect;
  }

  const gridWidth = cols * cellWidth + totalColGaps;
  const xOffset = (100 - gridWidth) / 2;

  return items.map((item, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    return {
      x: xOffset + col * (cellWidth + columnGap),
      y: row * (cellHeight + SDG_GAP),
      width: cellWidth,
      height: cellHeight,
      data: item,
    };
  });
}

// Treemap layout: sizes proportional to value
function treemapLayout(
  items: TreemapItem[],
  containerAspect: number,
  height = 100,
): (Rect & { data: TreemapItem })[] {
  if (items.length === 0 || !(containerAspect > 0)) return [];
  const columnGap = SDG_GAP / containerAspect;
  const totalValue = items.reduce((sum, item) => sum + item.value, 0);
  if (totalValue === 0) return gridLayout(items, containerAspect);

  const rows: TreemapItem[][] = [];
  for (let i = 0; i < items.length; i += ITEMS_PER_ROW) {
    rows.push(items.slice(i, i + ITEMS_PER_ROW));
  }
  const rowTotals = rows.map((row) =>
    row.reduce((sum, item) => sum + item.value, 0),
  );
  const grandTotal = rowTotals.reduce((sum, t) => sum + t, 0);
  const totalRowGaps = (rows.length - 1) * SDG_GAP;
  const availableHeight = height - totalRowGaps;

  const results: (Rect & { data: TreemapItem })[] = [];
  let currentY = 0;

  rows.forEach((row, rowIndex) => {
    const rowTotal = rowTotals[rowIndex];
    const rowHeight = (rowTotal / grandTotal) * availableHeight;
    const totalItemGaps = (row.length - 1) * columnGap;
    const availableWidth = 100 - totalItemGaps;
    let currentX = 0;

    row.forEach((item) => {
      const itemWidth = (item.value / rowTotal) * availableWidth;
      results.push({
        x: currentX,
        y: currentY,
        width: itemWidth,
        height: rowHeight,
        data: item,
      });
      currentX += itemWidth + columnGap;
    });
    currentY += rowHeight + SDG_GAP;
  });
  return results;
}

export default function SDGsGrid({
  treemapOnly = false,
}: {
  treemapOnly?: boolean;
}) {
  const listOptions = useListOptions();
  const yearRanges = useYearRanges();
  const SDG_YEARS = yearRanges.sdgExpenses.years;

  const [sdgs, setSdgs] = useState<SDG[]>([]);
  const [selectedSDG, setSelectedSDG] = useState<SDG | null>(null);
  const [view, setView] = useState(treemapOnly ? "spending" : "goals");
  const showList = view === "list";
  const showSpending = view === "spending";
  const [hasScrollRevealed, setHasScrollRevealed] = useState<boolean>(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const containerAspect =
    containerSize.height > 0 ? containerSize.width / containerSize.height : 0;
  const [expensesData, setExpensesData] = useState<SDGExpensesData | null>(
    null,
  );
  // "all", "group:<system grouping>" or one organization.
  const [organization, setOrganization] = useState("all");
  const [entityMetadata, setEntityMetadata] = useState<Entity[] | null>(null);
  const [loadError, setLoadError] = useState<Error | null>(null);
  if (loadError) throw loadError;
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const selectedYear = useGlobalYear();
  const hasYearData = SDG_YEARS.includes(selectedYear);

  // Derive the immediate phase; only the delayed transition needs state.
  const [settledSpending, setSettledSpending] = useState(treemapOnly);
  const showEntities = showSpending || settledSpending;
  useEffect(() => {
    const timer = setTimeout(
      () => setSettledSpending(showSpending),
      showSpending ? 800 : SDG_TRANSITION_MS,
    );
    return () => clearTimeout(timer);
  }, [showSpending]);

  // Scroll-triggered reveal: transition when grid top reaches 40% from viewport top
  useEffect(() => {
    // Phones keep the overview of the 17 goals: the treemap is too small.
    if (treemapOnly || hasScrollRevealed || isNarrowScreen()) return;
    let ticking = false;
    const handleScroll = () => {
      if (ticking || !gridRef.current) return;
      ticking = true;
      requestAnimationFrame(() => {
        if (
          gridRef.current &&
          gridRef.current.getBoundingClientRect().top < window.innerHeight * 0.4
        ) {
          setHasScrollRevealed(true);
          setView((current) => (current === "goals" ? "spending" : current));
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, [hasScrollRevealed, treemapOnly]);

  const parseSDGNumber = useCallback((link: string) => {
    if (!link.trim()) return null;
    const num = getSDGNumber(link);
    return Number.isInteger(num) && num >= -1 && num <= 17 ? num : null;
  }, []);

  // The link as written, to say when it names no goal.
  const [goalLink, setGoalLink] = useDeepLink({ hashPrefix: "sdg" });
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink<number | null>({
    hashPrefix: "sdg",
    transform: parseSDGNumber,
    onNavigateAway: () => setSelectedSDG(null),
  });

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (pendingDeepLink !== null && sdgs.length > 0) {
        const sdg = getSDGDetail(pendingDeepLink, sdgs);
        if (sdg) setSelectedSDG(sdg);
        setPendingDeepLink(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [pendingDeepLink, sdgs, setPendingDeepLink]);

  useEffect(() => {
    loadStaticData<SDG[]>("sdgs.json").then(setSdgs, (error: unknown) =>
      setLoadError(
        new Error("Goals data could not be loaded", { cause: error }),
      ),
    );
  }, []);

  useEffect(() => {
    if (!hasYearData) return;
    let cancelled = false;
    loadStaticData<SDGExpensesData>(`sdg-expenses-${selectedYear}.json`).then(
      (data) => {
        if (cancelled) return;
        setExpensesData(data);
        setLoadedYear(selectedYear);
      },
      (error: unknown) => {
        if (!cancelled)
          setLoadError(
            new Error(`Goals data for ${selectedYear} could not be loaded`, {
              cause: error,
            }),
          );
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hasYearData, selectedYear]);

  useEffect(() => {
    let active = true;
    loadStaticData<Entity[]>("entities.json").then(
      (entities) => {
        if (active) setEntityMetadata(entities);
      },
      (error: unknown) => {
        if (active)
          setLoadError(
            new Error("Organization data could not be loaded", {
              cause: error,
            }),
          );
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // The organizations of the year, grouped as on the other UN System pages.
  const organizationGroups =
    expensesData && entityMetadata
      ? organizationHierarchyGroups(
          Object.values(expensesData).flatMap((goal) =>
            Object.keys(goal?.entities ?? {}),
          ),
          entityMetadata,
        )
      : [];
  const filterGroup = organizationGroups.find(
    (group) => group.id === organization,
  );
  const filtering = organization !== "all";
  const inFilter = (entity: string) =>
    !filtering ||
    entity === organization ||
    Boolean(filterGroup?.children.includes(entity));

  const filterEntities = (entities: {
    [entity: string]: number;
  }): { [entity: string]: number } =>
    filtering
      ? Object.fromEntries(
          Object.entries(entities).filter(([entity]) => inFilter(entity)),
        )
      : entities;

  // Each goal; with an organization filter, only its expenditure.
  const filteredSDGData: {
    sdgNumber: number;
    total: number;
    entities: { [entity: string]: number };
  }[] = [];
  if (expensesData) {
    for (const i of [...Array.from({ length: 17 }, (_, n) => n + 1), 0, -1]) {
      const data = expensesData[getSDGKey(i)];
      // A group without source observations is unavailable, not 0.
      if (!data || sdgGroupTotal(data) === null) continue;
      if (!filtering) {
        filteredSDGData.push({
          sdgNumber: i,
          total: data.total,
          entities: data.entities,
        });
      } else {
        const filteredEntities = filterEntities(data.entities);
        const filteredTotal = Object.values(filteredEntities).reduce(
          (sum, val) => sum + val,
          0,
        );
        if (Object.keys(filteredEntities).length > 0) {
          filteredSDGData.push({
            sdgNumber: i,
            total: filteredTotal,
            entities: filteredEntities,
          });
        }
      }
    }
  }

  const sdgTotal = filteredSDGData.reduce((sum, item) => sum + item.total, 0);
  const sdgDataYear = loadedYear ?? selectedYear;
  const sdgTotalValue = (
    <SrcAggregate
      partsId={partsId("ceb-sdgs", "total", sdgDataYear, organization)}
      from={cebFrom("sdg-expenses", sdgDataYear, "[goal].total (sum)")}
      build={() =>
        cebAggregate(
          "sdg-expenses",
          sdgDataYear,
          `Expenditure ${sdgDataYear} by goal${filtering ? ` (organizations: ${organization})` : ""}`,
          sdgTotal,
          filteredSDGData.map((item) => [
            getSDGKey(item.sdgNumber),
            item.total,
            `[${JSON.stringify(getSDGKey(item.sdgNumber))}].${filtering ? `entities (filtered: ${organization}, sum)` : "total"}`,
          ]),
        )
      }
    >
      {formatBudget(sdgTotal)}
    </SrcAggregate>
  );

  // Both totals include Non-SDG and Not specified; only the money view draws them.
  const visibleSDGData = filteredSDGData.filter(
    (row) => showSpending || showList || row.sdgNumber > 0,
  );
  const items: TreemapItem[] = filteredSDGData
    .filter((d) => d.total > 0)
    .map((d) => ({
      name: d.sdgNumber.toString(),
      value: d.total,
    }));

  useLayoutEffect(() => {
    const element = gridRef.current;
    if (!element) return;
    const update = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 0 && height > 0)
        setContainerSize((current) =>
          current.width === width && current.height === height
            ? current
            : { width, height },
        );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [visibleSDGData.length, showList, hasYearData]);

  const allocatedItems = items.filter((item) => Number(item.name) > 0);
  const remainderItems = items.filter((item) => Number(item.name) <= 0);
  const gridRects = gridLayout(
    allocatedItems,
    containerAspect,
    containerSize.width < 592 ? 3 : ITEMS_PER_ROW,
    containerSize.width < 896,
  );
  const total = items.reduce((sum, item) => sum + item.value, 0);
  const gapCount =
    Math.max(0, remainderItems.length - 1) +
    (allocatedItems.length && remainderItems.length ? 1 : 0);
  const availableHeight = 100 - gapCount * SDG_GAP;
  const allocatedHeight = total
    ? (availableHeight *
        allocatedItems.reduce((sum, item) => sum + item.value, 0)) /
      total
    : 0;
  const treemapRects = treemapLayout(
    allocatedItems,
    containerAspect,
    allocatedHeight,
  );
  let nextY =
    allocatedHeight +
    (allocatedItems.length && remainderItems.length ? SDG_GAP : 0);
  for (const item of remainderItems) {
    const height = (availableHeight * item.value) / total;
    treemapRects.push({ x: 0, y: nextY, width: 100, height, data: item });
    nextY += height + SDG_GAP;
  }
  const rects = showSpending ? treemapRects : gridRects;

  // Create lookup by SDG number for positions
  const positionLookup: Record<string, Rect> = {};
  rects.forEach((r) => {
    positionLookup[r.data.name] = r;
  });
  // Keep both non-goal groups mounted for the full bidirectional transition.
  if (!showSpending) {
    for (const item of remainderItems) {
      positionLookup[item.name] = { x: 0, y: 100, width: 100, height: 0 };
    }
  }

  const viewControl = (
    <SegmentedControl
      label="Goals view"
      iconOnly
      options={[
        ...(!treemapOnly
          ? [
              {
                value: "goals",
                label: "SDG overview",
                icon: viewOptionIcons.overview,
              },
            ]
          : []),
        { value: "spending", label: "Chart", icon: viewOptionIcons.chart },
        { value: "list", label: "List", icon: viewOptionIcons.list },
      ]}
      value={view}
      onValueChange={(value) => {
        setHasScrollRevealed(true);
        setView(value);
      }}
    />
  );

  const organizationControl = (
    <OrganizationHierarchySelect
      groups={organizationGroups}
      selected={organization}
      onChange={setOrganization}
      allLabel="All organizations"
    />
  );

  const goalNotFound =
    !selectedSDG &&
    goalLink !== null &&
    sdgs.length > 0 &&
    (parseSDGNumber(goalLink) === null ||
      !getSDGDetail(parseSDGNumber(goalLink)!, sdgs));
  const modal = goalNotFound ? (
    <PanelNotFound
      value={goalLink!}
      what="goal"
      onClose={() => {
        setGoalLink(null);
        clearSidebarHash();
      }}
    />
  ) : (
    selectedSDG && (
      <SDGModal
        key={selectedSDG.number}
        sdg={selectedSDG}
        onClose={() => {
          setSelectedSDG(null);
          clearSidebarHash();
        }}
        color={getSDGColor(selectedSDG.number)}
        entityExpenses={
          loadedYear === selectedYear
            ? expensesData?.[getSDGKey(selectedSDG.number)]?.entities
            : undefined
        }
      />
    )
  );

  if (!hasYearData)
    return (
      <>
        <YearNotice
          year={selectedYear}
          years={SDG_YEARS}
          what="Goals expenditure data"
        />
        {modal}
      </>
    );

  if (visibleSDGData.length === 0) {
    return (
      <>
        <div className="mb-3">
          <ChartHeader
            controls={viewControl}
            search={organizationControl}
            summaries={[
              {
                key: "total",
                label: "Total",
                value: sdgTotalValue,
              },
            ]}
          />
        </div>
        <div
          ref={gridRef}
          className={`flex w-full items-center justify-center bg-gray-100 ${BIG_CHART_HEIGHT_CLASS}`}
        >
          <p className="text-lg text-gray-500">
            No goal expenditure for this selection
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <ChartFrame
        className="relative"
        header={
          <ChartHeader
            controls={viewControl}
            search={organizationControl}
            summaries={[
              {
                key: "total",
                label: "Total",
                value: sdgTotalValue,
              },
            ]}
          />
        }
      >
        <DelayedChartLoading
          pending={loadedYear !== selectedYear}
          requestKey={selectedYear}
        />
        {showList ? (
          <RankedDetailList
            {...listOptions}
            label="Expenditure by Sustainable Development Goal"
            items={filteredSDGData.flatMap((row) => {
              const sdg = getSDGDetail(row.sdgNumber, sdgs);
              return sdg
                ? [
                    {
                      id: String(sdg.number),
                      label: getSDGLabel(sdg.number),
                      amount: row.total,
                      value: formatBudget(row.total),
                      color: getSDGColor(sdg.number),
                      onOpen: () => {
                        setSelectedSDG(sdg);
                        replaceToSidebar("sdg", sdg.number);
                      },
                    },
                  ]
                : [];
            })}
          />
        ) : (
          <div
            ref={gridRef}
            className={`@container relative w-full ${BIG_CHART_HEIGHT_CLASS}`}
          >
            {filteredSDGData.map((sdgData) => {
              const sdgNumber = sdgData.sdgNumber;
              const sdg = getSDGDetail(sdgNumber, sdgs);
              const color = getSDGColor(sdgNumber);
              const shortTitle = getSDGLabel(sdgNumber);
              const pos = positionLookup[sdgNumber.toString()];
              if (!pos) return null;
              const activate = sdg
                ? () => {
                    setSelectedSDG(sdg);
                    replaceToSidebar("sdg", sdg.number);
                  }
                : undefined;

              // Entity sub-treemap (render while visible OR fading out)
              const entityRects =
                showSpending || showEntities
                  ? squarifyDense(
                      Object.entries(sdgData.entities)
                        .filter(([, value]) => value > 0)
                        .map(([name, value]) => ({ value, data: { name } }))
                        .sort((a, b) => b.value - a.value),
                      0,
                      0,
                      100,
                      100,
                    )
                  : [];

              return (
                <Tooltip key={sdgNumber} delayDuration={50}>
                  <TooltipTrigger asChild>
                    <div
                      className={`absolute overflow-hidden text-white ${treemapTileLayoutTransitionClassName} ${activate ? treemapTileInteractionClassName : "focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset"}`}
                      role={activate ? "button" : undefined}
                      tabIndex={sdgNumber <= 0 && !showSpending ? -1 : 0}
                      aria-hidden={
                        sdgNumber <= 0 && !showSpending ? true : undefined
                      }
                      aria-label={
                        sdgNumber > 0
                          ? `SDG ${sdgNumber}: ${shortTitle}`
                          : shortTitle
                      }
                      style={{
                        left: `${pos.x}%`,
                        top: `${pos.y}%`,
                        width: `${pos.width}%`,
                        height: `${pos.height}%`,
                        transitionDuration: `${SDG_TRANSITION_MS}ms`,
                        pointerEvents:
                          sdgNumber <= 0 && !showSpending ? "none" : undefined,
                      }}
                      onClick={activate}
                      onKeyDown={
                        activate
                          ? (event) =>
                              activateTreemapTileOnKeyDown(event, activate)
                          : undefined
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 ${activate ? treemapTileFillInteractionClassName : "motion-safe:transition-[background-color] motion-reduce:transition-none"}`}
                        style={{
                          backgroundColor: color,
                          transitionDuration: `${SDG_TRANSITION_MS}ms,150ms`,
                        }}
                      />
                      {/* Entity sub-treemap with fade */}
                      <div
                        className="absolute inset-0 transition-opacity"
                        style={{
                          opacity: showEntities ? 1 : 0,
                          transitionDuration: "1000ms",
                        }}
                      >
                        {entityRects.map((rect, i) => (
                          <div
                            key={`${sdgNumber}-entity-${i}`}
                            className={styles.entityTile}
                            style={
                              {
                                "--tile-left": `${rect.x}%`,
                                "--tile-top": `${rect.y}%`,
                                "--tile-right": `${rect.x + rect.width}%`,
                                "--tile-bottom": `${rect.y + rect.height}%`,
                              } as React.CSSProperties
                            }
                          >
                            <span
                              aria-hidden="true"
                              className={`pointer-events-none absolute inset-0 ${activate ? treemapTileFillInteractionClassName : ""}`}
                              style={{ backgroundColor: color }}
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 z-[1] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.8)]"
                            />
                            <TreemapLabel
                              data-entity-label
                              minWidth={Math.max(
                                40,
                                containerSize.width * 0.04,
                              )}
                              minHeight={Math.max(
                                28,
                                containerSize.height * 0.03,
                              )}
                              className="relative z-[2] flex h-full items-end overflow-hidden p-1.5"
                            >
                              <div className="text-xs leading-tight font-medium whitespace-nowrap">
                                {rect.data.name}
                              </div>
                            </TreemapLabel>
                          </div>
                        ))}
                      </div>

                      {/* SDG label - full cell in grid mode, corner overlay in spending mode */}
                      <TreemapLabel
                        data-sdg-heading
                        fit={false}
                        className="absolute z-10 overflow-hidden transition-all"
                        style={{
                          left: showSpending ? SDG_LABEL_INSET : 0,
                          top: showSpending ? SDG_LABEL_INSET : 0,
                          maxWidth: showSpending
                            ? `max(0px, calc(100% - ${2 * SDG_LABEL_INSET}px))`
                            : undefined,
                          maxHeight: showSpending
                            ? `max(0px, calc(100% - ${2 * SDG_LABEL_INSET}px))`
                            : undefined,
                          transitionDuration: `${SDG_TRANSITION_MS}ms`,
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-0 -z-10 ${activate ? treemapTileFillInteractionClassName : ""}`}
                          style={{
                            backgroundColor: showSpending
                              ? color
                              : "transparent",
                          }}
                        />
                        <div
                          className={
                            showSpending
                              ? "flex p-2"
                              : "flex flex-col gap-0.5 p-1.5 @4xl:flex-row @4xl:gap-0 @4xl:p-4"
                          }
                        >
                          <span className="mr-2 shrink-0 text-xl leading-none font-bold @4xl:text-3xl">
                            {sdgNumber > 0 ? sdgNumber : ""}
                          </span>
                          <div className="flex flex-col pt-0.5">
                            <span className="text-left text-xs leading-tight font-semibold break-words @4xl:text-sm">
                              {shortTitle}
                            </span>
                            <span
                              className="mt-0.5 text-xs opacity-90 transition-opacity sm:text-sm"
                              style={{
                                opacity: showSpending ? 1 : 0,
                                transitionDuration: "600ms",
                              }}
                            >
                              {formatBudget(sdgData.total)}
                            </span>
                          </div>
                        </div>
                      </TreemapLabel>
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute inset-0 z-[1] shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.8)] ${activate ? treemapTileBaseBorderClassName : ""}`}
                      />
                      {activate && <TreemapTileInteractionCue />}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    sideOffset={8}
                    className="max-w-xs border border-slate-200 bg-white text-slate-800 shadow-lg sm:max-w-sm"
                  >
                    <FinancialTooltip
                      title={
                        sdgNumber <= 0
                          ? getSDGLabel(sdgNumber)
                          : `SDG ${sdgNumber}: ${shortTitle}`
                      }
                      context={
                        sdgNumber <= 0
                          ? SDG_EXTRA_GROUPS[sdgNumber].description
                          : sdg?.title
                      }
                      total={{
                        label: "Expenditure",
                        value: formatBudget(sdgData.total),
                      }}
                      actionHint="Select to explore details"
                    />
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </div>
        )}
      </ChartFrame>

      {modal}
    </>
  );
}
