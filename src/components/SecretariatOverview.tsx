"use client";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { secretariatAggregate } from "@/lib/sources/secretariatSrc";
import { orderFundingTooltipRows } from "@/lib/financingInstruments";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";

import {
  GroupedTreemap,
  type GroupedTreemapLeaf,
  type GroupedTreemapRow,
} from "@un-eosg/ui/components/grouped-treemap";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FundingSourcePills,
  toggleFundingSource,
} from "@/components/FundingSourcePills";
import { SecretariatEntitySidebar } from "@/components/SecretariatEntitySidebar";
import { ChartAbout } from "@/components/notes/ChartAbout";
import { YearSlider } from "@/components/YearSlider";
import {
  clearSidebarHash,
  replaceToSidebar,
  useDeepLink,
} from "@/hooks/useDeepLink";
import { formatBudget } from "@/lib/entities";
import {
  BUDGET_FUNDING_SOURCES,
  type BudgetFundingSource,
} from "@/lib/budgetGroupings";
import { priorityAreaColor } from "@/lib/secretariatGroupings";
import { convertedAmount, cebPerimeterLine } from "@/lib/secretariatPerimeter";
import { fiscalYearFromEnd } from "@/lib/fiscalYears";
import { useYearRanges } from "@/lib/useYearRanges";
import { yearFromSearch } from "@/lib/yearParam";
import { useTreemapZoomParam } from "@/hooks/useTreemapZoomParam";
import { TREEMAP_ROW_BAND_HEIGHT } from "@/components/charts/treemapSizing";
import type {
  Entity,
  SecretariatGroup,
  SecretariatOverviewCell,
  SecretariatOverviewData,
  SecretariatOverviewEntity,
} from "@/types";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

function sumCells(cells: SecretariatOverviewCell[]) {
  return cells.reduce((sum, cell) => sum + cell.amount, 0);
}

const OVERVIEW_LAYOUT = {
  rowOrder: "input",
  orderedBands: true,
  minBandHeight: 28,
  rowGap: 3,
} as const;

/** Sum of the positive tiles of a row: its drawn area. */
function drawnValue(
  row: GroupedTreemapRow<string, SecretariatGroup, OverviewTile, never>,
) {
  return (row.subgroups ?? []).reduce(
    (sum, subgroup) =>
      sum +
      subgroup.leaves.reduce(
        (leafSum, leaf) => leafSum + (leaf.value > 0 ? leaf.value : 0),
        0,
      ),
    0,
  );
}

interface OverviewTile {
  id: string;
  entity: SecretariatOverviewEntity;
  placement: string;
  value: number;
}

export function SecretariatOverview() {
  const [entityNames, setEntityNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let active = true;
    fetch(`${basePath}/data/entities.json`)
      .then((response) => {
        if (!response.ok) throw new Error("Entity names unavailable");
        return response.json() as Promise<Entity[]>;
      })
      .then((entities) => {
        if (active)
          setEntityNames(
            Object.fromEntries(
              entities
                .filter((entity) => entity.entity_long)
                .map((entity) => [entity.entity, entity.entity_long]),
            ),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const years = useYearRanges().secretariatOverview;
  // ?year= (home figures link with ?year=2024). The static HTML of this chart
  // is the loading box, which does not depend on the year, so the first
  // client render can read the URL: no flash of the default year.
  const [year, setYear] = useState(() =>
    typeof window === "undefined"
      ? years.default
      : (yearFromSearch(window.location.search, years.years) ?? years.default),
  );
  // ?group= zooms the chart into one priority area.
  const { zoomPath, onZoomPathChange } = useTreemapZoomParam();
  const [data, setData] = useState<SecretariatOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [activeFunding, setActiveFunding] = useState<BudgetFundingSource[]>([
    ...BUDGET_FUNDING_SOURCES,
  ]);
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  // An entity split across priority areas has one tile per area: outline
  // the tile that was used.
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null);
  const [pending, setPending] = useDeepLink({
    hashPrefix: "secretariat-entity",
    onNavigateAway: () => setSelectedCode(null),
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${basePath}/data/secretariat-overview-${year}.json`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(`Failed to load ${year} data`);
        return response.json() as Promise<SecretariatOverviewData>;
      })
      .then((overview) => {
        setError(null);
        setData(overview);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setError(
          reason instanceof Error ? reason.message : "Failed to load data",
        );
      });
    return () => controller.abort();
  }, [year]);

  const current = data?.meta.year === year ? data : null;
  const selectedEntity = current?.entities.find(
    (entity) => entity.code === selectedCode,
  );

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!pending || !current) return;
      const match = current.entities.find((entity) => entity.code === pending);
      if (match) setSelectedCode(match.code);
      setPending(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [current, pending, setPending]);

  const fundingSet = useMemo(() => new Set(activeFunding), [activeFunding]);
  const estimates = useMemo(() => {
    const byCode = new Map<string, { amount: number; reference: string }>();
    for (const entity of current?.entities ?? []) {
      const estimate = convertedAmount(current?.records ?? [], entity.code);
      if (estimate) byCode.set(entity.code, estimate);
    }
    return byCode;
  }, [current]);
  const openEntity = useCallback((entity: SecretariatOverviewEntity) => {
    setSelectedCode(entity.code);
    replaceToSidebar("secretariat-entity", entity.code);
  }, []);

  const signedAmounts = (current?.entities ?? [])
    .filter((entity) =>
      (entity.code + " " + entity.name)
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
    )
    .flatMap((entity) => {
      const cells = entity.cells.filter((cell) =>
        fundingSet.has(cell.funding_source),
      );
      return entity.split_across_priorities
        ? (current?.meta.priorities ?? []).map((priority) => ({
            group: priority,
            label: entity.code,
            amount: sumCells(
              cells.filter((cell) => cell.priority_area === priority),
            ),
          }))
        : [
            {
              group: entity.primary_priority,
              label: entity.code,
              amount: sumCells(cells),
            },
          ];
    });
  const tiles = useMemo<OverviewTile[]>(() => {
    if (!current) return [];
    const built: OverviewTile[] = [];
    for (const entity of current.entities) {
      const baseCells = entity.cells.filter((cell) =>
        fundingSet.has(cell.funding_source),
      );
      const total = sumCells(baseCells);
      if (!baseCells.length) continue;

      if (entity.split_across_priorities) {
        for (const placement of current.meta.priorities) {
          const value = sumCells(
            baseCells.filter((cell) => cell.priority_area === placement),
          );
          if (value > 0) {
            built.push({
              id: `${entity.code}-${placement}`,
              entity,
              placement,
              value,
            });
          }
        }
      } else {
        built.push({
          id: entity.code,
          entity,
          placement: entity.primary_priority,
          value: total,
        });
      }
    }
    return built;
  }, [current, fundingSet]);

  const rows = useMemo(() => {
    if (!current) return [];
    const builtRows: GroupedTreemapRow<
      string,
      SecretariatGroup,
      OverviewTile,
      never
    >[] = [];
    const grouped = new Map<string, OverviewTile[]>();
    for (const tile of tiles) {
      const list = grouped.get(tile.placement) ?? [];
      list.push(tile);
      grouped.set(tile.placement, list);
    }
    for (const name of current.meta.priorities) {
      const groupTiles = grouped.get(name) ?? [];
      if (groupTiles.length === 0) continue;
      const sortedTiles = [...groupTiles].sort(
        (a, b) => b.value - a.value || a.id.localeCompare(b.id),
      );
      const toLeaf = (
        tile: OverviewTile,
      ): GroupedTreemapLeaf<OverviewTile, never> => ({
        key: tile.id,
        label:
          tile.entity.code === "STA" ? "Staff Assessment" : tile.entity.code,
        listLabel:
          tile.entity.name && tile.entity.name !== tile.entity.code
            ? `${tile.entity.name} (${tile.entity.code})`
            : undefined,
        value: tile.value,
        data: tile,
        onActivate: () => {
          setSelectedTileId(tile.id);
          openEntity(tile.entity);
        },
      });
      const base = {
        key: name,
        label: name,
        color: priorityAreaColor(name),
        data: name,
      };

      const subgroupOrder = (
        Object.keys(current.meta.groups) as SecretariatGroup[]
      ).sort(
        (a, b) => current.meta.groups[a].order - current.meta.groups[b].order,
      );
      builtRows.push({
        ...base,
        subgroups: subgroupOrder.flatMap((key) => {
          const subgroupTiles = sortedTiles.filter(
            (tile) => tile.entity.group === key,
          );
          return subgroupTiles.length > 0
            ? [
                {
                  key,
                  label: current.meta.groups[key].label,
                  data: key,
                  labelVisibility: "tooltip-only" as const,
                  leaves: subgroupTiles.map(toLeaf),
                },
              ]
            : [];
        }),
      });
    }
    return builtRows;
  }, [current, openEntity, tiles]);
  const selectedTileKey =
    tiles.find(
      (tile) => tile.id === selectedTileId && tile.entity.code === selectedCode,
    )?.id ?? tiles.find((tile) => tile.entity.code === selectedCode)?.id;
  const entityCodeByLabel = useMemo(
    () =>
      new Map(
        tiles.map((tile) => [
          tile.entity.code === "STA" ? "Staff Assessment" : tile.entity.code,
          tile.entity.code,
        ]),
      ),
    [tiles],
  );

  if (!current && !error) {
    return (
      <div className="flex h-[720px] items-center justify-center bg-gray-50 text-gray-500">
        Loading Secretariat expenditure…
      </div>
    );
  }
  if (!current) {
    return (
      <div className="flex h-80 items-center justify-center bg-red-50 text-red-700">
        {error}
      </div>
    );
  }

  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={data?.meta.year !== year}
        requestKey={year}
      />
      <GroupedTreemap<string, SecretariatGroup, OverviewTile, never>
        yearControl={
          <YearSlider
            years={years.years}
            selectedYear={year}
            onChange={setYear}
          />
        }
        filterControls={
          <>
            <FundingSourcePills
              neutral
              selected={activeFunding}
              onToggle={(source) =>
                setActiveFunding((currentSources) =>
                  toggleFundingSource(currentSources, source),
                )
              }
            />
            <ChartAbout chart="secretariat-overview" year={year} />
          </>
        }
        rows={rows
          .map((row) => ({
            ...row,
            value: signedAmounts
              .filter((item) => item.group === row.key)
              .reduce((sum, item) => sum + item.amount, 0),
          }))
          // Largest area first; the small areas share the last strip.
          .sort(
            (a, b) =>
              drawnValue(b) - drawnValue(a) || a.key.localeCompare(b.key),
          )}
        // Group labels sit above the tiles, as on the other treemaps. The
        // small priority areas keep their own labels side by side.
        rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
        layout={OVERVIEW_LAYOUT}
        zoomPath={zoomPath}
        onZoomPathChange={onZoomPathChange}
        selectedId={selectedEntity ? selectedTileKey : null}
        search={{
          value: query,
          onChange: setQuery,
          label: "Search entities",
          placeholder: "Search entities...",
          predicate: (leafLabel, _subgroupLabel, _rowLabel, needle) =>
            (
              (entityCodeByLabel.get(leafLabel) ?? leafLabel) +
              " " +
              (current.entities.find(
                (e) => e.code === entityCodeByLabel.get(leafLabel),
              )?.name ?? "")
            )
              .toLocaleLowerCase()
              .includes(needle.trim().toLocaleLowerCase()),
        }}
        summaries={[
          {
            key: "net",
            label: query ? "Matching total" : "Total",
            value: (
              <SrcAggregate
                partsId={partsId(
                  "secretariat-records",
                  "overview",
                  current?.meta.year,
                  query,
                  activeFunding.join("+"),
                )}
                from={`secretariat-overview-${current?.meta.year}.json · records[].amount (sum, filters applied)`}
                build={() => {
                  const codes = new Set(
                    signedAmounts.map((item) => item.label),
                  );
                  return secretariatAggregate(
                    `Secretariat expenditure ${current?.meta.year}, as shown`,
                    (current?.records ?? []).filter(
                      (record) =>
                        codes.has(record.code) &&
                        fundingSet.has(record.funding_source),
                    ),
                    signedAmounts.reduce((sum, item) => sum + item.amount, 0),
                    current &&
                      !query.trim() &&
                      activeFunding.length === BUDGET_FUNDING_SOURCES.length
                      ? {
                          value: current.meta.total,
                          from: `secretariat-overview-${current.meta.year}.json · meta.total`,
                        }
                      : undefined,
                  );
                }}
              >
                {formatBudget(
                  signedAmounts.reduce((sum, item) => sum + item.amount, 0),
                )}
              </SrcAggregate>
            ),
          },
        ]}
        totalLabel="Total"
        height={720}
        formatValue={formatBudget}
        formatAccessibleValue={formatBudget}
        renderTooltip={({ row, leaf }) => (
          <FinancialTooltip
            title={
              leaf.data?.entity.name ??
              entityNames[leaf.data?.entity.code ?? ""] ??
              leaf.label
            }
            parents={[{ label: row.label, color: row.color }]}
            total={{ label: "Expenditure", value: formatBudget(leaf.value) }}
            rows={orderFundingTooltipRows(leaf.segments).map((segment) => ({
              label: segment.label,
              value: formatBudget(segment.value),
              color: segment.color,
              share:
                leaf.value > 0 && segment.value >= 0
                  ? segment.value / leaf.value
                  : undefined,
            }))}
            notes={(() => {
              const code = leaf.data?.entity.code ?? "";
              const perimeter =
                cebPerimeterLine(code) ??
                (leaf.data?.entity.group === "pko"
                  ? `Peacekeeping fiscal year ${fiscalYearFromEnd(year).label}.`
                  : undefined);
              const estimate =
                fundingSet.has("extrabudgetary") && estimates.get(code);
              return perimeter || estimate ? (
                <>
                  {perimeter && <p>{perimeter}</p>}
                  {estimate && (
                    <p>
                      Extrabudgetary: expenditure reported in Swiss francs in
                      the budget document, converted at the budget exchange
                      rate.
                    </p>
                  )}
                </>
              ) : undefined;
            })()}
            actionHint="Click to explore details"
          />
        )}
        emptyContent={
          <div className="flex h-full items-center justify-center text-sm text-gray-500">
            No entities match the active filters.
          </div>
        }
      />

      {selectedEntity && (
        <SecretariatEntitySidebar
          key={`${selectedEntity.code}-${year}`}
          entity={{
            ...selectedEntity,
            cells: selectedEntity.cells.filter((cell) =>
              fundingSet.has(cell.funding_source),
            ),
            total: sumCells(
              selectedEntity.cells.filter((cell) =>
                fundingSet.has(cell.funding_source),
              ),
            ),
          }}
          selectionScope={
            activeFunding.length < BUDGET_FUNDING_SOURCES.length
              ? "Treemap expenditure selection · " + year
              : undefined
          }
          year={year}
          activeFundingSources={activeFunding}
          records={current.records.filter(
            (record) => record.code === selectedEntity.code,
          )}
          source={current.meta.source}
          selectedPriority={null}
          onClose={() => {
            setSelectedCode(null);
            clearSidebarHash();
          }}
        />
      )}
    </div>
  );
}
