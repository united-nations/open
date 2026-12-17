import type { BudgetData } from "@/types";

const RECOSTING_LABELS: Record<string, string> = {
  estimate_before_recosting: "before recosting",
  estimate_after_recosting: "after recosting",
  // From 2027 the proposed budget is not recosted: the estimate already has
  // the changed prices and standard costs (A/81/6 (Introduction), para. 16).
  no_recosting: "estimate, no recosting",
};

/**
 * What a programme budget file measures, for labels: "Expenditure",
 * "Approved regular budget" or "Proposed regular budget, before recosting"
 * (meta.basis of the proposed files; "Proposed regular budget" where the
 * edition has no recosting stage). Unknown values fail loudly.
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
    if (recosting === "no_recosting") return "Proposed regular budget";
    return `Proposed regular budget, ${label}`;
  }
  throw new Error(`Unknown budget measure ${String(measure)}`);
}

/**
 * A note when the years of one trend are not on one recosting basis (the
 * proposed stage: edition 2021 after recosting, 2022–2026 before, 2027 not
 * recosted), or undefined. Years are grouped in runs, e.g. "2021: after
 * recosting; 2022–2026: before recosting; 2027: estimate, no recosting".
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
