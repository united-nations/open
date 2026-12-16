import { ChevronRight, Info } from "lucide-react";

const ICON_CLASS =
  "inline-flex size-4 items-center justify-center rounded-full bg-secondary";

/**
 * A muted line above breakdown rows that open: it shows the row arrow, so
 * that readers know that the rows have more detail. With `infoDetail`, it
 * also shows the info icon of rows that open only their own details, such
 * as funding and sources, and not lower levels. `detail={null}` leaves out
 * the arrow when no row has one.
 */
export function ExpandHint({
  detail = "its parts",
  infoDetail,
}: {
  /** What an arrow row shows, after "to see"; null when no row has an arrow. */
  detail?: string | null;
  /** What an info row shows, after "to see". */
  infoDetail?: string;
} = {}) {
  const info = infoDetail && (
    <>
      <span className={ICON_CLASS}>
        <Info aria-hidden="true" className="size-2.5" />
        <span className="sr-only">an info icon</span>
      </span>
      to see {infoDetail}.
    </>
  );
  return (
    <p className="mt-1 mb-2 flex flex-wrap items-center gap-1 text-xs text-gray-600">
      Select a row with
      {detail === null ? (
        info
      ) : (
        <>
          <span className={ICON_CLASS}>
            <ChevronRight aria-hidden="true" className="size-3" />
            <span className="sr-only">an arrow</span>
          </span>
          to see {detail}
          {info ? <>, and a row with{info}</> : "."}
        </>
      )}
    </p>
  );
}
