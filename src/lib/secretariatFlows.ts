import { fundingSources } from "@un-eosg/ui/funding-sources";
import type {
  SankeyGraph,
  SankeyNode,
  SankeySelection,
} from "@un-eosg/ui/sankey";
import type { SecretariatOverviewData } from "@/types";
import { entityShortName } from "./entities";
import { priorityAreaColor } from "./secretariatGroupings";

export interface SecretariatRecord {
  id: string;
  year: number;
  financial_year: string;
  original_code: string;
  code: string;
  entity_id: string | null;
  name: string;
  group: string;
  group_basis: string;
  priority_area: string;
  funding_source: "regular_budget" | "other_assessed" | "extrabudgetary";
  source_type: string;
  reference: string;
  note: string;
  amount: number;
  amount_exact: string;
  budgetary_spm: boolean | null;
  spm_evidence: string[];
  budgetary_spm_status: string;
  budget_reporting_identity: {
    id: string;
    name: string;
    edition: number;
    reportingYear: number;
    qualification: string;
  } | null;
  arrangement: {
    id: string;
    family: string;
    label: string;
    subtype: string;
    evidence: string;
    fund_codes?: string[];
  };
}
export const sumRecords = (rows: SecretariatRecord[]) =>
  rows.reduce((sum, row) => sum + row.amount, 0);
export const positiveRecords = (rows: SecretariatRecord[]) =>
  rows.reduce((sum, row) => sum + Math.max(0, row.amount), 0);
export const edgeKey = (source: string, target: string) =>
  JSON.stringify([source, target]);

export type SecretariatFlowDimension =
  | "mechanism"
  | "category"
  | "entity"
  | "priority";
export const SECRETARIAT_FLOW_DIMENSIONS = {
  mechanism: {
    column: 0,
    label: "Funding mechanism",
    heading: "Funding mechanisms",
  },
  category: {
    column: 1,
    label: "Entity category",
    heading: "Entity categories",
  },
  entity: { column: 1, label: "Entity", heading: "Entities" },
  priority: { column: 2, label: "Priority area", heading: "Priority areas" },
} as const;
export interface SecretariatFlowChoices {
  funding: "mechanism" | "none";
  entity: "category" | "entity" | "none";
  priority: "priority" | "none";
}

export function secretariatFlowDimensions(choices: SecretariatFlowChoices) {
  return [choices.funding, choices.entity, choices.priority].filter(
    (dimension): dimension is SecretariatFlowDimension => dimension !== "none",
  );
}

function assembleFlows(
  rows: SecretariatRecord[],
  paths: SankeyNode[][],
  rankByAmount = false,
) {
  const nodes = new Map<string, SankeyNode>();
  const nodeRows = new Map<string, SecretariatRecord[]>();
  const edgeRows = new Map<string, SecretariatRecord[]>();
  const add = (
    map: Map<string, SecretariatRecord[]>,
    key: string,
    row: SecretariatRecord,
  ) => {
    const members = map.get(key) ?? [];
    members.push(row);
    map.set(key, members);
  };
  paths.forEach((path, index) => {
    const row = rows[index];
    path.forEach((node, column) => {
      nodes.set(node.id, node);
      add(nodeRows, node.id, row);
      if (column > 0) add(edgeRows, edgeKey(path[column - 1].id, node.id), row);
    });
  });
  if (rankByAmount) {
    for (const column of new Set(
      paths.flatMap((path) => path.map((node) => node.column)),
    )) {
      [...nodes.values()]
        .filter((node) => node.column === column)
        .sort(
          (a, b) =>
            Number(!!a.isAggregate) - Number(!!b.isAggregate) ||
            sumRecords(nodeRows.get(b.id) ?? []) -
              sumRecords(nodeRows.get(a.id) ?? []) ||
            a.label.localeCompare(b.label),
        )
        .forEach((node, order) => {
          node.order = order;
        });
    }
  }
  const graph: SankeyGraph = {
    nodes: [...nodes.values()],
    links: [...edgeRows].map(([key, members]) => {
      const [source, target] = JSON.parse(key) as [string, string];
      return {
        source,
        target,
        color: source.startsWith("source:")
          ? nodes.get(source)!.color
          : undefined,
        value: sumRecords(members),
        positiveValue: positiveRecords(members),
      };
    }),
  };
  return { graph, nodeRows, edgeRows, rows };
}

function dimensionNode(
  data: SecretariatOverviewData,
  row: SecretariatRecord,
  dimension: SecretariatFlowDimension,
  column: number,
): SankeyNode {
  const category = data.meta.groups[row.group as keyof typeof data.meta.groups];
  switch (dimension) {
    case "mechanism": {
      const source = fundingSources[row.funding_source];
      return {
        id: "source:" + row.funding_source,
        column,
        label: source.label,
        color: source.color,
      };
    }
    case "category":
      return {
        id: "group:" + row.group,
        column,
        label: category.label,
        color: category.color,
        order: category.order,
      };
    case "entity":
      return {
        id: "entity:" + row.code,
        column,
        label: entityShortName(row.code),
        fullLabel: row.name,
        color: "var(--color-dusty-gray)",
      };
    case "priority":
      return {
        id: "priority:" + row.priority_area,
        column,
        label: row.priority_area,
        color: priorityAreaColor(row.priority_area),
        order: data.meta.priorities.indexOf(row.priority_area),
      };
  }
}

export type SecretariatFlowModel = ReturnType<typeof assembleFlows>;

/** Direct funding-source to priority-area flows, preserving signed source records. */
export function buildSecretariatFundingFlows(
  data: SecretariatOverviewData,
  rows: SecretariatRecord[] = data.records,
): SecretariatFlowModel {
  return assembleFlows(
    rows,
    rows.map((row) => [
      dimensionNode(data, row, "mechanism", 0),
      dimensionNode(data, row, "priority", 1),
    ]),
    true,
  );
}

/** Re-group the same ledger occurrences; omitted dimensions imply no allocation. */
export function buildSecretariatColumnFlows(
  data: SecretariatOverviewData,
  choices: SecretariatFlowChoices,
  limit = 12,
  rows: SecretariatRecord[] = data.records,
): SecretariatFlowModel {
  const slots = [choices.funding, choices.entity, choices.priority];
  const dimensions = secretariatFlowDimensions(choices);
  if (dimensions.length < 2)
    throw new Error("Select at least two flow dimensions");
  const paths = rows.map((row) =>
    dimensions.map((dimension) =>
      dimensionNode(data, row, dimension, slots.indexOf(dimension)),
    ),
  );
  dimensions.forEach((dimension, index) => {
    const column = slots.indexOf(dimension);
    if (!Number.isFinite(limit) || dimension !== "entity") return;
    const totals = new Map<string, number>();
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const id = paths[rowIndex][index].id;
      totals.set(id, (totals.get(id) ?? 0) + Math.abs(rows[rowIndex].amount));
    }
    const tail = new Set(
      [...totals]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(limit)
        .map(([id]) => id),
    );
    if (!tail.size) return;
    for (const path of paths) {
      if (tail.has(path[index].id))
        path[index] = {
          id: dimension + ":remaining",
          column,
          label: `${tail.size} other entities`,
          color: "var(--color-dusty-gray)",
          isAggregate: true,
        };
    }
  });
  return assembleFlows(rows, paths, true);
}

export function selectionRows(
  model: SecretariatFlowModel,
  selection: SankeySelection,
  within?: SankeySelection,
): SecretariatRecord[] {
  const members =
    (selection.kind === "node"
      ? model.nodeRows.get(selection.id)
      : model.edgeRows.get(edgeKey(selection.source, selection.target))) ?? [];
  if (!within) return members;
  const ids = new Set(selectionRows(model, within).map((r) => r.id));
  return members.filter((r) => ids.has(r.id));
}
export function selectedLinkValue(
  model: SecretariatFlowModel,
  selection: SankeySelection,
  source: string,
  target: string,
) {
  const ids = new Set(selectionRows(model, selection).map((r) => r.id));
  return positiveRecords(
    (model.edgeRows.get(edgeKey(source, target)) ?? []).filter((r) =>
      ids.has(r.id),
    ),
  );
}
