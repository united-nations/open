// Visual styling for Secretariat reporting sources and grouping lenses:
// - Priority Area (9 thematic areas)
// - Budget Part (formal budget structure, Parts I-XIV, keyed by part_id)
// Reuses the SystemGroupingStyle shape from systemGroupings.ts.

import type { SystemGroupingStyle } from "@/lib/systemGroupings";
import type { TrustFundSourceGroup } from "@/types";
import secretariatTaxonomies from "../../data/secretariat-taxonomies.json";

export type GroupingLens = "priorityArea" | "budgetPart";

export const TRUST_FUND_SOURCE_COLORS: Record<TrustFundSourceGroup, string> = {
  volume_i: "var(--color-un-blue)",
  separate_entities: "#31566e",
};

/** Stable identities follow the schedule numbering, independent of year or size. */
export const TRUST_FUND_GROUP_COLORS: Record<string, string> = {
  "1": "#009edb",
  "2": "#7d8471",
  "3": "#a0665c",
  "4": "#6c5b7b",
  "5": "#5a6c7d",
  "6": "#4a7c7e",
  "7": "#9b8b7a",
  "8": "#495057",
};

// Shared palette of theme bg classes (UN palette) with readable text colors.
// Also used by budgetGroupings.ts, so that every treemap on /secretariat draws
// its groups from one palette.
export const PALETTE: Array<{ bgColor: string; textColor: string }> = [
  { bgColor: "bg-un-blue", textColor: "text-white" },
  { bgColor: "bg-camouflage-green", textColor: "text-white" },
  { bgColor: "bg-au-chico", textColor: "text-white" },
  { bgColor: "bg-faded-jade", textColor: "text-white" },
  { bgColor: "bg-un-blue-slate", textColor: "text-white" },
  { bgColor: "bg-trout", textColor: "text-white" },
  { bgColor: "bg-smoky", textColor: "text-white" },
  { bgColor: "bg-pale-oyster", textColor: "text-white" },
  { bgColor: "bg-shuttle-gray", textColor: "text-white" },
  { bgColor: "bg-un-blue-dark", textColor: "text-white" },
  { bgColor: "bg-dusty-gray", textColor: "text-black" },
  { bgColor: "bg-un-blue-muted", textColor: "text-black" },
];

function build(labels: string[]): Record<string, SystemGroupingStyle> {
  return Object.fromEntries(
    labels.map((label, i) => [
      label,
      { label, ...PALETTE[i % PALETTE.length], order: i + 1 },
    ]),
  );
}

// Priority areas — keyed by the exact PRIORITY_AREA strings in the data.
// Ordered roughly by typical budget magnitude for a sensible default layout.
export const priorityAreaStyles: Record<string, SystemGroupingStyle> = build([
  ...secretariatTaxonomies.priority_areas,
]);

// Fixed sidebar order: descending overall spending in the 2025 overview.
// Keep independent of the selected entity/year and the palette's ordering.
export const PRIORITY_AREA_DISPLAY_ORDER: readonly string[] = [
  "Maintenance of international peace and security",
  "Promotion of sustained economic growth and sustainable development",
  "Effective coordination of humanitarian assistance efforts",
  "Effective functioning of the organization",
  "Drug control, crime prevention and combating terrorism",
  "Promotion and protection of human rights",
  "Promotion of international justice and law",
  "Development of Africa",
  "Disarmament",
];

// Budget parts — keyed by part_id (Roman numeral). Labels are the part descriptions.
const PART_LABELS: Array<[string, string]> =
  secretariatTaxonomies.budget_parts.map(({ code, label }) => [code, label]);

// Short names for the part bands of the treemap, from ../budget-explorer, whose
// treemap this page's layout follows. The long descriptions above are too wide
// for the label column beside the bands.
export const PART_SHORT_NAMES: Record<string, string> = Object.fromEntries(
  [
    ...secretariatTaxonomies.special_budget_parts,
    ...secretariatTaxonomies.budget_parts,
  ].map(({ code, short_label }) => [code, short_label]),
);

/**
 * Band fill and hover colors, as hex rather than theme classes, because the
 * treemap paints them inline. Parts I-IX are the UN palette from globals.css;
 * X-XIV are the lighter variants ../budget-explorer adds, so that all fourteen
 * parts stay apart instead of cycling a twelve-color palette.
 */
export const PART_BAND_COLORS: Record<string, { bg: string; hover: string }> = {
  I: { bg: "#009edb", hover: "#007ab8" },
  II: { bg: "#4a7c7e", hover: "#3d6668" },
  III: { bg: "#7d8471", hover: "#666d5d" },
  IV: { bg: "#9b8b7a", hover: "#7f7264" },
  V: { bg: "#a0665c", hover: "#84544c" },
  VI: { bg: "#6c5b7b", hover: "#594b66" },
  VII: { bg: "#5a6c7d", hover: "#4a5967" },
  VIII: { bg: "#495057", hover: "#3a4045" },
  IX: { bg: "#969696", hover: "#7a7a7a" },
  X: { bg: "#33b8e8", hover: "#009edb" },
  XI: { bg: "#6a9a9c", hover: "#4a7c7e" },
  XII: { bg: "#9aa390", hover: "#7d8471" },
  XIII: { bg: "#b8a899", hover: "#9b8b7a" },
  XIV: { bg: "#c08579", hover: "#a0665c" },
  // Peacekeeping keeps the au-chico family it has in the entities treemap, one
  // shade darker than Part V so the two bands never read as the same group.
  "Peacekeeping Budget": { bg: "#7a4a42", hover: "#633b35" },
};

/** The same colors in order, for lenses that have no fixed key (priority areas). */
export const BAND_PALETTE: Array<{ bg: string; hover: string }> = [
  { bg: "#009edb", hover: "#007ab8" },
  { bg: "#4a7c7e", hover: "#3d6668" },
  { bg: "#7d8471", hover: "#666d5d" },
  { bg: "#9b8b7a", hover: "#7f7264" },
  { bg: "#a0665c", hover: "#84544c" },
  { bg: "#6c5b7b", hover: "#594b66" },
  { bg: "#5a6c7d", hover: "#4a5967" },
  { bg: "#495057", hover: "#3a4045" },
  { bg: "#969696", hover: "#7a7a7a" },
  { bg: "#33b8e8", hover: "#009edb" },
  { bg: "#6a9a9c", hover: "#4a7c7e" },
  { bg: "#9aa390", hover: "#7d8471" },
];

// Fixed identities keep funding-arrangement colors stable across years and sorting.
const FUNDING_ARRANGEMENT_COLOR_KEYS = [
  "programme",
  "peacekeeping",
  "trust_funds",
  "unitemized:UNEP",
  "unitemized:UNODC",
  "unitemized:UN-Habitat",
  "unitemized:ITC",
  "irmct",
  "treaty",
  "unresolved",
  "unitemized",
];

export function fundingArrangementColor(family: string, code?: string): string {
  const key = family === "unitemized" && code ? `${family}:${code}` : family;
  const known = FUNDING_ARRANGEMENT_COLOR_KEYS.indexOf(key);
  const index =
    known >= 0
      ? known
      : [...key].reduce(
          (hash, letter) => (hash * 31 + letter.charCodeAt(0)) >>> 0,
          0,
        );
  return BAND_PALETTE[index % BAND_PALETTE.length].bg;
}

const PRIORITY_COLOR_OVERRIDES: Record<string, string> = {
  "Drug control, crime prevention and combating terrorism": "#9a6b2f",
};

/** Fill colour for a GA priority area, stable across charts. */
export function priorityAreaColor(name: string): string {
  const names = Object.keys(priorityAreaStyles);
  return (
    PRIORITY_COLOR_OVERRIDES[name] ??
    BAND_PALETTE[Math.max(0, names.indexOf(name)) % BAND_PALETTE.length]?.bg ??
    "#6b7280"
  );
}

export const budgetPartStyles: Record<string, SystemGroupingStyle> = {
  ...Object.fromEntries(
    secretariatTaxonomies.special_budget_parts.map(({ code, label, order }) => [
      code,
      {
        label,
        bgColor: "bg-au-chico",
        textColor: "text-white",
        order,
      },
    ]),
  ),
  ...Object.fromEntries(
    PART_LABELS.map(([id, label], i) => [
      id,
      {
        label: `Part ${id} — ${label}`,
        ...PALETTE[i % PALETTE.length],
        order: i + 1,
      },
    ]),
  ),
};

export function getGroupingStyles(
  lens: GroupingLens,
): Record<string, SystemGroupingStyle> {
  return lens === "priorityArea" ? priorityAreaStyles : budgetPartStyles;
}

export function getGroupStyle(
  lens: GroupingLens,
  key: string,
): SystemGroupingStyle {
  return (
    getGroupingStyles(lens)[key] || {
      bgColor: "bg-gray-400",
      textColor: "text-white",
      order: 999,
      label: key,
    }
  );
}

/**
 * Code of the staff assessment row of the Secretariat overview: budget
 * section 36, which the source lists beside the entities.
 */
export const STAFF_ASSESSMENT_CODE = "STA";
