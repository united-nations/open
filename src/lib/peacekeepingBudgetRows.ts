import type {
  BudgetData,
  BudgetNode,
  PeacekeepingBudgetAccount,
  SecretariatEntitiesData,
  SecretariatMissionLocation,
} from "@/types";

export type PeacekeepingAccountKind = PeacekeepingBudgetAccount["category"];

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

/** The location of a mission or account code (with aliases). */
export function resolvePeacekeepingLocation(
  code: string,
  entities: SecretariatEntitiesData,
): SecretariatMissionLocation | undefined {
  const byCode = new Map(
    entities.locations.map((location) => [location.code, location]),
  );
  if (byCode.has(code)) return byCode.get(code);
  const aliased = entities.aliases[code];
  if (aliased && byCode.has(aliased)) return byCode.get(aliased);
  return undefined;
}

/** Mission, support office, service centre or support account. */
export function peacekeepingAccountKind(
  code: string,
  location: SecretariatMissionLocation | undefined,
): PeacekeepingAccountKind {
  if (location?.budgetCategory === "field_mission") return "pko";
  if (location?.budgetCategory === "support_center") return "support";
  if (location?.budgetCategory === "support_office" || code === "UNSOS")
    return "support_office";
  if (location?.kind === "support") return "support";
  if (code === "RSCE" || code === "UNGSC" || code === "UNLB") {
    return "support";
  }
  return "pko";
}
