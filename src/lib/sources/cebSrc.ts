/**
 * Sources overlay adapter for CEB Financial Statistics exports. Provenance is
 * at dataset level (public/data/ceb-source.json: file, URL, sha256, rows);
 * the CEB exports carry no per-row reference. Each part names the CEB file,
 * the Open export and the field it reads.
 */
import {
  centsTolerance,
  type Aggregate,
  type PartsUnit,
  type SourcePart,
} from "@/lib/sources/parts";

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
  "system-flow-spending": [
    "expenses_sub_agency.csv",
    "expenses_by_country_region_sub_agency.csv",
    "expenses_sdgs.csv",
  ],
} as const satisfies Record<string, readonly CebFile[]>;
export type CebExport = keyof typeof CEB_EXPORTS;

export const CEB_DATA_URL = "https://unsceb.org/assets/data/FS/";

export function cebExportFile(name: CebExport, year?: number): string {
  if (name === "function-expenses") return "function-expenses.json";
  if (name === "system-flow-spending") return `system-flow-spending/${year}.json`;
  return `${name}-${year}.json`;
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
    tolerance: options.tolerance ?? centsTolerance(rows.length),
  };
}

const key = (value: string) => JSON.stringify(value);

/** Entity revenue (entity-revenue-<year>.json) as the sum of its financing instruments. */
export function entityRevenueAggregate(
  entity: string,
  year: number,
  record: { total: number; by_type?: Record<string, number> },
): Aggregate {
  return cebAggregate(
    "entity-revenue",
    year,
    `Revenue ${year}, ${entity}`,
    record.total,
    Object.entries(record.by_type ?? {}).map(
      ([type, amount]) =>
        [type, amount, `[${key(entity)}].by_type[${key(type)}]`] as const,
    ),
  );
}

/** A country total (country-expenses-<year>.json) as the sum of its organizations. */
export function countryAggregate(
  year: number,
  country: { iso3: string; name: string; total: number; entities: Record<string, number> },
): Aggregate {
  return cebAggregate(
    "country-expenses",
    year,
    `Expenditure ${year} in ${country.name}`,
    country.total,
    Object.entries(country.entities)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([entity, amount]) =>
          [
            entity,
            amount,
            `[iso3=${country.iso3}].entities[${key(entity)}]`,
          ] as const,
      ),
  );
}

/** An SDG total (sdg-expenses-<year>.json) as the sum of its organizations. */
export function sdgAggregate(
  year: number,
  goal: string,
  data: { total: number; entities: Record<string, number> },
): Aggregate {
  return cebAggregate(
    "sdg-expenses",
    year,
    `Expenditure ${year} on goal ${goal}`,
    data.total,
    Object.entries(data.entities)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([entity, amount]) =>
          [entity, amount, `[${key(goal)}].entities[${key(entity)}]`] as const,
      ),
  );
}

/** A contributor's total (donors-<year>.json) as organization × instrument rows. */
export function contributorAggregate(
  year: number,
  contributor: string,
  contributions: Record<string, Record<string, number>>,
  total: number,
): Aggregate {
  return cebAggregate(
    "donors",
    year,
    `Contributions ${year}, ${contributor}`,
    total,
    Object.entries(contributions).flatMap(([entity, types]) =>
      Object.entries(types).map(
        ([type, amount]) =>
          [
            `${entity} · ${type}`,
            amount,
            `[${key(contributor)}].contributions[${key(entity)}][${key(type)}]`,
          ] as const,
      ),
    ),
  );
}

/** A year of function-expenses.json as the sum of its functions. */
export function functionsAggregate(record: {
  year: number;
  total: number;
  functions: Record<string, number>;
}): Aggregate {
  return cebAggregate(
    "function-expenses",
    record.year,
    `Expenditure ${record.year} by function`,
    record.total,
    Object.entries(record.functions).map(
      ([name, amount]) =>
        [
          name,
          amount,
          `data[year=${record.year}].functions[${key(name)}]`,
        ] as const,
    ),
  );
}

export const CEB_HR_URL = "https://unsceb.org/assets/data/HR/organization.csv";

/** Staff on 31 December (personnel-<year>.json) as the sum of organizations. */
export function personnelAggregate(data: {
  year: number;
  total: number;
  organizations: readonly { org: string; total: number }[];
}): Aggregate {
  return {
    label: `Staff at 31 December ${data.year}`,
    total: data.total,
    unit: "people",
    parts: data.organizations.map((organization) => ({
      label: organization.org,
      value: organization.total,
      from: `CEB HR organization.csv → personnel-${data.year}.json · organizations[org=${organization.org}].total`,
      url: CEB_HR_URL,
    })),
    from: `CEB HR organization.csv → personnel-${data.year}.json · total`,
  };
}
