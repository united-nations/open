import { ChevronRight, Info } from "lucide-react";

const ICON_CLASS =
  "inline-flex size-4 items-center justify-center rounded-full bg-secondary";

/**
 * A muted line above breakdown rows that open: it shows the row arrow, so
 * that readers know that the rows have more detail. With `openDetail`, the
 * rows are links to their own panels: the line then says what the arrow
 * opens in place and what the row itself opens. `detail={null}` leaves out
 * the arrow when no row has one.
 */
export function ExpandHint({
  detail = "its parts",
  openDetail,
  toggle = "parts",
}: {
  /** What an arrow row shows, after "to see"; null when no row has an arrow. */
  detail?: string | null;
  /** What a row link opens, after "to see". */
  openDetail?: string;
  /** The round button of row links: a chevron (parts) or an info icon. */
  toggle?: "parts" | "details";
} = {}) {
  const partsButton = (
    <span className={ICON_CLASS}>
      {toggle === "details" ? (
        <Info aria-hidden="true" className="size-3" />
      ) : (
        <ChevronRight aria-hidden="true" className="size-3" />
      )}
      <span className="sr-only">
        {toggle === "details" ? "details" : "parts"}
      </span>
    </span>
  );
  if (openDetail)
    return (
      <p className="mt-1 mb-2 flex flex-wrap items-center gap-1 text-xs text-gray-600">
        Select a row to see {openDetail}
        {detail === null ? (
          "."
        ) : (
          <>
            , or its {toggle === "parts" && "round "}
            {partsButton} button to see {detail} here.
          </>
        )}
      </p>
    );
  return (
    <p className="mt-1 mb-2 flex flex-wrap items-center gap-1 text-xs text-gray-600">
      Select a row with
      <span className={ICON_CLASS}>
        <ChevronRight aria-hidden="true" className="size-3" />
        <span className="sr-only">an arrow</span>
      </span>
      to see {detail ?? "its parts"}.
    </p>
  );
}
