/**
 * M49 regions of Member States, for chart filters only. Display grouping:
 * never a basis to move or sum amounts between countries.
 */
import m49 from "../../data/m49-subregions.json";
import memberStates from "./search/member-states.json";
import type { FilterOption } from "@un-eosg/ui/components/filter-popover";

const regionByIso3 = new Map(
  Object.values(m49.subregions).flatMap(({ region, countries }) =>
    countries.map((iso3) => [iso3, region] as const),
  ),
);

const iso3ByName = new Map(
  memberStates.memberStates.flatMap((state) =>
    [state.name, ...state.aliases].map((name) => [name, state.iso3] as const),
  ),
);

/** The M49 region of a country or area; undefined if M49 has none. */
export function regionOfIso3(iso3: string): string | undefined {
  return regionByIso3.get(iso3);
}

/**
 * The M49 region of a Member State by its name in a data file (name or a
 * listed source spelling); undefined for other contributors.
 */
export function memberStateRegion(name: string): string | undefined {
  const iso3 = iso3ByName.get(name);
  return iso3 ? regionByIso3.get(iso3) : undefined;
}

/** Filter options: each region with its number of items, by name. */
export function regionOptions(
  regions: Iterable<string | undefined>,
): FilterOption[] {
  const counts = new Map<string, number>();
  for (const region of regions)
    if (region) counts.set(region, (counts.get(region) ?? 0) + 1);
  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([region, count]) => ({ value: region, label: region, count }));
}

/** True when no region is selected, or the item's region is. */
export function inRegions(
  selected: readonly string[],
  region: string | undefined,
): boolean {
  return (
    !selected.length || (region !== undefined && selected.includes(region))
  );
}
