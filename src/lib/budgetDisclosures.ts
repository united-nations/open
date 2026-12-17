import type {
  BudgetFundingSource,
  BudgetNode,
  BudgetNodeSource,
  BudgetOmission,
} from "@/types";

/**
 * Sentences that the programme-budget release writes on thousands of nodes
 * to record how the producer built the tree (lineage and projection terms).
 * They state no fact about the figure that the panel does not already show
 * (missing amounts are marked unavailable), so the panel leaves them out.
 * Every other sentence of `node.note` is shown, also new ones.
 */
export const BUDGET_LINEAGE_SENTENCES: readonly string[] = [
  "This selected source outline does not publish a value for this funding stream.",
  "Printed source-table outline; derived grouping totals are labelled as derived and never treated as independent controls.",
  "The canonical historical snapshot does not publish this funding stream at this structural node.",
  "The generated wrapper cannot publish an all-source value because at least one of RB, OA or XB is unavailable.",
  "The printed section total remains authoritative. Printed lower allocations are retained, while any source-control difference is exposed as reconciliation metadata and is not treated as expenditure.",
  "The printed section total remains authoritative. Printed lower allocations are retained, while any source-control difference is exposed as reconciliation metadata and is not treated as part of the approved budget.",
  "The printed section total remains authoritative. Printed lower allocations are retained, while any source-control difference is exposed as reconciliation metadata and is not treated as part of the proposed budget.",
  "The expenditure total is source-linked; this fast view does not assert a complete lower allocation schedule.",
  "The approved total is source-linked; this fast view does not assert a complete lower allocation schedule.",
  "The proposed total is source-linked; this fast view does not assert a complete lower allocation schedule.",
  "This conversion does not establish complete lower-level allocations.",
  "Derived USD sum of displayed Part coverage; Section 13 CHF and every incomplete child remain explicit residue.",
  "Derived USD sum of displayed Part coverage; Section 13 CHF is included as a USD equivalent; incomplete child breakdowns remain explicit.",
  "Orthogonal sum of the generated wrapper's complete RB, OA and XB values.",
  "The chart projection conserves the section total through explicit entities, neutral section scopes and coverage remainders.",
  "Projection-only budget-unit scope with explicit derivation lineage.",
  "The value is source-bound, but this gate does not certify a complete lower allocation. Its lineage may combine several printed source controls, but those are not the expandable lower rows shown on the page; the displayed-child sum is therefore left blank.",
  "The value is source-bound, but this gate does not certify a complete lower allocation.",
  "This parent is the exact sum of the source-bound immediate children currently displayed.",
  "Derived USD sum of the displayed section coverage; no printed all-source Part parent is claimed.",
  "The expenditure total is source-linked; this fast view does not assert a complete lower allocation schedule.",
  "This conversion does not establish complete lower-level allocations.",
  "Derived USD sum of displayed Part coverage; Section 13 CHF and every incomplete child remain explicit residue.",
  "Derived USD sum of displayed Part coverage; Section 13 CHF is included as a USD equivalent; incomplete child breakdowns remain explicit.",
];

/** The release note without the producer's lineage sentences; undefined when nothing is left. */
export function budgetNoteText(note: string | undefined): string | undefined {
  if (note === undefined) return undefined;
  let text = note;
  // Longest first, so that a sentence that starts another is not cut out of it.
  for (const sentence of [...BUDGET_LINEAGE_SENTENCES].sort(
    (a, b) => b.length - a.length,
  ))
    text = text.split(sentence).join(" ");
  text = text.replace(/\s+/g, " ").trim();
  return text || undefined;
}

export type BudgetDisclosure =
  | { kind: "note"; text: string }
  | { kind: "basis"; text: string; reference: BudgetNodeSource }
  | {
      kind: "control";
      control: string;
      printedAmount: number;
      shownAmount: number;
      difference: number;
    };

function finite(value: unknown, field: string, id: string): number {
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new Error(`Budget node ${id}: ${field} is not a number`);
  return value;
}

function text(value: unknown, field: string, id: string): string {
  if (typeof value !== "string" || !value.trim())
    throw new Error(`Budget node ${id}: ${field} is empty`);
  return value;
}

/** The printed document of a reviewed basis note, at its physical page. */
export function documentPageReference(
  symbol: string,
  pdfPage: number,
  budgetItem: string,
): BudgetNodeSource {
  return {
    symbol,
    url: `https://documents.un.org/api/symbol/access?s=${encodeURIComponent(symbol)}&l=en&t=pdf#page=${pdfPage}`,
    pdfPage,
    pdfPageScope: "row",
    budgetItem,
    rowLabel: "",
    columnHeader: "",
  };
}

/**
 * The per-node disclosures of the PPB/PKO export, in panel order. A
 * disclosure that does not have the shape the exporter writes stops the
 * panel: a wrong or half-read note must not look like a complete one.
 */
export function budgetNodeDisclosures(node: BudgetNode): BudgetDisclosure[] {
  const out: BudgetDisclosure[] = [];
  const note = budgetNoteText(node.note);
  if (note) out.push({ kind: "note", text: note });
  if (node.basisNote) {
    const { text: body, symbol, pdfPage } = node.basisNote;
    const page = finite(pdfPage, "basisNote.pdfPage", node.id);
    if (!Number.isInteger(page) || page < 1)
      throw new Error(`Budget node ${node.id}: basisNote.pdfPage ${page}`);
    out.push({
      kind: "basis",
      text: text(body, "basisNote.text", node.id),
      reference: documentPageReference(
        text(symbol, "basisNote.symbol", node.id),
        page,
        node.label,
      ),
    });
  }
  if (node.controlDifference) {
    const { control, printedAmount, difference } = node.controlDifference;
    const printed = finite(
      printedAmount,
      "controlDifference.printedAmount",
      node.id,
    );
    const gap = finite(difference, "controlDifference.difference", node.id);
    // The control prints the regular budget. Read it from the unfiltered
    // metric values: the page may have deselected that funding source.
    const shown =
      Object.values(node.metricValues ?? {}).find(
        (values) => values?.regular_budget !== undefined,
      )?.regular_budget ?? node.values?.regular_budget;
    if (shown === undefined)
      throw new Error(
        `Budget node ${node.id}: controlDifference without a regular-budget amount`,
      );
    // difference = printed minus shown. Anything else is a different record.
    if (Math.abs(printed - gap - shown) > 0.5)
      throw new Error(
        `Budget node ${node.id}: controlDifference does not match the amount shown`,
      );
    out.push({
      kind: "control",
      control: text(control, "controlDifference.control", node.id),
      printedAmount: printed,
      shownAmount: shown,
      difference: gap,
    });
  }
  return out;
}

/** Whole US dollars, as the documents print them. */
export function formatPrintedUsd(amount: number): string {
  const sign = amount < 0 ? "−" : "";
  return `${sign}$${Math.abs(Math.round(amount)).toLocaleString("en-US")}`;
}

/** The exporter's tolerance: printed thousands may not add up by up to $5,000. */
export const BUDGET_ROUNDING_TOLERANCE = 5000;

export type BudgetBreakdownOutcome =
  | "exact"
  | "rounding_difference"
  | "unreconciled_difference"
  | "printed_source_discrepancy";

/**
 * Outcome of a parent-minus-children difference over the selected funding
 * sources, by the same rule as python/12-export_budget_json.py: only a zero
 * difference is exact.
 */
export function budgetBreakdownOutcome(
  difference: number,
  sourceFlagged: boolean,
): BudgetBreakdownOutcome {
  if (!Number.isFinite(difference))
    throw new Error(`Budget breakdown difference ${difference}`);
  if (Math.abs(difference) > BUDGET_ROUNDING_TOLERANCE)
    return sourceFlagged
      ? "printed_source_discrepancy"
      : "unreconciled_difference";
  return difference ? "rounding_difference" : "exact";
}

/** How the panel and the chart show a zero that the document prints as a dash. */
export const PRINTED_NIL_LABEL = "– (nil in the source)";

/**
 * True when every funding amount of the node is 0 and the document prints
 * each of them as a dash (`printedNil`). A computed or printed "0" is not nil.
 */
export function isPrintedNilNode(node: BudgetNode): boolean {
  const nil = node.printedNil;
  if (!nil?.length || node.amount !== 0) return false;
  const amounts = Object.entries(node.values ?? {}).filter(
    ([, amount]) => typeof amount === "number",
  );
  return (
    amounts.length > 0 &&
    amounts.every(
      ([source, amount]) =>
        amount === 0 && (nil as readonly string[]).includes(source),
    )
  );
}

/** True when this funding amount is 0 and the document prints it as a dash. */
export function isPrintedNilFunding(
  node: BudgetNode,
  source: BudgetFundingSource,
): boolean {
  return node.values?.[source] === 0 && !!node.printedNil?.includes(source);
}

/**
 * The omitted entities that apply to the selected funding sources. An entry
 * with figures of its own stays when it has a value in a selected source.
 * An entry that a published node includes (`includedIn`, e.g. ECCC and RSCSL
 * in their combined row) has no figures of its own: it belongs to the
 * funding sources of that node, so it stays when the node has a value in a
 * selected source. A missing node keeps the entry, so the caller fails loudly.
 */
export function activeBudgetOmissions(
  omitted: BudgetOmission[] | undefined,
  activeSources: ReadonlySet<BudgetFundingSource>,
  nodes: readonly BudgetNode[],
): BudgetOmission[] | undefined {
  return omitted
    ?.map((item) => ({
      ...item,
      values: Object.fromEntries(
        Object.entries(item.values).filter(([source]) =>
          activeSources.has(source as BudgetFundingSource),
        ),
      ),
    }))
    .filter((item) => {
      if (!item.includedIn) return Object.keys(item.values).length > 0;
      const container = nodes.find((node) => node.id === item.includedIn);
      return (
        !container ||
        Object.keys(container.values ?? {}).some((source) =>
          activeSources.has(source as BudgetFundingSource),
        )
      );
    });
}
