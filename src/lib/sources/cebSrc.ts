/**
 * Sources overlay adapter for CEB Financial Statistics exports. Provenance is
 * at dataset level (public/data/ceb-source.json: file, URL, sha256, rows);
 * the CEB exports carry no per-row reference. Each part names the CEB file it
 * comes from, the Open export and the field it reads.
 */
import {
  centsTolerance,
  type Aggregate,
  type PartsUnit,
  type SourcePart,
  type StatedTotal,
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

const DONOR_FILES = [
  "revenue_government_donors.csv",
  "revenue_non_gov_donors.csv",
  "revenue_contrib_type.csv",
] as const;

/**
 * Open export → CEB files it is built from (`files`), and the file its
 * values are read from (`part`), as in python/03, 05, 07, 18, 19, 20.
 */
export const CEB_EXPORTS = {
  "entity-spending": {
    files: ["expenses_sub_agency.csv"],
    part: "expenses_sub_agency.csv",
  },
  // Totals and financing instruments are revenue.csv controls; by_donor is
  // the fused donor detail.
  "entity-revenue": {
    files: ["revenue.csv", ...DONOR_FILES],
    part: "revenue.csv",
  },
  donors: { files: [...DONOR_FILES, "revenue.csv"], part: null },
  "country-expenses": {
    files: [
      "expenses_by_country_region_sub_agency.csv",
      "expenses_sub_agency.csv",
    ],
    part: "expenses_by_country_region_sub_agency.csv",
  },
  "geographic-expenses": {
    files: [
      "expenses_by_country_region_sub_agency.csv",
      "expenses_sub_agency.csv",
    ],
    part: "expenses_by_country_region_sub_agency.csv",
  },
  "sdg-expenses": { files: ["expenses_sdgs.csv"], part: "expenses_sdgs.csv" },
  "function-expenses": {
    files: ["expenses_sub_agency.csv"],
    part: "expenses_sub_agency.csv",
  },
  "system-flow-spending": {
    files: [
      "expenses_sub_agency.csv",
      "expenses_by_country_region_sub_agency.csv",
      "expenses_sdgs.csv",
    ],
    part: "expenses_sub_agency.csv",
  },
} as const satisfies Record<
  string,
  { files: readonly CebFile[]; part: CebFile | null }
>;
export type CebExport = keyof typeof CEB_EXPORTS;

export const CEB_DATA_URL = "https://unsceb.org/assets/data/FS/";

export function cebExportFile(name: CebExport, year?: number): string {
  if (name === "function-expenses") return "function-expenses.json";
  if (name === "system-flow-spending")
    return `system-flow-spending/${year}.json`;
  return `${name}-${year}.json`;
}

/** "CEB expenses_sub_agency.csv → entity-spending-2024.json · [entity=UNDP].amount" */
export function cebFrom(
  name: CebExport,
  year: number,
  field: string,
  files: readonly CebFile[] = CEB_EXPORTS[name].files,
): string {
  return `CEB ${files.join(" + ")} → ${cebExportFile(name, year)} · ${field}`;
}

/** The CEB file(s) a contributor's rows come from (python/03-fuse_ceb_revenue.py). */
export function donorFiles(contributor: {
  category?: string;
  record_kind?: string;
}): CebFile[] {
  if (contributor.record_kind === "calculated_balance")
    return ["revenue_contrib_type.csv", "revenue.csv"];
  if (contributor.category === "Government")
    return ["revenue_government_donors.csv"];
  return contributor.record_kind === "reported_aggregate"
    ? ["revenue_non_gov_donors.csv", "revenue_contrib_type.csv"]
    : ["revenue_non_gov_donors.csv"];
}

/** One part, citing its own CEB file(s). */
export function cebPart(
  name: CebExport,
  year: number,
  field: string,
  label: string,
  value: number,
  files?: readonly CebFile[],
): SourcePart {
  const own = files ?? (CEB_EXPORTS[name].part ? [CEB_EXPORTS[name].part] : null);
  if (!own) throw new Error(`cebPart(${name}): name the CEB file of "${label}"`);
  return {
    label,
    value,
    from: cebFrom(name, year, field, own),
    url: CEB_DATA_URL + own[0],
  };
}

export type CebRow = readonly [
  label: string,
  value: number,
  field: string,
  files?: readonly CebFile[],
];

/**
 * A CEB total as the sum of the rows it adds up. `stated` is the total the
 * export states independently; without it the total is derived (no check).
 */
export function cebAggregate(
  name: CebExport,
  year: number,
  label: string,
  total: number,
  rows: readonly CebRow[],
  options: {
    unit?: PartsUnit;
    note?: string;
    stated?: StatedTotal;
    tolerance?: number;
  } = {},
): Aggregate {
  return {
    label,
    total,
    unit: options.unit ?? "USD",
    parts: rows.map(([rowLabel, value, field, files]) =>
      cebPart(name, year, field, rowLabel, value, files),
    ),
    from: cebFrom(name, year, "sum of the parts below"),
    note: options.note,
    stated: options.stated,
    tolerance: options.tolerance ?? centsTolerance(rows.length),
  };
}

const key = (value: string) => JSON.stringify(value);

/** Entity revenue: financing instruments against the exported total. */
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
    {
      stated: {
        value: record.total,
        from: cebFrom("entity-revenue", year, `[${key(entity)}].total`, [
          "revenue.csv",
        ]),
      },
    },
  );
}

/** A country (country-expenses): organizations against the exported total. */
export function countryAggregate(
  year: number,
  country: {
    iso3: string;
    name: string;
    total: number;
    entities: Record<string, number>;
  },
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
    {
      stated: {
        value: country.total,
        from: cebFrom(
          "country-expenses",
          year,
          `[iso3=${country.iso3}].total`,
        ),
      },
    },
  );
}

/** An SDG (sdg-expenses): organizations against the exported goal total. */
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
    {
      stated: {
        value: data.total,
        from: cebFrom("sdg-expenses", year, `[${key(goal)}].total`),
      },
    },
  );
}

/**
 * A contributor's total (donors-<year>.json) as organization × instrument
 * rows. The export states no contributor total: derived.
 */
export function contributorAggregate(
  year: number,
  contributor: { name: string; category?: string; record_kind?: string },
  contributions: Record<string, Record<string, number>>,
  total: number,
): Aggregate {
  const files = donorFiles(contributor);
  return cebAggregate(
    "donors",
    year,
    `Contributions ${year}, ${contributor.name}`,
    total,
    Object.entries(contributions).flatMap(([entity, types]) =>
      Object.entries(types).map(
        ([type, amount]) =>
          [
            `${entity} · ${type}`,
            amount,
            `[${key(contributor.name)}].contributions[${key(entity)}][${key(type)}]`,
            files,
          ] as const,
      ),
    ),
  );
}

/** A year of function-expenses.json: functions against the exported year total. */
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
    {
      stated: {
        value: record.total,
        from: cebFrom(
          "function-expenses",
          record.year,
          `data[year=${record.year}].total`,
        ),
      },
    },
  );
}

export const CEB_HR_URL = "https://unsceb.org/assets/data/HR/organization.csv";

/** Staff on 31 December (personnel-<year>.json): organizations against the exported total. */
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
    stated: {
      value: data.total,
      from: `CEB HR organization.csv → personnel-${data.year}.json · total`,
    },
  };
}
