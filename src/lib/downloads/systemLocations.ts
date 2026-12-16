/** Download for /system/locations: expenditure by location. */
import manifest from "../../../public/data/manifest.json";
import { UN_FUNCTIONS } from "@/lib/functions";
import { GEOGRAPHIC_LEVELS } from "@/lib/geographicExpenses";
import type { FunctionGeographyData } from "@/lib/functionGeography";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
} from "@/lib/downloads/types";
import {
  AMOUNT_COLUMN,
  cebSourceDates,
  checkEqual,
  codesOf,
  datasetYears,
  joined,
  ORGANIZATION_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  YEAR_COLUMN,
} from "@/lib/downloads/systemCommon";

const ROUTE = "/system/locations";

interface GeographicRow {
  iso3: string;
  name: string;
  region: string;
  sourceRegion: string | null;
  level: string;
  total: number;
  entities: Record<string, number>;
  sourceRegions: {
    region: string;
    total: number;
    entities: Record<string, number>;
  }[];
  notes: string[];
  entityLabels?: Record<string, string>;
  sourceLabels: string[];
  sourceLocationTypes: string[];
  sourceCodes: Record<string, string[]>;
}

const LEVELS: readonly string[] = GEOGRAPHIC_LEVELS.map(({ key }) => key);
/** function-geography groups region and subregion rows as "regional". */
const FUNCTION_LEVEL: Record<string, string> = {
  global: "global",
  region: "regional",
  subregion: "regional",
  country: "country",
};

const LOCATION_COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "location_code",
    type: "text",
    description:
      "ISO 3166 alpha-3 code for a country or area. Global, regional and subregional rows have a code of their own.",
  },
  {
    key: "location_name",
    type: "text",
    description: "Name of the location.",
  },
  {
    key: "reporting_level",
    type: "text",
    description:
      "Level at which the organization reports the expenditure: global, region, subregion or country.",
  },
  {
    key: "region",
    type: "text",
    description:
      "Region under which the page shows the location, or “Unresolved geographic classification” if the source places it in more than one region.",
  },
  {
    key: "source_region",
    type: "text",
    description:
      "Region under which the CEB source row reports the expenditure.",
  },
  {
    key: "source_location_names",
    type: "text",
    description:
      "Location names as printed in the CEB source, separated by “; ”.",
  },
  {
    key: "source_location_types",
    type: "text",
    description:
      "Location types as given in the CEB source (COU country, REG region, SUB subregion), separated by “; ”.",
  },
  ORGANIZATION_COLUMN,
  {
    key: "organization_scope",
    type: "text",
    description:
      "What the CEB source includes under the organization in that year, where it differs from the organization’s name (for example “UN Secretariat incl. UN-Habitat”). Empty otherwise.",
  },
  AMOUNT_COLUMN,
  {
    key: "notes",
    type: "text",
    description:
      "Where the source classifies the location in conflicting ways, a note on the conflict and on how the page shows the location.",
  },
  SOURCE_ORGANIZATION_CODES_COLUMN,
  ROW_TYPE_COLUMN,
];

const FUNCTION_COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "function",
    type: "text",
    description:
      "Key of the CEB function, or “unreported” for expenditure that has no function in the source.",
  },
  {
    key: "function_label",
    type: "text",
    description: "Name of the function as shown on the page.",
  },
  {
    key: "reporting_level",
    type: "text",
    description:
      "global, regional (regions and subregions together) or country.",
  },
  AMOUNT_COLUMN,
  {
    key: "negative_adjustments_usd",
    type: "usd",
    description:
      "Sum of the negative source rows included in amount_usd, in US dollars.",
  },
  ROW_TYPE_COLUMN,
];

const locations: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "location_expenditure: each row is one organization’s expenditure at one location in one year, as CEB reports it. Global, regional and subregional amounts are not divided among countries.",
    "Where the source reports a location under more than one region, the location has one row per source region (column source_region).",
    "Totals by location can differ from the organization totals on the Organizations page, because they come from a different CEB source file. From 2012 onwards the total across all organizations is the same in both, but the source reports some expenditure under a different organization: UN-Habitat (167–197 million USD a year) under UN Secretariat in 2012–2017, Peacekeeping Operations (7.8–8.0 billion USD) under UN Secretariat in 2018–2019, and 17–51 million USD under Peacekeeping Operations instead of UN Secretariat in 2020–2022. In 2011 the totals do not match: this file has 8.2 billion USD less. It has no Peacekeeping Operations (7.6 billion USD) and less for UNFPA (−518 million USD) and UNICEF (−322 million USD), but more for IFAD (+224 million USD), and UN-Habitat (226 million USD) is under UN Secretariat. 2010 covers 30 organizations and has no organization totals for comparison.",
    "Peacekeeping expenditure is reported by country only from 2019 (under UN Secretariat in 2019). In 2012–2017 it is one global amount for Peacekeeping Operations, in 2018 one global amount under UN Secretariat, and in 2010–2011 it is missing.",
    "function_by_location_level gives the expenditure of all organizations by CEB function and reporting level. It comes from the same source file as location_expenditure, so for each year and level the two tables add up to the same amount. Its level “regional” combines the levels “region” and “subregion” of location_expenditure.",
    "Before 2020 the source does not give a function for all expenditure. Expenditure without one is in the rows with function “unreported”.",
    "Don’t compare function_by_location_level with the Functions page, which uses a different CEB source file.",
  ],
  build(reader) {
    const locationRows: Row[] = [];
    const functionRows: Row[] = [];
    const geographicYears = datasetYears(
      ROUTE,
      manifest.geographicExpenses.years,
    );
    for (const year of geographicYears) {
      const data = reader.json<GeographicRow[]>(
        `geographic-expenses-${year}.json`,
      );
      const levelSums = new Map<string, number>();
      for (const location of data) {
        const where = `geographic-expenses-${year} ${location.iso3}`;
        if (!LEVELS.includes(location.level))
          throw new Error(`${where}: level ${location.level}`);
        for (const field of [
          "notes",
          "sourceLabels",
          "sourceLocationTypes",
          "sourceRegions",
        ] as const)
          if (!Array.isArray(location[field]))
            throw new Error(`${where}: no ${field}`);
        if (!location.sourceRegions.length)
          throw new Error(`${where}: no source region`);
        // Controls: source regions add up to the location; organizations
        // add up to the total.
        const organizations = Object.entries(location.entities);
        checkEqual(
          organizations.reduce((sum, [, amount]) => sum + amount, 0),
          location.total,
          `${where}: organizations vs total`,
        );
        for (const [organization, amount] of organizations)
          checkEqual(
            location.sourceRegions.reduce(
              (sum, region) => sum + (region.entities[organization] ?? 0),
              0,
            ),
            amount,
            `${where} ${organization}: source regions`,
          );
        const level = FUNCTION_LEVEL[location.level];
        levelSums.set(level, (levelSums.get(level) ?? 0) + location.total);
        for (const sourceRegion of location.sourceRegions)
          for (const [organization, amount] of Object.entries(
            sourceRegion.entities,
          )) {
            if (!(organization in location.entities))
              throw new Error(
                `${where}: ${organization} only in a source region`,
              );
            locationRows.push({
              year,
              location_code: location.iso3,
              location_name: location.name,
              reporting_level: location.level,
              region: location.region,
              source_region: sourceRegion.region,
              source_location_names: joined(location.sourceLabels),
              source_location_types: joined(location.sourceLocationTypes),
              organization,
              organization_scope: location.entityLabels?.[organization] ?? null,
              amount_usd: cents(amount),
              // Map display notes (marker positions) have no use in a file.
              notes:
                location.notes
                  .filter((note) =>
                    note.startsWith("Source classification conflict"),
                  )
                  .join(" ") || null,
              source_organization_codes: codesOf(
                location.sourceCodes,
                organization,
                where,
              ),
              row_type: "reported_named",
            });
          }
      }

      if (!manifest.functionGeography.years.includes(year))
        throw new Error(`No function-geography data for ${year}`);
      const functions = reader.json<FunctionGeographyData>(
        `function-geography-${year}.json`,
      );
      const functionLevels = new Map<string, number>();
      let functionSum = 0;
      for (const item of functions.functions) {
        const where = `function-geography-${year} ${item.key}`;
        const definition = UN_FUNCTIONS.find((fn) => fn.key === item.key);
        if (!definition && item.key !== "unreported")
          throw new Error(`${where}: unknown function`);
        checkEqual(
          item.geography.reduce((sum, cell) => sum + cell.amount, 0),
          item.total,
          `${where}: levels vs total`,
        );
        functionSum += item.total;
        for (const cell of item.geography) {
          if (!["global", "regional", "country"].includes(cell.level))
            throw new Error(`${where}: level ${cell.level}`);
          functionLevels.set(
            cell.level,
            (functionLevels.get(cell.level) ?? 0) + cell.amount,
          );
          functionRows.push({
            year,
            function: item.key,
            function_label: definition?.label ?? "Function not reported",
            reporting_level: cell.level,
            amount_usd: cents(cell.amount),
            negative_adjustments_usd: cents(cell.negativeAdjustments),
            // Source rows without a function: reported amounts that Open UN
            // groups, not a calculated balance.
            row_type: definition ? "reported_named" : "reported_aggregate",
          });
        }
      }
      checkEqual(
        functionSum,
        functions.total,
        `function-geography-${year}: total`,
      );
      for (const level of new Set([
        ...levelSums.keys(),
        ...functionLevels.keys(),
      ]))
        checkEqual(
          functionLevels.get(level) ?? 0,
          levelSums.get(level) ?? 0,
          `function-geography-${year} ${level} vs geographic-expenses`,
          1,
        );
    }
    return {
      tables: [
        {
          name: "location_expenditure",
          description:
            "One organization’s expenditure at one location (country, subregion, region or global) in one year, under one source region.",
          columns: LOCATION_COLUMNS,
          rows: locationRows,
        },
        {
          name: "function_by_location_level",
          description:
            "Expenditure of all organizations on one CEB function at one reporting level in one year.",
          columns: FUNCTION_COLUMNS,
          rows: functionRows,
        },
      ],
      sourceDates: cebSourceDates(reader, [
        "expenses_by_country_region_sub_agency.csv",
      ]),
    };
  },
};

export default locations;
