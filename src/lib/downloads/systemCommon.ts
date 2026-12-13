/** Shared parts of the table builders for the CEB system pages. */
import { normalizeEntityForDisplay } from "@/lib/entities";
import { pageYears } from "@/lib/pageYears";
import type { Column, DataReader, SourceDate } from "@/lib/downloads/types";
import type { Entity } from "@/types";

/** Amounts in the CEB files are floats: compare with this tolerance (USD). */
export const TOLERANCE_USD = 0.5;

/** The years that the page shows. */
export function systemPageYears(route: string): number[] {
  const page = pageYears(route);
  if (!page) throw new Error(`No page years for ${route}`);
  if (page.kind !== "calendar")
    throw new Error(`${route}: expected calendar years, got ${page.kind}`);
  return page.years;
}

/** The years of the page that a dataset has. */
export function datasetYears(
  route: string,
  dataset: readonly number[],
): number[] {
  return systemPageYears(route).filter((year) => dataset.includes(year));
}

/** "; "-joined list, null when empty. */
export function joined(values: readonly string[] | undefined): string | null {
  if (values === undefined) throw new Error("Missing source identifier list");
  const unique = [...new Set(values)];
  return unique.length ? unique.join("; ") : null;
}

/** Source codes or names of one organization in a `{organization: [...]}` map. */
export function codesOf(
  map: Record<string, string[]> | undefined,
  organization: string,
  where: string,
): string | null {
  const codes = map?.[organization];
  if (!codes)
    throw new Error(
      `${where}: no source identifiers for ${JSON.stringify(organization)}`,
    );
  return joined(codes);
}

export function checkEqual(
  actual: number,
  expected: number,
  what: string,
  tolerance = TOLERANCE_USD,
) {
  if (!Number.isFinite(actual) || !Number.isFinite(expected))
    throw new Error(`${what}: not a finite amount`);
  if (Math.abs(actual - expected) > tolerance)
    throw new Error(
      `${what}: ${actual} differs from the control ${expected} by ${actual - expected}`,
    );
}

/** Organization metadata as the page shows it (entities.json). */
export function organizationMetadata(reader: DataReader) {
  const entities = new Map(
    reader
      .json<Entity[]>("entities.json")
      .map((entity) => [entity.entity, normalizeEntityForDisplay(entity)]),
  );
  return (organization: string) => {
    const entity = entities.get(organization);
    if (!entity)
      throw new Error(`entities.json has no organization ${organization}`);
    return {
      organization_name: entity.entity_long || organization,
      system_grouping: entity.system_grouping,
    };
  };
}

interface SpendingRow {
  entity: string;
  source: string;
  year: number;
  amount: number;
  source_codes: string[];
}

/** entity-spending-YYYY.json: CEB expenditure of each organization. */
export function readExpenditure(reader: DataReader, year: number) {
  const rows = reader.json<SpendingRow[]>(`entity-spending-${year}.json`);
  const byOrganization = new Map<string, SpendingRow>();
  for (const row of rows) {
    if (row.source !== "ceb")
      throw new Error(`entity-spending-${year}: source ${row.source}`);
    if (row.year !== year)
      throw new Error(`entity-spending-${year}: row for ${row.year}`);
    if (!Array.isArray(row.source_codes))
      throw new Error(
        `entity-spending-${year}: no source_codes for ${row.entity}`,
      );
    if (byOrganization.has(row.entity))
      throw new Error(`entity-spending-${year}: ${row.entity} twice`);
    byOrganization.set(row.entity, row);
  }
  return byOrganization;
}

/** Each organization's amounts must equal its CEB expenditure. */
export function checkAgainstExpenditure(
  reader: DataReader,
  year: number,
  sums: ReadonlyMap<string, number>,
  what: string,
) {
  const expenditure = readExpenditure(reader, year);
  for (const organization of new Set([...sums.keys(), ...expenditure.keys()]))
    checkEqual(
      sums.get(organization) ?? 0,
      expenditure.get(organization)?.amount ?? 0,
      `${what} ${year} ${organization} vs entity-spending`,
      1,
    );
}

interface CebSource {
  retrievedAt: string;
  files: { file: string; url: string; sha256: string }[];
}

/** Retrieval date of the CEB Financial Statistics files. */
export function cebSourceDates(
  reader: DataReader,
  files: readonly string[],
): SourceDate[] {
  const source = reader.json<CebSource>("ceb-source.json");
  if (!source.retrievedAt) throw new Error("ceb-source.json: no retrievedAt");
  return [
    { label: "CEB Financial Statistics retrieved", value: source.retrievedAt },
    ...files.map((file) => {
      const entry = source.files.find((item) => item.file === file);
      if (!entry) throw new Error(`ceb-source.json: no file ${file}`);
      return { label: `CEB source file ${file}`, value: entry.url };
    }),
  ];
}

export const YEAR_COLUMN: Column = {
  key: "year",
  type: "year",
  description: "Calendar year of the CEB report.",
};

export const ORGANIZATION_COLUMN: Column = {
  key: "organization",
  type: "text",
  description:
    "Open UN short name of the UN System organization that reports the figure.",
};

export const SOURCE_ORGANIZATION_CODES_COLUMN: Column = {
  key: "source_organization_codes",
  type: "text",
  description:
    "Organization codes as the CEB source rows print them, separated by “; ”. One organization can have more than one code.",
};

export const AMOUNT_COLUMN: Column = {
  key: "amount_usd",
  type: "usd",
  description:
    "Amount in nominal US dollars. Negative values are as the source reports them.",
};
