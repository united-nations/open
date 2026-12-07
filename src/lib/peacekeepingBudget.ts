export type PeacekeepingMetric = "expenditure" | "approved" | "proposed";
export const PEACEKEEPING_ASSESSMENT_COLOR = "var(--color-un-blue-shade)";
export const PEACEKEEPING_METRICS = {
  expenditure: "Expenditure",
  approved: "Approved budget",
  proposed: "Proposed budget",
} as const;

export const PEACEKEEPING_SIDEBAR_HASH = "pko-mission";
