import type { BudgetData } from "@/types";

/**
 * Row labels that the programme-budget release generates for a budget unit
 * standing for a whole section. The budget documents do not print them.
 */
const GENERATED_UNIT_LABELS = new Set([
  "Section-wide allocations",
  "Section-wide/shared allocations",
  "Section programme allocations",
  "Section special-purpose allocations",
]);

/**
 * The programme-budget data with each generated budget-unit label replaced by
 * the printed title of its section. Every reader of the files (page, panels,
 * downloads) goes through this, so no generated label reaches a reader.
 */
export function withPrintedLabels(data: BudgetData): BudgetData {
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  return {
    ...data,
    nodes: data.nodes.map((node) => {
      if (node.tier !== "budget_unit" || !GENERATED_UNIT_LABELS.has(node.label))
        return node;
      const section = node.parentId ? byId.get(node.parentId) : undefined;
      if (section?.tier !== "section")
        throw new Error(`Budget unit ${node.id} has no section above it`);
      return { ...node, label: section.label };
    }),
  };
}
