/**
 * The budget-report breakdown of one Secretariat overview entity: the
 * subprogrammes (or components) of its programme-budget unit, from the
 * same-year expenditure file. Only a 1:1 crosswalk match gets rows.
 *
 * Crosswalk: public/data/secretariat-ppb-crosswalk.json
 * (python/32-build_secretariat_ppb_crosswalk.py).
 */
import type { BudgetData, BudgetFundingSource, BudgetNode } from "@/types";

export type CrosswalkEntry =
  | { match: "unit"; unit: string; section: string; basis: string }
  | { match: "shared"; unit: string; section: string }
  | { match: "none"; reason: string };

export interface SecretariatPpbCrosswalk {
  meta: { reasons: Record<string, string> };
  years: Record<
    string,
    {
      ppbFile: string;
      ppbDocument: string | null;
      entities: Record<string, CrosswalkEntry>;
    }
  >;
}

export interface BreakdownRow {
  /** Node ids; two printed rows of one subprogramme (RB and XB) become one. */
  ids: string[];
  code: string | null;
  label: string;
  amount: number;
}

export type BudgetBreakdown =
  | {
      kind: "unit";
      unit: BudgetNode;
      sectionCode: string;
      sectionLabel: string;
      document: string | null;
      rows: BreakdownRow[];
      /** Sum of the selected funding sources of the unit, as printed. */
      total: number;
      /** total minus the rows; the part the unit does not itemize. */
      notItemized: number;
    }
  | { kind: "shared"; sectionCode: string; sectionLabel: string }
  | { kind: "none"; reason: string }
  | { kind: "unavailable" };

export function crosswalkEntry(
  crosswalk: SecretariatPpbCrosswalk,
  year: number,
  code: string,
): CrosswalkEntry | undefined {
  return crosswalk.years[String(year)]?.entities[code];
}

export function selectedAmount(
  node: BudgetNode,
  sources: readonly BudgetFundingSource[],
): number {
  const values = node.metricValues?.expenditure ?? {};
  return sources.reduce((sum, source) => sum + (values[source] ?? 0), 0);
}

function rowKey(node: BudgetNode) {
  return `${node.parentId}|${node.kind}|${node.code}`;
}

function normalizedLabel(label: string) {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * True when two labels with the same parent, kind and code name one row:
 * the same words, also in a different order ("Executive management and
 * direction"), or one label with a printed footnote letter ("managementa").
 * Different components with the same letter (A: "Programme of work" and
 * "Executive direction and management") stay separate rows.
 */
export function sameRowLabel(a: string, b: string): boolean {
  const left = normalizedLabel(a);
  const right = normalizedLabel(b);
  if (left === right) return true;
  const [long, short] =
    left.length > right.length ? [left, right] : [right, left];
  if (long.length === short.length + 1 && long.startsWith(short)) return true;
  const words = (text: string) => text.split(" ").sort().join(" ");
  return words(left) === words(right);
}

/**
 * Rows for a budget unit: each child, with any subprogrammes below it in
 * place of the child itself. Zero rows are left out.
 */
export function breakdownRows(
  nodes: readonly BudgetNode[],
  unitId: string,
  sources: readonly BudgetFundingSource[],
): BreakdownRow[] {
  const children = new Map<string, BudgetNode[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const subprogrammes = (node: BudgetNode): BudgetNode[] =>
    (children.get(node.id) ?? []).flatMap((child) =>
      child.kind === "subprogramme" ? [child] : subprogrammes(child),
    );
  const picked = (children.get(unitId) ?? []).flatMap((child) => {
    const below = subprogrammes(child);
    // Use the subprogrammes only if they cover the child.
    const covered =
      below.length > 0 &&
      Math.abs(
        below.reduce((sum, node) => sum + selectedAmount(node, sources), 0) -
          selectedAmount(child, sources),
      ) < 1;
    return covered ? below : [child];
  });
  const rows: (BreakdownRow & { key: string })[] = [];
  for (const node of picked) {
    const key = node.code ? rowKey(node) : node.id;
    const amount = selectedAmount(node, sources);
    const row = rows.find(
      (candidate) =>
        candidate.key === key && sameRowLabel(candidate.label, node.label),
    );
    if (row) {
      row.ids.push(node.id);
      row.amount += amount;
      if (node.label.length < row.label.length) row.label = node.label;
    } else {
      rows.push({
        key,
        ids: [node.id],
        code: node.code,
        label: node.label,
        amount,
      });
    }
  }
  return rows
    .filter((row) => Math.abs(row.amount) >= 0.5)
    .map(({ ids, code, label, amount }) => ({ ids, code, label, amount }));
}

export function budgetBreakdown(
  crosswalk: SecretariatPpbCrosswalk,
  ppb: BudgetData,
  year: number,
  code: string,
  sources: readonly BudgetFundingSource[],
): BudgetBreakdown {
  const entry = crosswalkEntry(crosswalk, year, code);
  if (!entry) return { kind: "unavailable" };
  if (entry.match === "none") return { kind: "none", reason: entry.reason };
  const byId = new Map(ppb.nodes.map((node) => [node.id, node]));
  const unit = byId.get(entry.unit);
  if (!unit) {
    throw new Error(
      `Crosswalk ${year} ${code}: budget unit ${entry.unit} is not in the programme-budget file`,
    );
  }
  const section = unit.parentId ? byId.get(unit.parentId) : undefined;
  const sectionLabel = section?.label ?? `Section ${entry.section}`;
  if (entry.match === "shared") {
    return { kind: "shared", sectionCode: entry.section, sectionLabel };
  }
  const rows = breakdownRows(ppb.nodes, unit.id, sources);
  const total = selectedAmount(unit, sources);
  return {
    kind: "unit",
    unit,
    sectionCode: entry.section,
    sectionLabel,
    document:
      crosswalk.years[String(year)]?.ppbDocument ??
      ppb.meta.metrics?.expenditure?.sourceDocument ??
      null,
    rows,
    total,
    notItemized: total - rows.reduce((sum, row) => sum + row.amount, 0),
  };
}
