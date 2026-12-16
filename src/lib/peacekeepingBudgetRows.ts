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

/**
 * Line items of an account row whose code also has mission nodes in the
 * file (UNMISS 2023/24 approved: the account adds the commitment authority
 * to the mission total). Keyed by the breakdown label of the class.
 * Fails loudly when the items do not add up to the class row.
 */
export function peacekeepingAccountItems(
  data: BudgetData,
  account: PeacekeepingBudgetAccount,
  classLabels: Readonly<Record<string, string>>,
): Map<string, BudgetNode[]> {
  const out = new Map<string, BudgetNode[]>();
  for (const row of account.breakdown) {
    const costClass = Object.keys(classLabels).find(
      (key) => classLabels[key] === row.label,
    );
    if (!costClass) continue;
    const items = data.nodes
      .filter(
        (node) =>
          node.tier === "item" &&
          node.mission === account.code &&
          node.costClass === costClass,
      )
      .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));
    if (!items.length) continue;
    const sum = items.reduce((total, node) => total + node.amount, 0);
    if (Math.abs(sum - row.amount) > 0.5)
      throw new Error(
        `${account.code} ${row.label}: items ${sum} ≠ ${row.amount}`,
      );
    out.set(row.label, items);
  }
  return out;
}

/** Document symbols that the figures of one peacekeeping file cite. */
export function peacekeepingSourceSymbols(data: BudgetData): string[] {
  const { missions, accounts } = peacekeepingBudgetRowNodes(data);
  const symbols = [
    ...missions.map((node) => node.source?.symbol),
    ...accounts.map((account) => account.source.symbol),
  ].filter((symbol): symbol is string => Boolean(symbol));
  return [...new Set(symbols)].sort();
}
