import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../../public/data/manifest.json";
import { priorityAreas } from "@/components/look";
import type { ContributorData } from "@/lib/contributors";
import type { FunctionExpenses } from "@/lib/functions";
import type { BudgetEntry, Entity, SecretariatOverviewData } from "@/types";

/* Figures of the home versions, read from public/data at build time (the
 * site is a static export). Every figure keeps its dataset and year: CEB
 * (UN System) and the Secretariat overview are different datasets and are
 * never added together. */

const read = <T>(file: string): T =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), "public", "data", file), "utf8"),
  ) as T;

const sum = (values: Iterable<number>) => {
  let total = 0;
  for (const value of values) total += value;
  return total;
};

export type AmountRow = { key: string; label: string; amount: number };

export function homeData() {
  // UN System: CEB Financial Statistics.
  const systemYear = manifest.entitySpending.default;
  const spending = read<BudgetEntry[]>(`entity-spending-${systemYear}.json`);
  const entities = read<Entity[]>("entities.json");
  const grouping = new Map(
    entities.map((entity) => [entity.entity, entity.system_grouping]),
  );
  const byGroup = new Map<string, number>();
  for (const row of spending) {
    const group = grouping.get(row.entity) ?? "Uncategorized";
    byGroup.set(group, (byGroup.get(group) ?? 0) + row.amount);
  }

  const revenueYear = manifest.entityRevenue.default;
  const revenue = read<
    Record<string, { total: number; by_type: Record<string, number> }>
  >(`entity-revenue-${revenueYear}.json`);
  const byType = new Map<string, number>();
  for (const row of Object.values(revenue))
    for (const [type, amount] of Object.entries(row.by_type))
      byType.set(type, (byType.get(type) ?? 0) + amount);

  // Member States: the Secretariat's list of Member States (the regular
  // budget assessment list of the same year), each found by exact name
  // among the named contributors in CEB revenue (the rule of the
  // Contributor profile). CEB revenue from a Member State holds assessed
  // and voluntary contributions and other revenue.
  const donorsYear = manifest.donors.default;
  const donors = read<Record<string, ContributorData>>(
    `donors-${donorsYear}.json`,
  );
  const memberList = read<{ contributors: { name: string }[] }>(
    `regular-budget-contributors-${donorsYear}.json`,
  ).contributors.map((row) => row.name);
  const memberStates = memberList.filter((name) => {
    const donor = donors[name];
    return (
      donor?.record_kind === "reported_named" &&
      sum(
        Object.values(donor.contributions).flatMap((row) => Object.values(row)),
      ) > 0
    );
  }).length;

  const functionData = read<FunctionExpenses>("function-expenses.json");
  const functionYear = functionData.data.find((row) => row.year === systemYear);
  if (!functionYear)
    throw new Error(`No function expenditure for ${systemYear}`);

  const goalsYear = manifest.sdgExpenses.default;
  const goals = read<Record<string, { total: number }>>(
    `sdg-expenses-${goalsYear}.json`,
  );

  // UN Secretariat: the Secretariat overview (annual report data).
  const secretariatYear = manifest.secretariatOverview.default;
  const overview = read<SecretariatOverviewData>(
    `secretariat-overview-${secretariatYear}.json`,
  );
  const byArea = new Map<string, number>();
  for (const entity of overview.entities)
    for (const cell of entity.cells)
      byArea.set(
        cell.priority_area,
        (byArea.get(cell.priority_area) ?? 0) + cell.amount,
      );
  const areaTotal = sum(byArea.values());
  if (Math.abs(areaTotal - overview.meta.total) > 1)
    throw new Error("Secretariat priority areas do not add up to the total");

  // UN Secretariat: the programme budget (expenditure reported in the
  // proposed programme budget two years later).
  const budgetYear = manifest.budgetPpb.default;
  const budget = read<{
    meta: { edition: number; year: number };
    nodes: { id: string; values: Record<string, number> }[];
  }>(`budget-ppb-expenditure-${budgetYear}.json`);
  const whole = budget.nodes.find((node) => node.id === "whole");
  if (!whole) throw new Error("Programme budget without a whole node");

  return {
    system: {
      year: systemYear,
      expenditure: sum(spending.map((row) => row.amount)),
      organizations: spending.length,
      /** The two CEB lines that hold the UN Secretariat. */
      secretariatLines: ["UN Secretariat", "Peacekeeping Operations"].map(
        (entity) => {
          const row = spending.find((item) => item.entity === entity);
          if (!row) throw new Error(`CEB line ${entity} is missing`);
          return { key: entity, label: entity, amount: row.amount };
        },
      ),
      byGroup: [...byGroup]
        .map(([key, amount]) => ({ key, label: key, amount }))
        .sort((a, b) => b.amount - a.amount),
      functions: Object.entries(functionYear.functions).map(
        ([key, amount]) => ({ key, label: key, amount: amount ?? 0 }),
      ),
      revenue: {
        year: revenueYear,
        total: sum(Object.values(revenue).map((row) => row.total)),
        byType: [...byType].map(([key, amount]) => ({
          key,
          label: key,
          amount,
        })),
      },
      memberStates: {
        year: donorsYear,
        count: memberStates,
        of: memberList.length,
      },
      goals: {
        year: goalsYear,
        rows: Array.from({ length: 17 }, (_, index) => ({
          number: index + 1,
          amount: goals[String(index + 1)]?.total ?? 0,
        })),
      },
    },
    programmeBudget: {
      year: budget.meta.year,
      edition: budget.meta.edition,
      regular: whole.values.regular_budget,
    },
    secretariat: {
      year: secretariatYear,
      expenditure: overview.meta.total,
      entities: overview.entities.length,
      areas: priorityAreas.map((area) => ({
        ...area,
        amount: byArea.get(area.name) ?? 0,
      })),
    },
  };
}

export type HomeData = ReturnType<typeof homeData>;
