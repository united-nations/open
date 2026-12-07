import type {
  FundingCompactIndicator,
  FundingCompactObservation,
} from "@/types";

export const FUNDING_COMPACT_SOURCES = {
  framework2026:
    "https://unsdg.un.org/sites/default/files/2026-06/SGR26-Annex-FundingCompactFramework_2026.pdf",
  framework2025:
    "https://unsdg.un.org/sites/default/files/2025-05/SGR25-Annex-FundingCompactFramework-updated_28April2025_FINAL.pdf",
  compact:
    "https://unsdg.un.org/sites/default/files/2024-06/Funding%20compact_English.pdf",
  faq: "https://unsdg.un.org/sites/default/files/2024-06/FAQs%20-%202024%20Funding%20Compact_0.pdf",
};

export function formatCompactValue(
  value: number | null,
  unit: FundingCompactIndicator["unit"],
) {
  if (value === null) return "Not reported";
  const number = new Intl.NumberFormat("en", {
    maximumFractionDigits: 1,
  }).format(value);
  if (unit === "percent") return `${number}%`;
  if (unit === "usdMillion") return `$${number}m`;
  return number;
}

/** A descriptive comparison, never an assessment of whether progress is on track. */
export function compactComparison(indicator: FundingCompactIndicator) {
  const { baseline, latest, target, direction, unit } = indicator;
  if (latest.value === null) return latest.valueText ?? "Not reported";
  if (baseline.value === null || target.value === null) return "Reported value";
  if (
    direction === "up"
      ? latest.value >= target.value
      : latest.value <= target.value
  ) {
    return "Target level reached";
  }
  if (baseline.year === latest.year && baseline.value === latest.value)
    return `Baseline set in ${baseline.year}`;
  if (baseline.value === latest.value) return "Unchanged from baseline";
  // The growth baseline compares 2022 with 2021; subsequent values use 2022.
  if (indicator.id === "core-growth") return "Growth relative to 2022";
  const change = latest.value - baseline.value;
  const amount =
    unit === "percent"
      ? `${Math.abs(change).toLocaleString("en", { maximumFractionDigits: 1 })} percentage points`
      : formatCompactValue(Math.abs(change), unit);
  return `${change > 0 ? "Up" : "Down"} ${amount} from baseline`;
}

export function formatCompactObservation(
  observation: Pick<FundingCompactObservation, "value" | "valueText">,
  unit: FundingCompactIndicator["unit"],
) {
  return observation.valueText ?? formatCompactValue(observation.value, unit);
}
