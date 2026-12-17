import { loadYearData } from "@/lib/data";
import { peacekeepingKey } from "@/lib/fiscalYears";
import type { BudgetData } from "@/types";
import manifest from "../../public/data/manifest.json";

/**
 * The mission and account codes of the Peacekeeping budget page in the cycle
 * that ends in `year`. Its files use the start year of the cycle.
 */
export async function peacekeepingPageCodes(
  year: number,
): Promise<ReadonlySet<string>> {
  const key = peacekeepingKey(year);
  const dataset = manifest.budgetPko.years.includes(key)
    ? "budget-pko-expenditure"
    : manifest.budgetPkoApproved.years.includes(key)
      ? "budget-pko-approved"
      : null;
  if (!dataset) return new Set();
  const file = await loadYearData<BudgetData>(dataset, key);
  return new Set(file.nodes.flatMap((node) => (node.code ? [node.code] : [])));
}

/** Whether the Peacekeeping budget page has this code in that cycle. */
export async function onPeacekeepingPage(code: string, year: number) {
  return (await peacekeepingPageCodes(year)).has(code);
}
