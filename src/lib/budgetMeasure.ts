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

/**
 * A note when the years of one trend are not on one recosting basis (the
 * proposed stage: edition 2021 after recosting, later editions before), or
 * undefined. Years are grouped in runs, e.g. "2021: after recosting;
 * 2022–2027: before recosting".
 */
export function budgetBasisBreakNote(
  rows: { year: number; meta: BudgetData["meta"] }[],
): string | undefined {
  const runs: { from: number; to: number; label: string }[] = [];
  for (const { year, meta } of [...rows].sort((a, b) => a.year - b.year)) {
    const recosting = meta.basis?.recosting;
    if (recosting === undefined) continue;
    const label = RECOSTING_LABELS[recosting];
    if (!label) throw new Error(`Unknown recosting basis ${recosting}`);
    const last = runs.at(-1);
    if (last && last.label === label) last.to = year;
    else runs.push({ from: year, to: year, label });
  }
  if (runs.length < 2) return undefined;
  const parts = runs.map(({ from, to, label }) =>
    from === to ? `${from}: ${label}` : `${from}–${to}: ${label}`,
  );
  return `The years are not on one basis (${parts.join("; ")}). Recosting updates the estimates for inflation and exchange rates, so the change between these years is partly a change of basis.`;
}
