/**
 * Sources overlay adapter for CEB Financial Statistics exports. Provenance is
 * at dataset level (public/data/ceb-source.json: file, URL, sha256, rows);
 * the CEB exports carry no per-row reference. Each part names the CEB file,
 * the Open export and the field it reads.
 */
import type { Aggregate, PartsUnit, SourcePart } from "@/lib/sources/parts";

export const CEB_FILES = [
  "revenue.csv",
  "revenue_sub_agency.csv",
  "revenue_by_financing_instruments_and_government_contributors.csv",
  "revenue_government_donors.csv",
  "revenue_non_gov_donors.csv",
  "revenue_contrib_type.csv",
  "expenses_sub_agency.csv",
  "expenses_by_country_region_sub_agency.csv",
  "expenses_sdgs.csv",
] as const;
export type CebFile = (typeof CEB_FILES)[number];

/** Open export (public/data/<name>-<year>.json) → CEB files it is built from. */
export const CEB_EXPORTS = {
  "entity-spending": ["expenses_sub_agency.csv"],
  "entity-revenue": ["revenue.csv"],
  donors: [
    "revenue_government_donors.csv",
    "revenue_non_gov_donors.csv",
    "revenue_contrib_type.csv",
    "revenue.csv",
  ],
  "country-expenses": [
    "expenses_by_country_region_sub_agency.csv",
    "expenses_sub_agency.csv",
  ],
  "geographic-expenses": [
    "expenses_by_country_region_sub_agency.csv",
    "expenses_sub_agency.csv",
  ],
  "sdg-expenses": ["expenses_sdgs.csv"],
  "function-expenses": ["expenses_sub_agency.csv"],
} as const satisfies Record<string, readonly CebFile[]>;
export type CebExport = keyof typeof CEB_EXPORTS;

export const CEB_DATA_URL = "https://unsceb.org/assets/data/FS/";

export function cebExportFile(name: CebExport, year?: number): string {
  return name === "function-expenses"
    ? "function-expenses.json"
    : `${name}-${year}.json`;
}

/** "CEB expenses_sub_agency.csv → entity-spending-2024.json · [entity=UNDP].amount" */
export function cebFrom(name: CebExport, year: number, field: string): string {
  return `CEB ${CEB_EXPORTS[name].join(" + ")} → ${cebExportFile(name, year)} · ${field}`;
}

export function cebPart(
  name: CebExport,
  year: number,
  field: string,
  label: string,
  value: number,
): SourcePart {
  return {
    label,
    value,
    from: cebFrom(name, year, field),
    url: CEB_DATA_URL + CEB_EXPORTS[name][0],
  };
}

/**
 * A CEB total as the sum of the rows it adds up. `rows` are
 * [label, value, field] in display order.
 */
export function cebAggregate(
  name: CebExport,
  year: number,
  label: string,
  total: number,
  rows: readonly (readonly [label: string, value: number, field: string])[],
  options: { unit?: PartsUnit; note?: string; tolerance?: number } = {},
): Aggregate {
  return {
    label,
    total,
    unit: options.unit ?? "USD",
    parts: rows.map(([rowLabel, value, field]) =>
      cebPart(name, year, field, rowLabel, value),
    ),
    from: cebFrom(name, year, "sum of the parts below"),
    note: options.note,
    tolerance: options.tolerance,
  };
}
