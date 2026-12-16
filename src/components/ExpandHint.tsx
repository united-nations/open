import { ChevronRight, Info } from "lucide-react";

const ICON_CLASS =
  "inline-flex size-4 items-center justify-center rounded-full bg-secondary";

/**
 * A muted line above breakdown rows that open: it shows the row arrow, so
 * that readers know that the rows have more detail. With `infoDetail`, it
 * also shows the info icon of rows that open only their own details, such
 * as funding and sources, and not lower levels.
 */
export function ExpandHint({
  detail = "its parts",
  infoDetail,
}: {
  /** What an arrow row shows, after "to see". */
  detail?: string;
  /** What an info row shows, after "to see". */
  infoDetail?: string;
} = {}) {
  return (
    <p className="mt-1 mb-2 flex flex-wrap items-center gap-1 text-xs text-gray-600">
      Select a row with
      <span className={ICON_CLASS}>
        <ChevronRight aria-hidden="true" className="size-3" />
        <span className="sr-only">an arrow</span>
      </span>
      to see {detail}
      {infoDetail ? (
        <>
          , and a row with
          <span className={ICON_CLASS}>
            <Info aria-hidden="true" className="size-2.5" />
            <span className="sr-only">an info icon</span>
          </span>
          to see {infoDetail}.
        </>
      ) : (
        "."
      )}
    </p>
  );
}
