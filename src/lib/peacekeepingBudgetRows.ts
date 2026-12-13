import type { BudgetData, BudgetNode } from "@/types";

/**
 * The rows of the peacekeeping budget view: one for each mission total, and
 * one for each separately published account (support account, UNSOH, …). An
 * account replaces the mission node with the same code, so no amount counts
 * twice. Shared by the page and the data downloads.
 */
export function peacekeepingBudgetRowNodes(data: BudgetData) {
  const accounts = data.peacekeepingSupplement?.accounts ?? [];
  const supplementalCodes = new Set(accounts.map(({ code }) => code));
  const missions = data.nodes.filter(
    (node) =>
      node.tier === "mission" &&
      node.costClass === "total" &&
      !supplementalCodes.has(peacekeepingMissionCode(node)),
  );
  return { missions, accounts };
}

export function peacekeepingMissionCode(node: BudgetNode): string {
  return node.code ?? node.mission ?? node.id;
}

export function peacekeepingMetricLabel(data: BudgetData): string {
  return data.meta.measure === "appropriation"
    ? "Approved budget"
    : data.meta.measure === "proposed"
      ? "Proposed budget"
      : "Expenditure";
}
