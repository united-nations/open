import { formatCurrency } from "@un-eosg/ui/format-budget";
import type {
  BudgetNode,
  BudgetFundingSource,
  BudgetChfConversion,
} from "@/types";
import { formatBudget } from "@/lib/entities";
import { BUDGET_FUNDING_SOURCES } from "@/lib/budgetGroupings";
import {
  PRINTED_NIL_LABEL,
  isPrintedNilFunding,
  isPrintedNilNode,
} from "@/lib/budgetDisclosures";

/** Retain printed zeros and signed adjustments; an absent field is unavailable. */
export function budgetFundingEntries(node: BudgetNode) {
  return BUDGET_FUNDING_SOURCES.flatMap((source) => {
    const amount = node.values?.[source];
    return typeof amount === "number" ? ([[source, amount]] as const) : [];
  });
}

export function budgetFundingPoint(year: number, node?: BudgetNode) {
  return {
    year: String(year),
    regular_budget: node?.values?.regular_budget ?? null,
    other_assessed: node?.values?.other_assessed ?? null,
    extrabudgetary: node?.values?.extrabudgetary ?? null,
  };
}

export function formatChf(amount: number): string {
  return formatCurrency(amount, "CHF");
}

export function formatCurrencyParts(usd: number, chf: number): string {
  if (Math.abs(usd) < 0.005) return formatChf(chf);
  if (chf === 0) return formatBudget(usd);
  return `${formatBudget(usd)} + ${formatChf(chf)}`;
}

/**
 * An amount that is only ITC expenditure printed in CHF: show it in CHF, as
 * printed. Amounts that add it to other money use its USD equivalent.
 */
function onlyChf(node: BudgetNode, usd: number | undefined): boolean {
  return (
    node.chf !== undefined &&
    usd !== undefined &&
    Math.abs(usd - node.chf.usdEquivalent) < 0.005
  );
}

export function formatBudgetNode(node: BudgetNode): string {
  if (node.notPublished) return "Not published";
  if (isPrintedNilNode(node)) return PRINTED_NIL_LABEL;
  return onlyChf(node, node.amount)
    ? formatChf(node.chf!.amount)
    : formatBudget(node.amount);
}

export function formatBudgetFunding(
  node: BudgetNode,
  source: BudgetFundingSource,
): string {
  const usd = node.values?.[source];
  if (isPrintedNilFunding(node, source)) return PRINTED_NIL_LABEL;
  return source === "extrabudgetary" && onlyChf(node, usd)
    ? formatChf(node.chf!.amount)
    : formatBudget(usd ?? 0);
}

export function addChf(
  a: BudgetChfConversion | undefined,
  b: BudgetChfConversion | undefined,
): BudgetChfConversion | undefined {
  if (!b) return a;
  if (!a) return { ...b };
  return {
    ...a,
    amount: a.amount + b.amount,
    usdEquivalent: a.usdEquivalent + b.usdEquivalent,
  };
}
