import type { UninfoMetricKey, UninfoMetrics } from "@/lib/data";

/** Sort keys of the UNINFO lists (country and SDG panels). */
export type UninfoSortKey =
  | "required"
  | "available"
  | "spent"
  | "funding_gap"
  | "spending_gap";

const INPUTS: Record<UninfoSortKey, UninfoMetricKey[]> = {
  required: ["required"],
  available: ["available"],
  spent: ["spent"],
  funding_gap: ["required", "available"],
  spending_gap: ["available", "spent"],
};

export function isUninfoSortKey(key: string): key is UninfoSortKey {
  return key in INPUTS;
}

/** Sort value, or null when an input metric is not reported (unknown, not 0). */
export function uninfoSortValue(
  metrics: UninfoMetrics,
  key: UninfoSortKey,
): number | null {
  if (INPUTS[key].some((metric) => metrics.notReported?.includes(metric)))
    return null;
  if (key === "funding_gap") return metrics.required - metrics.available;
  if (key === "spending_gap") return metrics.available - metrics.spent;
  return metrics[key];
}

/**
 * Descending order; rows with an unknown value go after every known value,
 * also after zeros and negative values. Returns 0 for ties and two unknowns.
 */
export function compareUninfo(
  a: UninfoMetrics,
  b: UninfoMetrics,
  key: UninfoSortKey,
): number {
  const va = uninfoSortValue(a, key);
  const vb = uninfoSortValue(b, key);
  if (va === null || vb === null)
    return va === vb ? 0 : va === null ? 1 : -1;
  return vb - va;
}
