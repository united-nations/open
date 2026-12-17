import { ArrowRight } from "lucide-react";

/**
 * The trailing arrow of a row that opens a panel, for rows that are not
 * FinancialPanelRankedRow or FinancialBreakdownRow (which draw it). The row
 * link needs the `group` class. `blank` keeps its column in a row without a
 * link, so rows of one list line up.
 */
export function PanelLinkArrow({ blank = false }: { blank?: boolean }) {
  return blank ? (
    <span aria-hidden="true" className="w-3.5 shrink-0" />
  ) : (
    <ArrowRight
      aria-hidden="true"
      className="size-3.5 shrink-0 text-gray-400 group-hover:text-un-blue rtl:-scale-x-100"
    />
  );
}
