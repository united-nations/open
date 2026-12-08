/**
 * The three Secretariat figures, in one line each.
 *
 * A Secretariat amount comes from one of three sources, and the chip next to
 * a chart names it: Accounts, Expenditure or Budget report. The chip shows the
 * one-line definition beside it, and its popover compares the three in a
 * small table with a link to the FAQ item that explains the difference.
 *
 * Keep the names: they are the chip labels in content/datasets.ts.
 */
import type { PublicFaqId } from "@/lib/noteIds";

export type FigureDataset = "ceb-finance" | "arwo" | "ppb";

export interface FigureTerm {
  dataset: FigureDataset;
  /** The chip label. */
  label: "Accounts" | "Expenditure" | "Budget report";
  /** Visible beside the chip: what the figure is, in a few words. */
  definition: string;
  /** Comparison table: where the figure comes from. */
  source: string;
  /** Comparison table: what it counts. */
  counts: string;
}

export const FIGURE_TERMS: readonly FigureTerm[] = [
  {
    dataset: "ceb-finance",
    label: "Accounts",
    definition: "Audited accounting expenses",
    source: "Audited financial statements (CEB)",
    counts:
      "Expenses as accountants count them. Secretariat and peacekeeping are two lines.",
  },
  {
    dataset: "arwo",
    label: "Expenditure",
    definition: "What the Secretariat used in the year",
    source: "Secretary-General’s annual report data",
    counts:
      "All money, counted as budgets count it. Includes UNEP, UNODC, UN-Habitat, ITC and the Residual Mechanism.",
  },
  {
    dataset: "ppb",
    label: "Budget report",
    definition: "Figures from the programme budget documents",
    source: "Programme budget documents",
    counts:
      "Proposed, approved and actual regular budget, with other money for context.",
  },
];

/** The FAQ item that explains why the three figures differ. */
export const FIGURE_TERMS_FAQ: PublicFaqId = "secretariat-three-totals";

export function figureTerm(dataset: string): FigureTerm | undefined {
  return FIGURE_TERMS.find((term) => term.dataset === dataset);
}
