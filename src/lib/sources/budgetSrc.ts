/**
 * Sources overlay adapter for Open's document citations (BudgetNodeSource).
 * Signed operands become parts; references without an operand stay evidence.
 */
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import { sourcePages, sourcePageUrl } from "@/lib/sourceReferences";
import type {
  Aggregate,
  SourcePart,
  SourceReference,
} from "@/lib/sources/parts";
import type { BudgetMetricKey, BudgetNode, BudgetNodeSource } from "@/types";

/** "A/81/6 (Sect. 1) p. 12 · (2) Other assessed · Subtotal, 2 · 2025 expenditure" */
export function budgetSourceFrom(source: BudgetNodeSource): string {
  const pages = sourcePages(source);
  return [
    pages.length
      ? `${source.symbol} p. ${pages.join(", ")}`
      : `${source.symbol} (no page)`,
    source.tableTitle,
    source.rowLabel,
    source.columnHeader,
  ]
    .filter(Boolean)
    .join(" · ");
}

function budgetSourceUrl(source: BudgetNodeSource): string {
  const [page] = sourcePages(source);
  return page ? sourcePageUrl(source.url, page) : source.url;
}

function budgetSourceLabel(source: BudgetNodeSource): string {
  return (
    [source.budgetItem, source.label].filter(Boolean).join(" · ") ||
    source.rowLabel
  );
}

/** Short one-line source for the element that shows a budget figure. */
export function budgetReferencesFrom(
  references: readonly BudgetNodeSource[],
): string {
  if (!references.length) return "No document citation in the export";
  const symbols = [...new Set(references.map((source) => source.symbol))];
  return references.length === 1
    ? budgetSourceFrom(references[0])
    : `${references.length} citations: ${symbols.slice(0, 3).join(", ")}${symbols.length > 3 ? ", …" : ""}`;
}

function toReference(source: BudgetNodeSource): SourceReference {
  return {
    label: budgetSourceLabel(source),
    from: budgetSourceFrom(source),
    url: budgetSourceUrl(source),
  };
}

/**
 * Parts of a figure that SourceCalculation shows: one part per operand in
 * `currency`. Without operands, the aggregate has no parts and fails the check.
 */
export function budgetCalculationAggregate(
  references: readonly BudgetNodeSource[],
  amount: number,
  label: string,
  currency: "USD" | "CHF" = "USD",
): Aggregate {
  const parts: SourcePart[] = [];
  const evidence: SourceReference[] = [];
  for (const source of references) {
    if (source.operand?.currency === currency) {
      parts.push({
        ...toReference(source),
        value: source.operand.amount,
      });
    } else evidence.push(toReference(source));
  }
  return {
    label,
    total: amount,
    unit: currency,
    parts,
    references: evidence,
  };
}

/** The displayed USD amount of a budget node for a metric. */
export function budgetNodeAmount(
  node: BudgetNode,
  metric: BudgetMetricKey = "expenditure",
): number | undefined {
  return metric === "expenditure" ? node.amount : node.metricAmounts?.[metric];
}

/**
 * A budget node as an aggregate of its cited operands. CHF operands become
 * budget-rate USD equivalents with the node's own published conversion.
 */
export function budgetNodeAggregate(
  node: BudgetNode,
  metric: BudgetMetricKey = "expenditure",
): Aggregate {
  const total = budgetNodeAmount(node, metric);
  if (total == null) {
    throw new Error(`Budget node ${node.id} has no ${metric} amount`);
  }
  const parts: SourcePart[] = [];
  const references: SourceReference[] = [];
  for (const source of collectBudgetNodeSources(node, metric)) {
    const operand = source.operand;
    if (operand?.currency === "USD") {
      parts.push({ ...toReference(source), value: operand.amount });
    } else if (operand?.currency === "CHF" && node.chf?.amount) {
      const rate = node.chf.usdEquivalent / node.chf.amount;
      parts.push({
        ...toReference(source),
        value: operand.amount * rate,
        note: `CHF ${operand.amount.toLocaleString("en-US")} at CHF ${node.chf.chfPerUsd} per USD (${node.chf.rateSource.symbol})`,
      });
    } else references.push(toReference(source));
  }
  return {
    label: `${node.code ? `${node.code} · ` : ""}${node.label} · ${metric}`,
    total,
    unit: "USD",
    parts,
    references,
    note: node.note ?? undefined,
  };
}
