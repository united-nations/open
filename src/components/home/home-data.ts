/* Figures of the home versions, read from public/data at build time (server
 * only). Round-1 decision D13: UN System expenditure (Accounts) 2024,
 * UN Secretariat expenditure 2024 and the 193 Member States.
 *
 * The CEB total for the UN System contains the Secretariat. The two
 * totals are separate figures, each with its own source; they are never
 * added. */
import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../../public/data/manifest.json";
import { cebFrom } from "@/lib/sources/cebSrc";

/** The year of the two expenditure figures (D13). */
export const HOME_FIGURE_YEAR = 2024;

function readData<T>(file: string): T {
  return JSON.parse(
    readFileSync(path.join(process.cwd(), "public", "data", file), "utf8"),
  ) as T;
}

export interface HomeFigure {
  value: number;
  year: number;
  /** For srcAttrs: the dataset file and field. */
  from: string;
  note?: string;
}

export interface HomeData {
  system: HomeFigure & { organizations: number };
  secretariat: HomeFigure;
  memberStates: HomeFigure & { document: string };
}

export function homeData(): HomeData {
  const year = HOME_FIGURE_YEAR;
  if (!manifest.entitySpending.years.includes(year))
    throw new Error(`Home: no CEB expenditure for ${year}`);
  if (!manifest.secretariatOverview.years.includes(year))
    throw new Error(`Home: no Secretariat overview for ${year}`);

  const spending = readData<{ entity: string; amount: number }[]>(
    `entity-spending-${year}.json`,
  );
  const overview = readData<{ meta: { year: number; total: number } }>(
    `secretariat-overview-${year}.json`,
  );
  if (overview.meta.year !== year)
    throw new Error(`Home: secretariat-overview-${year}.json has another year`);

  const rbYear = manifest.regularBudgetContributors.default;
  const rb = readData<{
    meta: {
      member_state_count: number;
      sources: { assessment_document: { symbol: string } };
    };
  }>(`regular-budget-contributors-${rbYear}.json`);
  const document = rb.meta.sources.assessment_document.symbol;

  return {
    system: {
      value: spending.reduce((sum, row) => sum + row.amount, 0),
      year,
      organizations: spending.length,
      from: cebFrom("entity-spending", year, "[*].amount (sum)"),
      note: `Sum of ${spending.length} organizations as CEB reports them; includes the UN Secretariat`,
    },
    secretariat: {
      value: overview.meta.total,
      year,
      from: `secretariat-overview-${year}.json · meta.total`,
      note: "Annual report data, all funding sources; part of the UN System figure",
    },
    memberStates: {
      value: rb.meta.member_state_count,
      year: rbYear,
      document,
      from: `regular-budget-contributors-${rbYear}.json · meta.member_state_count (${document})`,
    },
  };
}
