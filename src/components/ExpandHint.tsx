import { ChevronRight } from "lucide-react";

/**
 * A muted line above breakdown rows that open: it shows the row arrow, so
 * that readers know that the rows have more detail.
 */
export function ExpandHint({
  detail = "its parts",
}: {
  /** What an open row shows, after "to see". */
  detail?: string;
} = {}) {
  return (
    <p className="mt-1 mb-2 flex items-center gap-1 text-xs text-gray-600">
      Select a row with
      <span className="inline-flex size-4 items-center justify-center rounded-full bg-secondary">
        <ChevronRight aria-hidden="true" className="size-3" />
        <span className="sr-only">an arrow</span>
      </span>
      to see {detail}.
    </p>
  );
}
