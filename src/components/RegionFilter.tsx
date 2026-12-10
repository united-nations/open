"use client";

import {
  FilterPopover,
  type FilterOption,
} from "@un-eosg/ui/components/filter-popover";

/**
 * The region filter of a chart of countries or Member States: a "Region"
 * button that opens the regions with their counts (M49 regions; display
 * grouping only).
 */
export function RegionFilter({
  options,
  selected,
  onChange,
}: {
  options: FilterOption[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <FilterPopover
      label="Region"
      options={options}
      selected={selected}
      onChange={onChange}
      clearLabel="All regions"
      variant="pill"
    />
  );
}
