import { FUNDING, GROUPS } from "@/components/system-orgs/model";
import { getFinancingInstrumentLabel } from "@/lib/financingInstruments";
import { UN_FUNCTIONS } from "@/lib/functions";
import { getSystemGroupingStyle } from "@/lib/systemGroupings";
import type { FundingKey } from "@/lib/system-orgs";

/* One set of labels for the new versions (Organizations, Follow the money,
 * Contributor profile): revenue types and UN System groups as on the
 * Organizations page and UN Results, functions in sentence case with US
 * spelling. The current pages keep their own labels. */

/** "Assessed contributions", "Voluntary core contributions", … ; the fifth
 * CEB category ("Other financing instruments") keeps its source label. */
export function revenueTypeLabel(key: string) {
  return (
    FUNDING[key as FundingKey]?.label ?? getFinancingInstrumentLabel(key)
  );
}

/** "UN Secretariat and peacekeeping", "Funds and Programmes", … */
export function groupLabel(key: string) {
  return (
    GROUPS.find((group) => group.key === key)?.name ??
    getSystemGroupingStyle(key).label
  );
}

/** The colour of a group, as on the Organizations page. */
export function groupColor(key: string) {
  return (
    GROUPS.find((group) => group.key === key)?.color ??
    getSystemGroupingStyle(key).hexColor ??
    "#6b7280"
  );
}

const functionLabels: Record<string, string> = {
  development: "Development assistance",
  humanitarian: "Humanitarian assistance",
  peace: "Peace operations",
  global: "Global agenda and specialized assistance",
  "legacy-other": "Other (normative and technical cooperation, before 2018)",
};

/** "Development assistance", … (CEB functions, sentence case). */
export function functionLabel(key: string) {
  return (
    functionLabels[key] ??
    UN_FUNCTIONS.find((item) => item.key === key)?.label ??
    key
  );
}
