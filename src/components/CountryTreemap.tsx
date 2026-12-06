"use client";
import {
  SYSTEM_TREEMAP_HEIGHT_CLASS,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { FinancialTooltip } from "@un-eosg/ui/components/financial-tooltip";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";

import {
  GroupedTreemap,
  type GroupedTreemapRow,
  type GroupedTreemapTooltipContext,
} from "@un-eosg/ui/components/grouped-treemap";
import { formatBudget } from "@/lib/entities";
import { usePanelHashValue } from "@/hooks/useDeepLink";
import { geographicStyle, geographicSubregion } from "@/lib/geographicExpenses";
import { getRegionStyle } from "@/lib/regionGroupings";

interface CountryExpense {
  level?: import("@/lib/geographicExpenses").GeographicLevel;
  notes?: string[];
  iso3: string;
  name: string;
  region: string;
  lat: number;
  long: number;
  total: number;
  entities: Record<string, number>;
}

interface CountryTreemapProps {
  data: CountryExpense[];
  hideHeader?: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onCountryClick: (country: CountryExpense) => void;
}

function matchesCountry(country: CountryExpense, query: string): boolean {
  const term = query.trim().toLocaleLowerCase();
  return (
    !term ||
    country.name.toLocaleLowerCase().includes(term) ||
    country.region.toLocaleLowerCase().includes(term) ||
    (geographicSubregion(country)?.toLocaleLowerCase().includes(term) ??
      false) ||
    country.iso3.toLocaleLowerCase().includes(term)
  );
}

const formatAccessibleBudget = sharedFormatBudget;

function CountryTooltip({
  context,
}: {
  context: GroupedTreemapTooltipContext<string, string, CountryExpense, never>;
}) {
  const country = context.leaf.data;
  if (!country) return null;
  return <CountryFinancialTooltip country={country} colorBy="region" />;
}

export function CountryFinancialTooltip({
  country,
  colorBy = "level",
}: {
  colorBy?: "level" | "region";
  country: {
    name: string;
    iso3?: string;
    region?: string;
    total: number;
    level?: import("@/lib/geographicExpenses").GeographicLevel;
    notes?: string[];
  };
}) {
  const region = getRegionStyle(country.region || "Unknown");
  return (
    <FinancialTooltip
      title={country.name}
      parents={[
        {
          label:
            country.level && colorBy === "level"
              ? geographicStyle(country.level).label
              : region.label,
          color:
            country.level && colorBy === "level"
              ? geographicStyle(country.level).color
              : region.color,
        },
      ]}
      context={
        colorBy === "region" && country.iso3 && country.region
          ? geographicSubregion({
              ...country,
              iso3: country.iso3,
              region: country.region,
            })
          : undefined
      }
      notes={country.notes?.join(" ")}
      total={{
        label: "Expenditure",
        value: formatAccessibleBudget(country.total),
      }}
      actionHint="Click to explore details"
    />
  );
}

export function CountryTreemap({
  data,
  hideHeader,
  searchQuery,
  onSearchChange,
  onCountryClick,
}: CountryTreemapProps) {
  const positiveCountries = data.filter(
    (country) => Number.isFinite(country.total) && country.total > 0,
  );
  const countriesByName = new Map(
    positiveCountries.map((country) => [country.name, country]),
  );
  const regionGroups = positiveCountries.reduce<
    Record<string, CountryExpense[]>
  >((groups, country) => {
    const region = country.region || "Unknown";
    (groups[region] ??= []).push(country);
    return groups;
  }, {});
  const rows = Object.entries(regionGroups)
    .sort(([regionA], [regionB]) => {
      const orderDifference =
        getRegionStyle(regionA).order - getRegionStyle(regionB).order;
      return orderDifference || regionA.localeCompare(regionB);
    })
    .map(([region, countries]) => {
      const style = getRegionStyle(region);
      const subregions = new Map<string, CountryExpense[]>();
      for (const country of countries) {
        const subgroup = geographicSubregion(country) ?? "";
        const members = subregions.get(subgroup) ?? [];
        members.push(country);
        subregions.set(subgroup, members);
      }
      const leaves = (members: CountryExpense[]) =>
        members
          .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
          .map((country) => ({
            key: country.iso3,
            label: country.name,
            value: country.total,
            color: style.color,
            data: country,
            onActivate: () => onCountryClick(country),
          }));
      return {
        key: region,
        label: style.label,
        color: style.color,
        data: region,
        leaves: leaves(subregions.get("") ?? []),
        subgroups: [...subregions]
          .filter(([name]) => name !== "")
          .sort(
            ([a, membersA], [b, membersB]) =>
              membersB.reduce((sum, item) => sum + item.total, 0) -
                membersA.reduce((sum, item) => sum + item.total, 0) ||
              a.localeCompare(b),
          )
          .map(([name, members]) => ({
            key: name,
            label: name,
            data: name,
            labelVisibility: "tooltip-only" as const,
            leaves: leaves(members),
          })),
      } satisfies GroupedTreemapRow<string, string, CountryExpense, never>;
    });
  // The panel lives in CountryMap; the URL says which country is open.
  const selectedIso3 = usePanelHashValue("country");
  const visibleTotal = data
    .filter((country) => matchesCountry(country, searchQuery))
    .reduce((sum, country) => sum + country.total, 0);

  return (
    <GroupedTreemap<string, string, CountryExpense, never>
      rows={rows.map((row) => ({
        ...row,
        value: data
          .filter(
            (item) =>
              (item.region || "Unknown") === row.key &&
              matchesCountry(item, searchQuery),
          )
          .reduce((sum, item) => sum + item.total, 0),
      }))}
      hideHeader={hideHeader}
      hideList={hideHeader}
      search={{
        value: searchQuery,
        onChange: onSearchChange,
        label: "Search countries",
        placeholder: "Search by country or region...",
        predicate: (leafLabel, _subgroupLabel, _rowLabel, query) => {
          const country = countriesByName.get(leafLabel);
          return country ? matchesCountry(country, query) : false;
        },
      }}
      summaries={[
        {
          key: "visible-total",
          label: searchQuery.trim() ? "Matching total" : "Total",
          value: formatBudget(visibleTotal),
        },
      ]}
      totalLabel="Total"
      layout={{
        rowOrder: "value-desc",
        consolidateSmallRows: true,
      }}
      plotClassName={SYSTEM_TREEMAP_HEIGHT_CLASS}
      formatValue={formatBudget}
      rowLabelSpace={TREEMAP_ROW_BAND_HEIGHT}
      selectedId={selectedIso3}
      formatAccessibleValue={formatAccessibleBudget}
      renderTooltip={(context) => <CountryTooltip context={context} />}
      emptyContent={
        <div className="flex h-full items-center justify-center text-lg text-gray-500">
          No countries match the search criteria
        </div>
      }
    />
  );
}
