import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import { goalColors, goalShortNames } from "@/components/look/goals";
import {
  buildMiniMap,
  classify,
  SYSTEM_TYPES,
  type MiniMapEntityInput,
  type SystemTypeId,
} from "@/components/minimap";
import type { ZNode } from "@/components/zoom-treemap/types";
import { UN_FUNCTIONS, type FunctionExpenses } from "@/lib/functions";
import { functionLabel } from "@/lib/money-labels";
import type { BudgetEntry, Entity } from "@/types";

/* Data of the System half of the "Map of the money" home: the UN System
 * chart (the official list on systemchart.un.org, the Airtable rows that
 * entities.json marks on_display) and CEB expenditure of one year, by
 * organization. Three lenses on the same CEB expenditure: by type of the
 * chart, by Goal, by function. Each lens is one dataset of one year; a
 * lens never adds another dataset. What has no CEB amount is not sized and
 * is listed as such. Build time only. */

const read = <T>(file: string): T =>
  JSON.parse(
    readFileSync(path.join(process.cwd(), "public", "data", file), "utf8"),
  ) as T;

/** CEB lines that hold many chart entities (they report as one line). */
const AGGREGATE_TYPE: Record<string, SystemTypeId> = {
  "UN Secretariat": "secretariat",
  "Peacekeeping Operations": "peace-operations",
};

/** The chart row as the mini-map needs it (entities.json stores
 * is_ceb_member as "TRUE"/"FALSE" strings or booleans). */
function chartRow(entity: Entity): MiniMapEntityInput {
  const ceb = (entity as { is_ceb_member?: unknown }).is_ceb_member;
  return {
    entity: entity.entity,
    entity_long: entity.entity_long,
    category: entity.category ?? null,
    un_principal_organ:
      (entity.un_principal_organ as string | string[] | null) ?? null,
    is_ceb_member: ceb === true || ceb === "TRUE",
  };
}

export type ChartTypeMoney = {
  id: SystemTypeId;
  /** Sum of the CEB lines of this type; null = no CEB line (not sized). */
  amount: number | null;
  /** Chart entities of this type that have no own CEB line. */
  unsized: { code: string; name: string }[];
  /** Why those are not sized (one sentence). */
  unsizedNote: string;
};

export function moneyMapSystem() {
  const year = manifest.entitySpending.default;
  const spending = read<BudgetEntry[]>(`entity-spending-${year}.json`);
  const entities = read<Entity[]>("entities.json");
  const byCode = new Map(entities.map((row) => [row.entity, row]));
  const onChart = entities.filter(
    (row) => (row as { on_display?: unknown }).on_display === "True",
  );
  const miniMap = buildMiniMap(onChart.map(chartRow), "type");
  if (miniMap.total !== onChart.length)
    throw new Error("Mini-map lost chart rows");

  const nameOf = (code: string) => byCode.get(code)?.entity_long || code;
  const total = spending.reduce((sum, row) => sum + row.amount, 0);

  // ------------------------------------------------ lens 1: chart types
  const lines = spending.map((row) => {
    const entity = byCode.get(row.entity);
    if (!entity && !AGGREGATE_TYPE[row.entity])
      throw new Error(`CEB line ${row.entity} is not in entities.json`);
    const type =
      AGGREGATE_TYPE[row.entity] ?? classify(chartRow(entity as Entity));
    return {
      code: row.entity,
      name: nameOf(row.entity),
      amount: row.amount,
      type,
      onChart:
        (entity as { on_display?: unknown } | undefined)?.on_display ===
        "True",
      aggregate: Boolean(AGGREGATE_TYPE[row.entity]),
    };
  });
  const cebCodes = new Set(lines.map((line) => line.code));
  const types: ChartTypeMoney[] = SYSTEM_TYPES.map((type) => {
    const own = lines.filter((line) => line.type === type.id);
    const group = miniMap.groups.find((item) => item.id === type.id);
    const unsized = (group?.dots ?? [])
      .filter((dot) => !cebCodes.has(dot.code))
      .map((dot) => ({ code: dot.code, name: dot.name }));
    const inAggregate =
      type.id === "secretariat"
        ? "They report to CEB inside the line “UN Secretariat”."
        : type.id === "peace-operations"
          ? "Peacekeeping operations report inside the CEB line “Peacekeeping Operations”, special political missions inside “UN Secretariat”."
          : type.id === "organ-bodies"
            ? "Intergovernmental and expert bodies have no own line in the CEB data; the Secretariat services most of them."
            : "They report no own expenditure line to CEB.";
    return {
      id: type.id,
      amount: own.length
        ? own.reduce((sum, line) => sum + line.amount, 0)
        : null,
      unsized,
      unsizedNote: inAggregate,
    };
  });
  const typeTree: ZNode = {
    key: "",
    label: "UN System by type",
    value: total,
    children: SYSTEM_TYPES.flatMap((type) => {
      const own = lines
        .filter((line) => line.type === type.id)
        .sort((a, b) => b.amount - a.amount);
      if (!own.length) return [];
      return [
        {
          key: type.id,
          label: type.label,
          value: own.reduce((sum, line) => sum + line.amount, 0),
          color: type.color,
          level: "Type",
          children: own.map((line) => ({
            key: line.code,
            label: line.name,
            short: line.code,
            value: line.amount,
            color: type.color,
            level: line.aggregate ? "CEB line (many entities)" : "Organization",
            href: `/system/organizations/#entity=${encodeURIComponent(line.code)}`,
            note: line.aggregate
              ? line.code === "UN Secretariat"
                ? "One CEB line for many entities of the chart. UNHCR and UNRWA report to CEB on their own lines, so this line is smaller than the programme budget map."
                : "One CEB line for many entities of the chart."
              : line.onChart
                ? undefined
                : "Reports to CEB; not shown on systemchart.un.org.",
          })),
        },
      ];
    }),
  };

  // ------------------------------------------------ lens 2: Goals
  const goalsYear = manifest.sdgExpenses.default;
  const goals =
    read<
      Record<string, { total: number; entities: Record<string, number> }>
    >(`sdg-expenses-${goalsYear}.json`);
  const negative: { label: string; amount: number }[] = [];
  const orgCells = (
    amounts: Record<string, number>,
    color: string,
    parent: string,
  ): ZNode[] =>
    Object.entries(amounts)
      .filter(([code, amount]) => {
        if (amount > 0) return true;
        if (amount < 0)
          negative.push({ label: `${parent}: ${code}`, amount });
        return false;
      })
      .sort((a, b) => b[1] - a[1])
      .map(([code, amount]) => ({
        key: code,
        label: nameOf(code),
        short: code,
        value: amount,
        color,
        level: "Organization",
        href: `/system/organizations/#entity=${encodeURIComponent(code)}`,
      }));
  const goalNodes: ZNode[] = Array.from({ length: 17 }, (_, index) => {
    const number = index + 1;
    const row = goals[String(number)];
    if (!row) throw new Error(`Goal ${number} missing in sdg-expenses`);
    const label = `Goal ${number}`;
    return {
      key: String(number),
      label: `${label}: ${goalShortNames[number]}`,
      short: `${number} · ${goalShortNames[number]}`,
      value: row.total,
      color: goalColors[number],
      level: "Goal",
      href: `/system/goals/#sdg=${number}`,
      children: orgCells(row.entities, goalColors[number], label),
    };
  });
  const nonSdg = goals.non_sdg;
  const notSpecified = goals.sdg_not_specified;
  if (!nonSdg || !notSpecified)
    throw new Error("sdg-expenses lacks the non-SDG rows");
  const goalTree: ZNode = {
    key: "",
    label: "UN System by Goal",
    value: 0,
    children: [
      ...goalNodes,
      {
        key: "none",
        label: "No Goal (reported as non-SDG)",
        short: "No Goal",
        value: nonSdg.total,
        color: goalColors[0],
        level: "Goal",
        children: orgCells(nonSdg.entities, goalColors[0], "No Goal"),
      },
    ].sort((a, b) => b.value - a.value),
  };
  goalTree.value = goalTree.children!.reduce((sum, node) => sum + node.value, 0);

  // ------------------------------------------------ lens 3: functions
  const functionData = read<FunctionExpenses>("function-expenses.json");
  const functionYear = functionData.data.find((row) => row.year === year);
  if (!functionYear) throw new Error(`No function expenditure for ${year}`);
  const functionNodes: ZNode[] = UN_FUNCTIONS.flatMap((fn) => {
    const amount = functionYear.functions[fn.key] ?? 0;
    if (amount <= 0) return [];
    const byOrg: Record<string, number> = {};
    for (const [code, row] of Object.entries(functionYear.entities))
      if (row[fn.key]) byOrg[code] = row[fn.key]!;
    return [
      {
        key: fn.key,
        label: functionLabel(fn.key),
        value: amount,
        color: fn.color,
        level: "Function",
        description: fn.description,
        href: `/system/functions/#function=${fn.key}`,
        children: orgCells(byOrg, fn.color, functionLabel(fn.key)),
      },
    ];
  }).sort((a, b) => b.value - a.value);
  const functionTree: ZNode = {
    key: "",
    label: "UN System by function",
    value: functionNodes.reduce((sum, node) => sum + node.value, 0),
    children: functionNodes,
  };

  // ------------------------------------------------ the counts and the
  // differences between the lenses (one line each on the home)
  const sizedOnChart = onChart.filter((row) => cebCodes.has(row.entity)).length;
  const aggregateLines = lines.filter((line) => line.aggregate).length;
  const offChartLines = lines.filter((line) => !line.aggregate && !line.onChart);
  if (sizedOnChart + aggregateLines + offChartLines.length !== lines.length)
    throw new Error("CEB lines: on chart + aggregate + off chart != all lines");
  const peaceType = types.find((type) => type.id === "peace-operations")?.amount ?? 0;
  const peaceFunction = functionYear.functions.peace ?? null;
  if (peaceFunction === null)
    throw new Error(`No function "peace" in function-expenses ${year}`);

  return {
    year,
    goalsYear,
    total,
    lineCounts: {
      sizedOnChart,
      aggregate: aggregateLines,
      offChart: offChartLines.map((line) => line.code),
    },
    peace: { chart: peaceType, functions: peaceFunction },
    secretariatLine:
      lines.find((line) => line.code === "UN Secretariat")?.amount ?? null,
    organizations: spending.length,
    chartEntities: onChart.length,
    miniMap,
    types,
    typeTree,
    goalTree,
    functionTree,
    /** Amounts that a treemap cannot draw (negative adjustments). */
    notDrawn: {
      goalNotSpecified: notSpecified.total,
      negative,
    },
    functionTotal: functionYear.total,
  };
}

export type MoneyMapSystem = ReturnType<typeof moneyMapSystem>;
