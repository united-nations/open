/**
 * "Entities with separate budgets" on the Programme budget page.
 *
 * UN-Women (section 17), UNHCR (section 25) and UNRWA (section 26) get a
 * regular-budget grant, so they are budget sections. The budget report also
 * prints their extrabudgetary expenditure, which is most of the report's XB
 * total (2024: 6.27bn of 9.24bn). Their own accounts and budgets cover that
 * money, so a reader can leave it out. The regular-budget grants stay.
 *
 * Pure functions; `withoutSeparateBudgets` returns a new data object.
 */
import type {
  BudgetData,
  BudgetFundingSource,
  BudgetNode,
  BudgetNodeBreakdown,
} from "@/types";

/** Budget section code → the entity with its own budget. */
export const SEPARATE_BUDGET_SECTIONS: Readonly<Record<string, string>> = {
  "17": "UN-Women",
  "25": "UNHCR",
  "26": "UNRWA",
};

/** URL key (round-1 plan C8). The default, Include, writes no key. */
export const SEPARATE_PARAM = "separate";
export type SeparateBudgets = "include" | "exclude";

export function separateFromSearch(search: string): SeparateBudgets {
  return new URLSearchParams(search).get(SEPARATE_PARAM) === "exclude"
    ? "exclude"
    : "include";
}

/** Returns href with the key set or removed; keeps every other key and the hash. */
export function withSeparate(href: string, value: SeparateBudgets): string {
  const url = new URL(href, "http://x");
  if (value === "exclude") url.searchParams.set(SEPARATE_PARAM, "exclude");
  else url.searchParams.delete(SEPARATE_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

const XB: BudgetFundingSource = "extrabudgetary";

function sectionPattern(sections: readonly string[]) {
  return new RegExp(`\\(Sect\\. (?:${sections.join("|")})\\)`);
}

function xbOf(node: BudgetNode): number {
  return node.metricValues?.expenditure?.[XB] ?? node.values?.[XB] ?? 0;
}

function lessChild(
  breakdown: BudgetNodeBreakdown | undefined,
  childAmount: number,
  difference = 0,
): BudgetNodeBreakdown | undefined {
  if (!breakdown || breakdown.childAmount === null) return breakdown;
  return {
    ...breakdown,
    childAmount: breakdown.childAmount - childAmount,
    difference:
      breakdown.difference === null ? null : breakdown.difference - difference,
  };
}

function withoutKey<T extends object>(
  record: T | undefined,
  key: string,
): T | undefined {
  if (!record || !(key in record)) return record;
  const copy = { ...record } as Record<string, unknown>;
  delete copy[key];
  return copy as T;
}

/** A node inside an excluded section: its XB goes, everything else stays. */
function dropXb(node: BudgetNode): BudgetNode {
  const xb = xbOf(node);
  const own = node.breakdowns?.[XB];
  const breakdowns = node.breakdowns && {
    ...withoutKey(node.breakdowns, XB),
    selected_funding_sources: lessChild(
      node.breakdowns.selected_funding_sources,
      own?.childAmount ?? 0,
      own?.difference ?? 0,
    ),
  };
  return {
    ...node,
    amount: node.amount - xb,
    allSourcesAmount:
      node.allSourcesAmount === undefined
        ? undefined
        : node.allSourcesAmount - xb,
    fundingBreakdownTotal:
      node.fundingBreakdownTotal === undefined
        ? undefined
        : node.fundingBreakdownTotal - xb,
    metricAmounts: node.metricAmounts && {
      ...node.metricAmounts,
      ...(node.metricAmounts.expenditure !== undefined && {
        expenditure: node.metricAmounts.expenditure - xb,
      }),
    },
    values: withoutKey(node.values, XB),
    metricValues:
      node.metricValues &&
      Object.fromEntries(
        Object.entries(node.metricValues).map(([metric, values]) => [
          metric,
          withoutKey(values, XB),
        ]),
      ),
    metricSources:
      node.metricSources &&
      Object.fromEntries(
        Object.entries(node.metricSources).map(([metric, sources]) => [
          metric,
          withoutKey(sources, XB),
        ]),
      ),
    sources: withoutKey(node.sources, XB),
    breakdowns,
    // The CHF block belongs to XB amounts; keep it only with XB.
    chf: undefined,
  };
}

/** An ancestor of an excluded section: less the removed XB. */
function lessXb(
  node: BudgetNode,
  removed: number,
  pattern: RegExp,
): BudgetNode {
  const minus = (value: number | undefined) =>
    value === undefined ? undefined : value - removed;
  const values = (record?: Partial<Record<BudgetFundingSource, number>>) =>
    record && record[XB] !== undefined
      ? { ...record, [XB]: record[XB] - removed }
      : record;
  return {
    ...node,
    amount: node.amount - removed,
    allSourcesAmount: minus(node.allSourcesAmount),
    fundingBreakdownTotal: minus(node.fundingBreakdownTotal),
    metricAmounts: node.metricAmounts && {
      ...node.metricAmounts,
      ...(node.metricAmounts.expenditure !== undefined && {
        expenditure: node.metricAmounts.expenditure - removed,
      }),
    },
    values: values(node.values),
    metricValues: node.metricValues && {
      ...node.metricValues,
      expenditure: values(node.metricValues.expenditure),
    },
    metricSources: node.metricSources && {
      ...node.metricSources,
      expenditure: node.metricSources.expenditure && {
        ...node.metricSources.expenditure,
        ...(node.metricSources.expenditure[XB] && {
          [XB]: node.metricSources.expenditure[XB].filter(
            (source) => !pattern.test(source.symbol),
          ),
        }),
      },
    },
    breakdowns: node.breakdowns && {
      ...node.breakdowns,
      [XB]: lessChild(node.breakdowns[XB], removed),
      selected_funding_sources: lessChild(
        node.breakdowns.selected_funding_sources,
        removed,
      ),
    },
  };
}

/**
 * The programme-budget data without the extrabudgetary expenditure of the
 * entities with separate budgets. Parts, sections and the whole lose the same
 * amount, so every total still adds up.
 */
export function withoutSeparateBudgets(
  data: BudgetData,
  sections: readonly string[] = Object.keys(SEPARATE_BUDGET_SECTIONS),
): BudgetData {
  const children = new Map<string, BudgetNode[]>();
  for (const node of data.nodes) {
    if (node.parentId === null) continue;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const inside = new Set<string>();
  const removedFrom = new Map<string, number>();
  for (const section of data.nodes) {
    if (section.tier !== "section" || !sections.includes(section.code ?? ""))
      continue;
    const stack = [section];
    while (stack.length) {
      const node = stack.pop()!;
      inside.add(node.id);
      stack.push(...(children.get(node.id) ?? []));
    }
    const removed = xbOf(section);
    for (
      let parent = section.parentId ? byId.get(section.parentId) : undefined;
      parent;
      parent = parent.parentId ? byId.get(parent.parentId) : undefined
    ) {
      removedFrom.set(parent.id, (removedFrom.get(parent.id) ?? 0) + removed);
    }
  }
  if (!inside.size) return data;
  const pattern = sectionPattern(sections);
  return {
    ...data,
    nodes: data.nodes.map((node) =>
      inside.has(node.id)
        ? dropXb(node)
        : removedFrom.has(node.id)
          ? lessXb(node, removedFrom.get(node.id)!, pattern)
          : node,
    ),
  };
}
