import type { BudgetData } from "@/types";

const RECOSTING_LABELS: Record<string, string> = {
  estimate_before_recosting: "before recosting",
  estimate_after_recosting: "after recosting",
};

/**
 * What a programme budget file measures, for labels: "Expenditure",
 * "Approved regular budget" or "Proposed regular budget, before recosting"
 * (meta.basis of the proposed files). Unknown values fail loudly.
 */
export function budgetMeasureLabel(meta: BudgetData["meta"]): string {
  const measure = meta.measure;
  if (measure === "expenditure") return "Expenditure";
  if (measure === "approved") return "Approved regular budget";
  if (measure === "proposed") {
    const recosting = meta.basis?.recosting;
    if (recosting === undefined) return "Proposed regular budget";
    const label = RECOSTING_LABELS[recosting];
    if (!label) throw new Error(`Unknown recosting basis ${recosting}`);
    return `Proposed regular budget, ${label}`;
  }
  throw new Error(`Unknown budget measure ${String(measure)}`);
}
