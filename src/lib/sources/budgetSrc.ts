/**
 * Sources overlay adapter for Open's document citations (BudgetNodeSource).
 * Signed operands become parts; references without an operand stay evidence.
 * Everything here runs only inside an aggregate builder, that is, only in
 * the overlay with ?sources=1.
 */
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import { sourcePages, sourcePageUrl } from "@/lib/sourceReferences";
import type {
  Aggregate,
  SourcePart,
  SourceReference,
  StatedTotal,
} from "@/lib/sources/parts";
import type { BudgetMetricKey, BudgetNode, BudgetNodeSource } from "@/types";

/** "A/81/6 (Sect. 1) PDF p. 12 · (2) Other assessed · Subtotal, 2 · 2025 expenditure" */
export function budgetSourceFrom(source: BudgetNodeSource): string {
  const pages = sourcePages(source);
  return [
    pages.length
      ? `${source.symbol} PDF p. ${pages.join(", ")}`
      : `${source.symbol} (no PDF page)`,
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

/** Short one-line source for a list of citations. */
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

/** Operands as parts (CHF at the node's budget rate when `chf` is given). */
function operandParts(
  references: readonly BudgetNodeSource[],
  currency: "USD" | "CHF",
  chf?: BudgetNode["chf"],
) {
  const parts: SourcePart[] = [];
  const evidence: SourceReference[] = [];
  for (const source of references) {
    const operand = source.operand;
    if (operand?.currency === currency) {
      parts.push({ ...toReference(source), value: operand.amount });
    } else if (
      operand?.currency === "CHF" &&
      currency === "USD" &&
      chf?.amount
    ) {
      parts.push({
        ...toReference(source),
        value: operand.amount * (chf.usdEquivalent / chf.amount),
        note: `CHF ${operand.amount.toLocaleString("en-US")} at CHF ${chf.chfPerUsd} per USD (${chf.rateSource.symbol})`,
      });
    } else evidence.push(toReference(source));
  }
  return { parts, evidence };
}

/** A figure with operands is checked against the exported amount; one without is only cited. */
function stated(
  parts: readonly SourcePart[],
  value: number,
  from: string,
): StatedTotal | undefined {
  return parts.length ? { value, from } : undefined;
}

/** SourceCalculation: the exported amount and its cited operands in `currency`. */
export function budgetCalculationAggregate(
  references: readonly BudgetNodeSource[],
  amount: number,
  label: string,
  currency: "USD" | "CHF" = "USD",
): Aggregate {
  const { parts, evidence } = operandParts(references, currency);
  return {
    label,
    total: amount,
    unit: currency,
    parts,
    references: evidence,
    from: budgetReferencesFrom(references),
    stated: stated(parts, amount, "amount in the budget export"),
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
 * A budget node as an aggregate of its cited operands, checked against the
 * node's exported amount. CHF operands become budget-rate USD equivalents.
 * Without operands, the node's children (if given), plus any eliminations
 * and rounding the export states, are the parts.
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
  const references = collectBudgetNodeSources(node, metric);
  const { parts, evidence } = operandParts(references, "USD", node.chf);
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
    references: evidence,
    note,
    from: budgetReferencesFrom(references),
    stated: stated(parts, total, `node ${node.id} amount in the budget export`),
  };
}

/**
 * One funding-source figure of a budget node: its cited operands, with the
 * node's CHF amount as a budget-rate USD part, against the exported value.
 */
export function budgetFundingAggregate(
  node: BudgetNode,
  funding: string,
  references: readonly BudgetNodeSource[],
  amount: number,
): Aggregate {
  const { parts, evidence } = operandParts(references, "USD", node.chf);
  return {
    label: `${node.code ? `${node.code} · ` : ""}${node.label} · ${funding}`,
    total: amount,
    unit: "USD",
    parts,
    references: evidence,
    from: budgetReferencesFrom(references),
    stated: stated(
      parts,
      amount,
      `node ${node.id} values.${funding} in the budget export`,
    ),
  };
}

/**
 * A shown total as the sum of listed rows, each with its own citations.
 * Pass `statedTotal` only when a source states the total independently.
 */
export function budgetRowsAggregate(
  label: string,
  total: number,
  rows: readonly {
    label: string;
    amount: number;
    references: readonly BudgetNodeSource[];
  }[],
  statedTotal?: StatedTotal,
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
    stated: statedTotal,
  };
}
