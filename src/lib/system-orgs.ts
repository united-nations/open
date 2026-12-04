import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import sister from "@/data/sister-organizations.json";
import type { Entity } from "@/types";

/* Data of the "By type of organization" version of /system/organizations,
 * read from public/data at build time (the site is a static export) and
 * passed to the client as plain numbers. Datasets stay apart: CEB financial
 * statistics (revenue, expenditure, Goals) and CEB HR statistics (staff)
 * have different organization boundaries, and the Secretariat overview is
 * used only for the one sentence that explains why its total differs. */

const read = <T>(file: string): T =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), "public", "data", file), "utf8"),
  ) as T;

/** CEB financing types, in this order everywhere on the page. */
export const FUNDING_KEYS = [
  "Assessed",
  "Voluntary un-earmarked",
  "Voluntary earmarked",
  "Other",
] as const;
export type FundingKey = (typeof FUNDING_KEYS)[number];

type Revenue = Record<
  string,
  {
    total: number;
    by_type: Partial<Record<string, number>>;
    by_donor?: { donor: string; total: number; record_kind: string }[];
  }
>;
type Trends = {
  meta: { years: number[] };
  aggregates: Record<
    string,
    { year: number; revenue: number | null; expenses: number | null }[]
  >;
  entities: Record<
    string,
    { year: number; revenue: number | null; expenses: number | null }[]
  >;
};
type Personnel = {
  years: {
    year: number;
    total: number;
    organizations: Record<string, number>;
  }[];
};
type Goals = Record<
  string,
  { total: number; entities: Record<string, number> }
>;

/** One organization in one year. Missing data stays null (never zero). */
export type OrgYear = {
  year: number;
  expenditure: number | null;
  revenue: number | null;
  /** Revenue by CEB financing type, FUNDING_KEYS order. */
  funding: number[] | null;
  /** Year-end staff headcount (CEB HR), where HR uses the same code. */
  staff: number | null;
  /** Expenditure by Goal: [goal, amount], 0 = Other mandated work (X00). */
  goals: [number, number][] | null;
  /** Largest named contributors: [name, amount]. */
  contributors: [string, number][];
};

export type SystemOrg = {
  code: string;
  name: string;
  description: string | null;
  group: string;
  website: string | null;
  links: { results: boolean; mandates: boolean };
  years: OrgYear[];
};

const round = (value: number) => Math.round(value);

export function systemOrganizations() {
  const trends = read<Trends>("entity-trends.json");
  const entities = read<Entity[]>("entities.json");
  const meta = new Map(entities.map((entity) => [entity.entity, entity]));
  const personnel = read<Personnel>("personnel-trends.json");
  const staffByYear = new Map(
    personnel.years.map((row) => [row.year, row.organizations]),
  );
  const years = trends.meta.years;
  const revenueByYear = new Map(
    manifest.entityRevenue.years.map((year) => [
      year,
      read<Revenue>(`entity-revenue-${year}.json`),
    ]),
  );
  const goalsByYear = new Map(
    manifest.sdgExpenses.years.map((year) => [
      year,
      read<Goals>(`sdg-expenses-${year}.json`),
    ]),
  );
  const links = sister.organizations as Record<
    string,
    { results: boolean; mandates: boolean }
  >;

  const orgs: SystemOrg[] = Object.entries(trends.entities).map(
    ([code, series]) => {
      const info = meta.get(code);
      if (!info?.system_grouping)
        throw new Error(`No UN System Chart group for ${code}`);
      return {
        code,
        name: info.entity_long ?? code,
        description: info.entity_description ?? null,
        group: info.system_grouping,
        website: info.entity_link?.startsWith("http") ? info.entity_link : null,
        links: links[code] ?? { results: false, mandates: false },
        years: series.map((point) => {
          const revenue = revenueByYear.get(point.year)?.[code];
          const goals = goalsByYear.get(point.year);
          const goalRows: [number, number][] | null = goals
            ? [
                ...Array.from({ length: 17 }, (_, index) => [
                  index + 1,
                  goals[String(index + 1)]?.entities[code] ?? 0,
                ]),
                [0, goals.non_sdg?.entities[code] ?? 0],
              ]
                .filter((row): row is [number, number] => row[1] > 0)
                .map(([goal, amount]) => [goal, round(amount)])
            : null;
          if (revenue)
            for (const key of Object.keys(revenue.by_type))
              if (!FUNDING_KEYS.includes(key as FundingKey))
                throw new Error(`Unknown financing type ${key} (${code})`);
          return {
            year: point.year,
            expenditure: point.expenses === null ? null : round(point.expenses),
            revenue: point.revenue === null ? null : round(point.revenue),
            funding: revenue
              ? FUNDING_KEYS.map((key) => round(revenue.by_type[key] ?? 0))
              : null,
            staff: staffByYear.get(point.year)?.[code] ?? null,
            goals: goalRows && goalRows.length ? goalRows : null,
            contributors: (revenue?.by_donor ?? [])
              .filter((row) => row.record_kind === "reported_named")
              .sort((a, b) => b.total - a.total)
              .slice(0, 5)
              .map((row) => [row.donor, round(row.total)]),
          };
        }),
      };
    },
  );

  const all = trends.aggregates.all;
  const system = years.map((year) => {
    const point = all.find((row) => row.year === year);
    const revenue = revenueByYear.get(year);
    const funding = revenue
      ? FUNDING_KEYS.map((key) =>
          round(
            Object.values(revenue).reduce(
              (sum, row) => sum + (row.by_type[key] ?? 0),
              0,
            ),
          ),
        )
      : null;
    return {
      year,
      expenditure: point?.expenses ?? null,
      revenue: point?.revenue ?? null,
      funding,
      staff: staffOf(personnel, year),
    };
  });

  // The Secretariat overview (a different dataset), for the one note that
  // explains why the Secretariat pages show another total.
  const overviewYears = manifest.secretariatOverview.years;
  const secretariatOverview = Object.fromEntries(
    overviewYears.map((year) => [
      year,
      round(
        read<{ meta: { total: number } }>(`secretariat-overview-${year}.json`)
          .meta.total,
      ),
    ]),
  );

  return {
    years,
    defaultYear: manifest.entitySpending.default,
    system,
    orgs,
    secretariatOverview,
    sister: sister.summary,
  };
}

/** All staff that CEB HR counts in a year, and in how many organizations
 * (more than the financial statistics list: CEB, ICJ, JIU and others). */
function staffOf(personnel: Personnel, year: number) {
  const row = personnel.years.find((item) => item.year === year);
  return row
    ? { total: row.total, organizations: Object.keys(row.organizations).length }
    : null;
}

export type SystemOrganizations = ReturnType<typeof systemOrganizations>;
