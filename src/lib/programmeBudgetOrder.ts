/**
 * The order of parts and sections in the proposed programme budget. Unknown
 * codes give null: the table puts them last, and a data check
 * (src/lib/tests/programmeBudgetOrder.test.mjs) fails on every one, so a new
 * code is found in CI, not in the reader's browser.
 */
import { budgetPartStyles } from "@/lib/secretariatGroupings";

/** "29A" → [29, "A"]; null when the code does not start with a number. */
export function sectionKey(code: string | null): [number, string] | null {
  const match = /^(\d+)(.*)$/.exec(code ?? "");
  return match ? [Number(match[1]), match[2]] : null;
}

/** The order of a budget part; null for a part code not in the taxonomy. */
export function partOrder(code: string | null): number | null {
  return budgetPartStyles[code ?? ""]?.order ?? null;
}

/** Sorts known keys first, in their order; unknown (null) keys last. */
function compareKnown<T>(
  a: T | null,
  b: T | null,
  compare: (a: T, b: T) => number,
): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null);
  return compare(a, b);
}

export function comparePartCodes(a: string | null, b: string | null): number {
  return compareKnown(partOrder(a), partOrder(b), (x, y) => x - y);
}

export function compareSectionCodes(
  a: string | null,
  b: string | null,
): number {
  return compareKnown(
    sectionKey(a),
    sectionKey(b),
    ([na, sa], [nb, sb]) => na - nb || sa.localeCompare(sb),
  );
}
