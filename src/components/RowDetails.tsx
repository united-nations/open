import type { ReactNode } from "react";

/**
 * The detail box below a breakdown row that is open: the full name, the
 * amount and its sources. It replaces large hover tooltips on panel rows,
 * so that the reader can scroll and select links without losing them.
 */
export function RowDetails({
  depth = 0,
  id,
  children,
}: {
  /** The depth of the row that opens, as in FinancialBreakdownRow. */
  depth?: number;
  /** For the aria-controls of the button that opens it. */
  id?: string;
  children: ReactNode;
}) {
  return (
    <div id={id} style={{ paddingInlineStart: `${depth * 0.75}rem` }}>
      <div className="ms-9 mb-2 space-y-2 border-s border-gray-200 ps-3 pt-1 text-xs text-gray-700">
        {children}
      </div>
    </div>
  );
}

/** A label and amount line in a RowDetails box. */
export function RowDetailsAmount({
  label,
  value,
}: {
  label: ReactNode;
  value: ReactNode;
}) {
  return (
    <p className="flex justify-between gap-4">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
  );
}
