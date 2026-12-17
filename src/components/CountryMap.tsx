"use client";
import { LegendLabel } from "@un-eosg/ui/components/legend-label";
import { DelayedChartLoading } from "@/components/DelayedChartLoading";
import { ChartFrame } from "@un-eosg/ui/components/chart-frame";
import { SrcAggregate } from "@/components/sources/Sourced";
import { partsId } from "@/lib/sources/parts";
import { cebAggregate, cebFrom } from "@/lib/sources/cebSrc";
import { ChartHeader } from "@un-eosg/ui/components/chart-header";
import type { LocationView } from "@/components/LocationViewControl";
import { BIG_CHART_HEIGHT_CLASS } from "@/components/charts/treemapSizing";

import { GeographicSidebar } from "./GeographicSidebar";
import {
  OrganizationHierarchySelect,
  organizationHierarchyGroups,
} from "./OrganizationHierarchySelect";
import {
  GEOGRAPHIC_LEVELS,
  geographicSubregion,
  type GeographicExpense,
  type GeographicLevel,
} from "@/lib/geographicExpenses";
import type { Entity } from "@/types";
import { useEffect, useState, useMemo, type ReactNode } from "react";
import { FinancialBubbleMap } from "@/components/FinancialBubbleMap";
import { bubbleRadiusInput } from "@/lib/map-bubbles";
import { CountrySidebar } from "@/components/CountrySidebar";
import {
  CountryTreemap,
  CountryFinancialTooltip,
} from "@/components/CountryTreemap";
import { YearNotice } from "@/components/YearNotice";
import { UnknownValueNotice } from "@/components/UnknownValueNotice";
import {
  useDeepLink,
  replaceToSidebar,
  clearSidebarHash,
} from "@/hooks/useDeepLink";
import { RegionFilter } from "@/components/RegionFilter";
import { useMapSearch } from "@/components/MapSearch";
import { inRegions, regionOptions } from "@/lib/regions";
import { getRegionStyle } from "@/lib/regionGroupings";
import { RankedDetailList } from "@/components/RankedDetailList";
import { formatBudget } from "@/lib/entities";
import { useYearRanges } from "@/lib/useYearRanges";
import { useGlobalYear } from "@/lib/globalYear";
import { loadYearData } from "@/lib/data";
import { useViewportMapHeight } from "@/hooks/useViewportMapHeight";
import { useListOptions } from "@/hooks/useListOptions";
import { withListedTotals } from "@/lib/listGroupTotals";

type CountryExpense = GeographicExpense;
interface GeographicMapPoint {
  color: GeographicLevel;
  id: string;
  lat: number;
  long: number;
  radius: number;
  label: string;
  data: GeographicExpense;
}

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const BUBBLE_REFERENCE_AMOUNT = 1_000_000_000;
const BUBBLE_REFERENCE_RADIUS = 12;

export function CountryMap({
  active,
  controls,
  view,
  regions,
  setRegions,
  entityMetadata,
  entityFilter,
  setEntityFilter,
}: {
  active: boolean;
  controls: ReactNode;
  view: LocationView;
  /** CEB regions of the rows; empty: all. */
  regions: string[];
  setRegions: (value: string[]) => void;
  entityMetadata: Entity[];
  entityFilter: string;
  setEntityFilter: (selection: string) => void;
}) {
  const listOptions = useListOptions();
  const selectedYear = useGlobalYear();
  const [levels, setLevels] = useState<GeographicLevel[]>(
    GEOGRAPHIC_LEVELS.map((item) => item.key),
  );
  const [selectedGeography, setSelectedGeography] = useState<Pick<
    GeographicExpense,
    "iso3" | "name" | "level"
  > | null>(null);
  const yearRanges = useYearRanges();
  const COUNTRY_YEARS = yearRanges.geographicExpenses.years;
  const hasYearData = COUNTRY_YEARS.includes(selectedYear);

  const [loadedCountryData, setCountryData] = useState<CountryExpense[]>([]);
  const [selectedCountry, setSelectedCountry] = useState<{
    iso3: string;
    name: string;
    total: number;
    entities: Record<string, number>;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedYear, setLoadedYear] = useState<number | null>(null);
  const [errorYear, setErrorYear] = useState<number | null>(null);
  const showMap = view === "map";
  const mapHeight = useViewportMapHeight(650);
  const emptyHeight = view === "chart" ? BIG_CHART_HEIGHT_CLASS : "h-80";
  const emptyStyle = showMap ? { height: mapHeight } : undefined;
  const loadError = errorYear === selectedYear;
  const countryData = useMemo(
    () => (loadedYear === selectedYear ? loadedCountryData : []),
    [loadedYear, selectedYear, loadedCountryData],
  );
  /** A #country= link with no location in the data. */
  const [unknownCountry, setUnknownCountry] = useState<string | null>(null);
  const [pendingDeepLink, setPendingDeepLink] = useDeepLink({
    hashPrefix: "country",
    onNavigateAway: () => {
      setSelectedCountry(null);
      setSelectedGeography(null);
    },
  });

  // Without page data for the year, the panel still opens (it shows a year
  // notice); the country name comes from the latest country data.
  useEffect(() => {
    if (!active || hasYearData || !pendingDeepLink) return;
    let current = true;
    const latest = Math.max(...yearRanges.countryExpenses.years);
    loadYearData<CountryExpense[]>("country-expenses", latest).then((rows) => {
      if (!current) return;
      const country = rows.find((row) => row.iso3 === pendingDeepLink);
      if (country)
        setSelectedCountry({
          iso3: country.iso3,
          name: country.name,
          total: country.total,
          entities: country.entities,
        });
      else {
        setUnknownCountry(
          `No location with the code “${pendingDeepLink}” is in the data. Select a location on the map, or search for one.`,
        );
        clearSidebarHash();
      }
      setPendingDeepLink(null);
    });
    return () => {
      current = false;
    };
  }, [
    active,
    hasYearData,
    pendingDeepLink,
    setPendingDeepLink,
    yearRanges.countryExpenses.years,
  ]);

  // Open sidebar when data is loaded and there's a pending deep link
  useEffect(() => {
    if (!active || !hasYearData) return;
    const frame = requestAnimationFrame(() => {
      if (pendingDeepLink) {
        if (loading || loadedYear !== selectedYear || countryData.length === 0)
          return;
        const country = countryData.find((c) => c.iso3 === pendingDeepLink);
        if (country) {
          setUnknownCountry(null);
          setSelectedCountry({
            iso3: country.iso3,
            name: country.name,
            total: country.total,
            entities: country.entities,
          });
        } else {
          setUnknownCountry(
            `No location with the code “${pendingDeepLink}” is in the data for ${selectedYear}. Select a location on the map, or search for one.`,
          );
          clearSidebarHash();
        }
        setPendingDeepLink(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    active,
    hasYearData,
    loading,
    pendingDeepLink,
    countryData,
    setPendingDeepLink,
    selectedYear,
    loadedYear,
  ]);

  useEffect(() => {
    if (!hasYearData) return;
    let cancelled = false;
    fetch(`${basePath}/data/geographic-expenses-${selectedYear}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data: CountryExpense[]) => {
        if (cancelled) return;
        setErrorYear(null);
        setCountryData(data);
        setLoadedYear(selectedYear);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load country data:", err);
        setErrorYear(selectedYear);
        setCountryData([]);
        setSelectedCountry(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hasYearData, selectedYear]);

  const entityGroups = useMemo(
    () =>
      organizationHierarchyGroups(
        countryData.flatMap((row) => Object.keys(row.entities)),
        entityMetadata,
      ),
    [countryData, entityMetadata],
  );
  const filterGroup = entityGroups.find((group) => group.id === entityFilter);
  const filterUnavailable =
    entityFilter !== "all" &&
    !filterGroup &&
    !entityGroups.some((group) => group.children.includes(entityFilter));
  const entityScopedData = countryData.map((row) => {
    const entities = Object.fromEntries(
      Object.entries(row.entities).filter(
        ([entity]) =>
          entityFilter === "all" ||
          entity === entityFilter ||
          filterGroup?.children.includes(entity),
      ),
    );
    return {
      ...row,
      entities,
      total: Object.values(entities).reduce((sum, amount) => sum + amount, 0),
    };
  });
  const scopedData = entityScopedData.filter((row) =>
    levels.includes(row.level),
  );
  const filteredData = scopedData.filter((country) =>
    inRegions(regions, country.region),
  );

  // Scale up a selected entity's geographic distribution using its share of
  // all positive expenditure. Region and level filters never change this base.
  // Signed amounts remain unchanged in the data and financial summaries.
  const allPositiveTotal = countryData.reduce(
    (sum, row) => sum + Math.max(0, row.total),
    0,
  );
  const entityPositiveTotal = entityScopedData.reduce(
    (sum, row) => sum + Math.max(0, row.total),
    0,
  );
  const bubbleReferenceAmount =
    entityFilter === "all" || allPositiveTotal <= 0 || entityPositiveTotal <= 0
      ? BUBBLE_REFERENCE_AMOUNT
      : BUBBLE_REFERENCE_AMOUNT *
        Math.min(1, entityPositiveTotal / allPositiveTotal);

  // Keep marker keys unique even when source classifications repeat a name.
  const mapData: GeographicMapPoint[] = filteredData
    .filter((country) => country.total > 0)
    .map((country) => ({
      id: country.iso3,
      color: country.level,
      lat: country.lat,
      long: country.long,
      radius: bubbleRadiusInput(
        country.total,
        bubbleReferenceAmount,
        BUBBLE_REFERENCE_RADIUS,
      ),
      label: country.iso3,
      data: country,
    }));

  const mapSearch = useMapSearch(
    mapData,
    (point) => [point.data.name, point.data.iso3],
    "countries and areas",
  );

  const handleClick = (d: GeographicMapPoint | undefined) => {
    if (d && d.data) {
      setUnknownCountry(null);
      if (d.data.level !== "country" || !/^[A-Z]{3}$/.test(d.data.iso3)) {
        setSelectedGeography({
          iso3: d.data.iso3,
          name: d.data.name,
          level: d.data.level,
        });
        return;
      }
      setSelectedCountry({
        iso3: d.data.iso3,
        name: d.data.name,
        total: d.data.total,
        entities: d.data.entities,
      });
      replaceToSidebar("country", d.data.iso3);
    }
  };

  const handleTreemapClick = (country: CountryExpense) => {
    setUnknownCountry(null);
    if (country.level !== "country" || !/^[A-Z]{3}$/.test(country.iso3)) {
      setSelectedGeography({
        iso3: country.iso3,
        name: country.name,
        level: country.level,
      });
      return;
    }
    setSelectedCountry({
      iso3: country.iso3,
      name: country.name,
      total: country.total,
      entities: country.entities,
    });
    replaceToSidebar("country", country.iso3);
  };

  const handleClose = () => {
    setSelectedCountry(null);
    clearSidebarHash();
  };

  const reportingLevels = (
    <div
      role="group"
      aria-label="Reporting level"
      className={
        showMap
          ? // Filter and colour key: the control directly above the map.
            "mb-3 flex min-w-0 flex-wrap items-center gap-2"
          : "flex min-w-0 flex-wrap items-center gap-2 border-l border-gray-200 pl-3"
      }
    >
      {!showMap && (
        <span className="text-xs whitespace-nowrap text-gray-600">
          Reporting level
        </span>
      )}
      {GEOGRAPHIC_LEVELS.map((level) => (
        <LegendLabel
          key={level.key}
          label={level.label}
          color={level.color}
          selected={levels.includes(level.key)}
          onToggle={() =>
            setLevels((current) =>
              current.includes(level.key)
                ? current.filter((key) => key !== level.key)
                : [...current, level.key],
            )
          }
        />
      ))}
    </div>
  );

  return (
    <div className="relative w-full">
      <DelayedChartLoading
        pending={hasYearData && loadedYear !== selectedYear}
        requestKey={selectedYear}
      />
      {unknownCountry && (
        <UnknownValueNotice
          message={unknownCountry}
          onDismiss={() => setUnknownCountry(null)}
        />
      )}
      <ChartFrame
        header={
          <ChartHeader
            controls={controls}
            summaries={[
              {
                key: "total",
                label: regions.length ? "Total in selected regions" : "Total",
                value: filteredData.some(
                  (row) => Object.keys(row.entities).length > 0,
                )
                  ? (() => {
                      const total = filteredData.reduce(
                        (sum, country) => sum + country.total,
                        0,
                      );
                      return (
                        <SrcAggregate
                          partsId={partsId(
                            "ceb-countries",
                            "map",
                            selectedYear,
                            entityFilter,
                            levels.join("+"),
                            regions.join("+"),
                          )}
                          from={cebFrom(
                            "geographic-expenses",
                            selectedYear,
                            "[*].entities (sum)",
                          )}
                          build={() =>
                            cebAggregate(
                              "geographic-expenses",
                              selectedYear,
                              `Expenditure ${selectedYear} by location (organizations: ${entityFilter}; levels: ${levels.join(", ")})`,
                              total,
                              filteredData.map((country) => [
                                country.name,
                                country.total,
                                `[iso3=${country.iso3}].entities (${entityFilter === "all" ? "sum" : `filtered: ${entityFilter}`})`,
                              ]),
                            )
                          }
                        >
                          {formatBudget(total)}
                        </SrcAggregate>
                      );
                    })()
                  : "Unavailable",
              },
            ]}
          />
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <OrganizationHierarchySelect
            groups={entityGroups}
            selected={entityFilter}
            onChange={setEntityFilter}
            allLabel="All organizations"
          />
          <RegionFilter
            options={regionOptions(scopedData.map((row) => row.region))}
            selected={regions}
            onChange={setRegions}
          />
          {!showMap && reportingLevels}
          {showMap && mapSearch.field}
        </div>
        {/* Map or Treemap View */}
        {!hasYearData ? (
          <YearNotice
            year={selectedYear}
            years={COUNTRY_YEARS}
            what="Geographic expenditure data"
          />
        ) : !countryData.length ? (
          <p
            className={`flex ${emptyHeight} items-center justify-center text-lg text-gray-500`}
            style={emptyStyle}
          >
            {loadError
              ? `Geographic data could not be loaded for ${selectedYear}.`
              : `Loading geographic data for ${selectedYear}…`}
          </p>
        ) : filterUnavailable ? (
          <p
            className={`flex ${emptyHeight} items-center justify-center text-sm text-gray-600`}
            style={emptyStyle}
          >
            No geographic expenditure is available for this selection in{" "}
            {selectedYear}.
          </p>
        ) : view === "list" ? (
          <RankedDetailList
            {...listOptions}
            label="Expenditure by location"
            items={withListedTotals(
              filteredData
                .filter((row) => Object.keys(row.entities).length > 0)
                .map((row) => {
                  const region = row.region || "Unknown";
                  const style = getRegionStyle(region);
                  const subregion = geographicSubregion(row);
                  // A regional or subregional row is the amount reported at
                  // that level, not the total of its countries.
                  const levelLabel = (
                    {
                      region:
                        "regional, not assigned to a subregion or country",
                      subregion: "subregional, not assigned to a country",
                    } as Partial<Record<GeographicLevel, string>>
                  )[row.level];
                  return {
                    id: row.iso3,
                    label: levelLabel
                      ? `${row.name} (${levelLabel})`
                      : row.name,
                    description: levelLabel
                      ? undefined
                      : GEOGRAPHIC_LEVELS.find(
                          (level) => level.key === row.level,
                        )?.label,
                    amount: row.total,
                    value: formatBudget(row.total),
                    group: {
                      key: region,
                      label: style.label,
                      color: style.color,
                    },
                    subgroup: subregion
                      ? { key: subregion, label: subregion }
                      : undefined,
                    color: style.color,
                    onOpen: () => handleTreemapClick(row),
                  };
                }),
              listOptions.filter,
              formatBudget,
            )}
          />
        ) : showMap ? (
          <div className="relative">
            {reportingLevels}
            {mapData.length === 0 ? (
              <div
                className="flex w-full items-center justify-center bg-gray-100 px-4 text-center"
                style={emptyStyle}
              >
                <p className="text-lg text-gray-500">
                  No positive expenditure matches the selected filters
                </p>
              </div>
            ) : (
              <FinancialBubbleMap
                testId="locations-map"
                subject="location"
                ariaLabel={`Map of UN System geographic expenditure in ${selectedYear}`}
                data={mapData}
                highlightedDataPoints={mapSearch.highlighted}
                dimmedOpacity={mapSearch.dimmedOpacity}
                colors={GEOGRAPHIC_LEVELS.map((item) => item.color)}
                colorDomain={GEOGRAPHIC_LEVELS.map((item) => item.key)}
                radius={BUBBLE_REFERENCE_RADIUS}
                tooltip={(d: GeographicMapPoint) => (
                  <CountryFinancialTooltip country={d.data} />
                )}
                onSeriesMouseClick={handleClick}
              />
            )}
          </div>
        ) : (
          <>
            <CountryTreemap
              hideHeader
              data={filteredData}
              onCountryClick={(country) =>
                handleTreemapClick(country as GeographicExpense)
              }
            />
          </>
        )}
      </ChartFrame>

      {active && selectedGeography && (
        <GeographicSidebar
          location={selectedGeography}
          row={scopedData.find((row) => row.iso3 === selectedGeography.iso3)}
          years={COUNTRY_YEARS}
          onClose={() => setSelectedGeography(null)}
        />
      )}
      {active && selectedCountry && (
        <CountrySidebar country={selectedCountry} onClose={handleClose} />
      )}
    </div>
  );
}
