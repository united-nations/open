/**
 * Sources overlay adapter for Open's document citations (BudgetNodeSource).
 * Signed operands become parts; references without an operand stay evidence.
 */
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import { sourcePages, sourcePageUrl } from "@/lib/sourceReferences";
import { srcAttrs, type SrcAttrs } from "@/lib/sources/attrs";
import {
  partsAttrs,
  type Aggregate,
  type SourcePart,
  type SourceReference,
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
 * Without operands, the node's children (if given) are the parts.
 */
export function budgetNodeAggregate(
  node: BudgetNode,
  metric: BudgetMetricKey = "expenditure",
  children: readonly BudgetNode[] = [],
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
  let note = node.note ?? undefined;
  if (!parts.length && children.length) {
    for (const child of children) {
      const value = budgetNodeAmount(child, metric);
      if (value == null) continue;
      parts.push({
        label: `${child.code ? `${child.code} · ` : ""}${child.label}`,
        value,
        from: `${budgetReferencesFrom(collectBudgetNodeSources(child, metric))} (node ${child.id})`,
      });
    }
    const reconciliation = node.expenseReconciliation;
    if (reconciliation?.eliminations) {
      const [first] = reconciliation.supportingSources;
      parts.push({
        label: "Intersegment eliminations",
        value: reconciliation.eliminations,
        from: first
          ? budgetSourceFrom(first)
          : "expenseReconciliation.eliminations",
        url: first ? budgetSourceUrl(first) : undefined,
      });
    }
    const rounding =
      (reconciliation?.roundingDifference ?? 0) +
      (node.detailRoundingDifference ?? 0);
    if (rounding) {
      parts.push({
        label: "Rounding difference stated in the export",
        value: rounding,
        from: `node ${node.id} · ${reconciliation?.roundingDifference ? "expenseReconciliation.roundingDifference" : "detailRoundingDifference"}`,
      });
    }
    note = ["Parts: the child items of this node.", note]
      .filter(Boolean)
      .join(" ");
  }
  return {
    label: `${node.code ? `${node.code} · ` : ""}${node.label} · ${metric}`,
    total,
    unit: "USD",
    parts,
    references,
    note,
  };
}

/**
 * One funding-source figure of a budget node (BudgetSidebar): its cited
 * operands, with the node's CHF amount as a budget-rate USD part.
 */
export function budgetFundingAggregate(
  node: BudgetNode,
  funding: string,
  references: readonly BudgetNodeSource[],
  amount: number,
): Aggregate {
  const parts: SourcePart[] = [];
  const evidence: SourceReference[] = [];
  for (const source of references) {
    const operand = source.operand;
    if (operand?.currency === "USD") {
      parts.push({ ...toReference(source), value: operand.amount });
    } else if (operand?.currency === "CHF" && node.chf?.amount) {
      parts.push({
        ...toReference(source),
        value: operand.amount * (node.chf.usdEquivalent / node.chf.amount),
        note: `CHF ${operand.amount.toLocaleString("en-US")} at CHF ${node.chf.chfPerUsd} per USD (${node.chf.rateSource.symbol})`,
      });
    } else evidence.push(toReference(source));
  }
  return {
    label: `${node.code ? `${node.code} · ` : ""}${node.label} · ${funding}`,
    total: amount,
    unit: "USD",
    parts,
    references: evidence,
  };
}

/**
 * Attributes for a shown budget figure: an aggregate when it has parts
 * (operands, or children), else a plain citation of its references.
 */
export function budgetFigureAttrs(
  id: string,
  references: readonly BudgetNodeSource[],
  hasChildren: boolean,
  build: () => Aggregate,
): SrcAttrs {
  const from = budgetReferencesFrom(references);
  return hasChildren || references.some((source) => source.operand)
    ? partsAttrs(id, from, build)
    : srcAttrs("data", from);
}

/** A shown total as the sum of listed rows, each with its own citations. */
export function budgetRowsAggregate(
  label: string,
  total: number,
  rows: readonly {
    label: string;
    amount: number;
    references: readonly BudgetNodeSource[];
  }[],
): Aggregate {
  return {
    label,
    total,
    unit: "USD",
    parts: rows.map((row) => {
      const [first] = row.references;
      return {
        label: row.label,
        value: row.amount,
        from: budgetReferencesFrom(row.references),
        url: first ? budgetSourceUrl(first) : undefined,
      };
    }),
  };
}
