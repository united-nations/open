import type { FlowGraph, FlowNode } from "./systemFlowLayout";

export type FundingDimension = "contributor" | "category" | "instrument";
export type OrganizationDimension = "organization" | "category";
export type SpendingDimension = "region" | "country" | "function" | "goal";
export interface FlowSpendingData {
  meta: { years: number[]; sourceUrls: unknown };
  data: {
    year: number;
    availability?: { total: boolean; geography: boolean; goals: boolean };
    entities: Record<
      string,
      {
        total: number | null;
        geography: {
          key: string;
          label: string;
          region: string;
          kind: string;
          amount: number;
        }[];
        goals: {
          key: string;
          label: string;
          amount: number;
          financialInformationTypes?: Record<string, number>;
        }[];
        geographyDifference: number | null;
        goalsDifference: number | null;
        /** Locations label when the geography includes other organizations. */
        geographyScope?: { label: string; includes: string[] };
        /** The organization whose geography includes this one in the year. */
        geographyIncludedIn?: string;
      }
    >;
  }[];
}
export interface SystemFlowInput {
  countries?: Record<string, string>;
  revenueAvailable?: boolean;
  revenue: Record<string, { total: number; by_type: Record<string, number> }>;
  contributors: Record<
    string,
    {
      is_other?: boolean;
      record_kind?:
        | "reported_named"
        | "reported_aggregate"
        | "calculated_balance";
      categoryContributions?: Record<
        string,
        Record<string, Record<string, number>>
      >;
      group: "Government" | "Non-Government" | "Unattributed";
      contributions: Record<string, Record<string, number>>;
    }
  >;
  spending: FlowSpendingData["data"][number];
  functions: Record<string, Partial<Record<string, number>>>;
  entities: Record<
    string,
    {
      label: string;
      category: string;
      /** Display name of the category, as in the treemaps. */
      categoryLabel?: string;
      color: string;
    }
  >;
}
export interface FlowChoices {
  funding: FundingDimension;
  organization: OrganizationDimension;
  spending: SpendingDimension;
  limit: number;
}
export function buildSystemFlows(
  input: SystemFlowInput,
  choices: FlowChoices,
  describe: (
    column: 0 | 2,
    key: string,
  ) => { label: string; color: string; order?: number; fullLabel?: string },
): FlowGraph {
  const nodes = new Map<string, FlowNode>();
  const amounts = new Map<
    string,
    { source: string; target: string; value: number }
  >();
  const addNode = (node: FlowNode) => {
    nodes.set(node.id, node);
    return node.id;
  };
  const add = (source: string, target: string, value: number) => {
    if (!Number.isFinite(value)) throw new Error("Invalid flow amount");
    if (Math.abs(value) < 0.005) return;
    const key = JSON.stringify([source, target]);
    const previous = amounts.get(key);
    amounts.set(key, { source, target, value: (previous?.value ?? 0) + value });
  };
  const entityKeys = new Set([
    ...Object.keys(input.revenue),
    ...Object.keys(input.spending.entities),
    ...Object.values(input.contributors).flatMap((item) =>
      Object.keys(item.contributions),
    ),
  ]);
  // Where the CEB geography of one organization includes another (UN
  // Secretariat incl. UN-Habitat or peacekeeping), the location views show
  // both as one organization node with the Locations label, so the totals
  // compare. Category views keep every organization in its own category, so
  // category totals do not depend on the expenditure dimension; the owner's
  // category notes the included organizations of other categories.
  const geographic =
    choices.spending === "region" || choices.spending === "country";
  const category = choices.organization === "category";
  const metadataOf = (key: string) =>
    input.entities[key] ?? {
      label: key,
      category: "Uncategorized",
      color: "#6b7280",
    };
  const categoryNote = (name: string) => {
    if (!geographic) return undefined;
    const notes = Object.entries(input.spending.entities)
      .filter(
        ([owner, item]) =>
          item.geographyScope && metadataOf(owner).category === name,
      )
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([owner, item]) => {
        const other = item.geographyScope!.includes.filter(
          (included) => metadataOf(included).category !== name,
        );
        return other.length
          ? [
              `The CEB location data for this year report ${other.join(" and ")} within ${owner}. Those locations are shown in this category against the total of ${owner} only; the total of ${other.join(" and ")} stays in its own category as a breakdown / total difference.`,
            ]
          : [];
      });
    return notes.length ? notes.join(" ") : undefined;
  };
  for (const entity of entityKeys) {
    const nodeEntity =
      (geographic &&
        !category &&
        input.spending.entities[entity]?.geographyIncludedIn) ||
      entity;
    const scope =
      geographic && !category
        ? input.spending.entities[nodeEntity]?.geographyScope
        : undefined;
    const metadata = metadataOf(nodeEntity);
    const middle = addNode({
      id: `1:${category ? metadata.category : nodeEntity}`,
      column: 1,
      label: category
        ? (metadata.categoryLabel ?? metadata.category)
        : (scope?.label ?? nodeEntity),
      fullLabel: category
        ? (metadata.categoryLabel ?? metadata.category)
        : (scope?.label ?? metadata.label),
      color: metadata.color,
      category: category ? "Organization category" : metadata.category,
      detail: category ? undefined : { kind: "entity", value: nodeEntity },
      note: category
        ? categoryNote(metadata.category)
        : scope
          ? `The CEB location data for this year report ${scope.includes.join(" and ")} within ${nodeEntity}, so they are shown together.`
          : input.spending.entities[nodeEntity]?.total == null &&
              ((input.spending.entities[nodeEntity]?.geography.length ?? 0) >
                0 ||
                (input.spending.entities[nodeEntity]?.goals.length ?? 0) > 0)
            ? "This source provides a partial expenditure breakdown without a matching organization total for this year."
            : undefined,
    });
    let funding = 0;
    const addFunding = (
      key: string,
      value: number,
      contributor?: SystemFlowInput["contributors"][string],
    ) => {
      const source = addNode({
        id: `0:${key}`,
        column: 0,
        ...describe(0, key),
        category:
          choices.funding === "instrument"
            ? "Financing instrument"
            : choices.funding === "category"
              ? "Contributor category"
              : contributor?.group,
        detail:
          choices.funding === "contributor" && contributor
            ? { kind: "donor", value: key }
            : undefined,
        note:
          key === "Revenue from Activities"
            ? "Revenue reported without a contributor, including income from activities. This is not a named contributor."
            : key === "Revenue reconciliation difference"
              ? "Calculated difference between reported revenue and its contributor breakdown."
              : key === "Unattributed"
                ? "Revenue not assigned to a contributor in the available CEB breakdown."
                : choices.funding === "contributor" &&
                    contributor?.record_kind === "calculated_balance"
                  ? "Calculated balance between a reported control total and the available contributor detail."
                  : choices.funding === "contributor" &&
                      contributor?.record_kind === "reported_aggregate"
                    ? "Aggregate explicitly reported by CEB; individual contributors are not identified."
                    : undefined,
      });
      add(source, middle, value);
      funding += value;
    };
    if (choices.funding === "instrument") {
      for (const [instrument, amount] of Object.entries(
        input.revenue[entity]?.by_type ?? {},
      ))
        addFunding(instrument, amount);
    } else {
      for (const [name, item] of Object.entries(input.contributors)) {
        if (choices.funding === "category" && item.categoryContributions) {
          for (const [category, contributions] of Object.entries(
            item.categoryContributions,
          )) {
            const amount = Object.values(contributions[entity] ?? {}).reduce(
              (sum, value) => sum + value,
              0,
            );
            if (amount) addFunding(category, amount, item);
          }
          continue;
        }
        const value = Object.values(item.contributions[entity] ?? {}).reduce(
          (sum, amount) => sum + amount,
          0,
        );
        if (value)
          addFunding(
            choices.funding === "category" ? item.group : name,
            value,
            item,
          );
      }
    }
    if (input.revenueAvailable !== false)
      addFunding(
        "Revenue reconciliation difference",
        (input.revenue[entity]?.total ?? 0) - funding,
      );
    const expense = input.spending.entities[entity];
    let spent = 0;
    const addSpending = (
      key: string,
      label: string,
      value: number,
      country?: string,
    ) => {
      const description = describe(2, key);
      const target = addNode({
        id: `2:${key}`,
        column: 2,
        label: label || description.label,
        fullLabel: description.fullLabel,
        color: description.color,
        category:
          choices.spending === "goal"
            ? "Sustainable Development Goal"
            : choices.spending === "function"
              ? "UN system function"
              : choices.spending === "country"
                ? "Country / area"
                : "Region",
        detail: country
          ? { kind: "country", value: country }
          : choices.spending === "goal" &&
              (/^([1-9]|1[0-7])$/.test(key) ||
                key === "unallocated" ||
                key === "coverage-difference")
            ? {
                kind: "sdg",
                value:
                  key === "unallocated"
                    ? "0"
                    : key === "coverage-difference"
                      ? "-1"
                      : key,
              }
            : choices.spending === "function" &&
                key !== "coverage-difference" &&
                key !== "unavailable"
              ? { kind: "function", value: key }
              : undefined,
        note:
          key === "unavailable"
            ? "This dimension is unavailable for the selected year; the total is retained without an inferred allocation."
            : key === "coverage-difference"
              ? "Calculated reporting difference, not an allocation of expenditure."
              : key === "unallocated"
                ? "CEB-reported Non-SDG expenditure (x00)."
                : undefined,
      });
      add(middle, target, value);
      spent += value;
    };
    if (choices.spending === "function") {
      for (const [key, amount] of Object.entries(input.functions[entity] ?? {}))
        addSpending(key, "", amount ?? 0);
    } else if (choices.spending === "goal") {
      for (const goal of expense?.goals ?? [])
        addSpending(goal.key, goal.label, goal.amount);
    } else {
      for (const location of expense?.geography ?? []) {
        // Country mode retains regional/subregional records as explicitly named nodes.
        const key =
          choices.spending === "region"
            ? location.region ||
              (location.kind === "region"
                ? location.label
                : "Region unspecified")
            : `${location.kind}:${location.key}`;
        const label =
          choices.spending === "region"
            ? key
            : location.kind === "country" || location.kind === "global"
              ? location.label
              : `${location.label} (${location.kind})`;
        addSpending(
          key,
          label,
          location.amount,
          choices.spending === "country" && location.kind === "country"
            ? input.countries?.[location.label.toLowerCase()]
            : undefined,
        );
      }
    }
    if (expense?.total != null)
      addSpending(
        (choices.spending === "goal" &&
          input.spending.availability?.goals === false) ||
          ((choices.spending === "country" || choices.spending === "region") &&
            input.spending.availability?.geography === false)
          ? "unavailable"
          : "coverage-difference",
        choices.spending === "goal" &&
          input.spending.availability?.goals === false
          ? "Goal breakdown unavailable"
          : "Breakdown / total difference",
        (expense?.total ?? 0) - spent,
      );
  }
  const used = new Set(
    [...amounts.values()].flatMap((link) => [link.source, link.target]),
  );
  let graph: FlowGraph = {
    nodes: [...nodes.values()].filter((node) => used.has(node.id)),
    links: [...amounts.values()].filter(
      (link) => Math.abs(link.value) >= 0.005,
    ),
  };
  // Aggregate tails, never discard their amounts. Category dimensions stay complete.
  for (const column of [0, 1, 2] as const) {
    const detailed =
      column === 0
        ? choices.funding === "contributor"
        : column === 1
          ? choices.organization === "organization"
          : choices.spending === "country";
    if (!detailed || !Number.isFinite(choices.limit)) continue;
    const ranked = graph.nodes
      .filter((node) => node.column === column)
      .sort((a, b) => {
        const size = (id: string) =>
          graph.links
            .filter((link) => link.source === id || link.target === id)
            .reduce((sum, link) => sum + Math.abs(link.value), 0);
        return size(b.id) - size(a.id) || a.label.localeCompare(b.label);
      });
    if (ranked.length <= choices.limit) continue;
    const tail = new Set(ranked.slice(choices.limit).map((node) => node.id));
    const id = `${column}:remaining`,
      label = `${tail.size} other ${column === 0 ? "contributors" : column === 1 ? "organizations" : "locations"}`;
    const grouped = new Map<string, FlowGraph["links"][number]>();
    for (const link of graph.links) {
      const source = tail.has(link.source) ? id : link.source,
        target = tail.has(link.target) ? id : link.target;
      const key = JSON.stringify([source, target]);
      grouped.set(key, {
        source,
        target,
        value: (grouped.get(key)?.value ?? 0) + link.value,
      });
    }
    const members = graph.nodes
      .filter((node) => tail.has(node.id))
      .map((node) => {
        const sum = (side: "source" | "target") =>
          graph.links
            .filter((link) => link[side] === node.id)
            .reduce((total, link) => total + link.value, 0);
        return {
          node,
          revenue: sum(column === 0 ? "source" : "target"),
          spending: sum(column === 2 ? "target" : "source"),
        };
      });
    graph = {
      nodes: [
        ...graph.nodes.filter((node) => !tail.has(node.id)),
        {
          id,
          label,
          column,
          color: "#6b7280",
          isAggregate: true,
          members,
          note: `Combines ${tail.size} entries outside the largest ${choices.limit}. These can include named items and source aggregates; no amounts are omitted.`,
        },
      ],
      links: [...grouped.values()],
    };
  }
  return graph;
}
