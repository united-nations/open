/**
 * Sources overlay adapter for chart tooltips and stacked bars: the shown
 * total is the sum of the series values at one point.
 */
import type { Aggregate, PartsUnit } from "@/lib/sources/parts";

export function seriesAggregate(
  label: string,
  entries: readonly { name: string; value: number }[],
  from: string,
  unit: PartsUnit = "USD",
): Aggregate {
  return {
    label,
    total: entries.reduce((sum, entry) => sum + entry.value, 0),
    unit,
    parts: entries.map((entry) => ({
      label: entry.name,
      value: entry.value,
      from: `${from} · ${entry.name}`,
    })),
    from,
  };
}
