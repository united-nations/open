import { ChevronRight, Info } from "lucide-react";

const ICON_CLASS =
  "inline-flex size-4 items-center justify-center rounded-full bg-secondary";

/**
 * A muted line above breakdown rows that says what each of their controls
 * does, the same on every panel (see BreakdownParts): the row opens its own
 * panel, the chevron shows its parts here, the info button shows facts about
 * the row here. Name only the controls that the rows have.
 */
export function ExpandHint({
  open,
  parts,
  info,
}: {
  /** What a row link opens, after "to see"; leave out when no row links. */
  open?: string;
  /** What the chevron shows here; leave out when no row has parts. */
  parts?: string;
  /** What the info button shows here; leave out when no row has one. */
  info?: string;
}) {
  const buttons = [
    parts && (
      <span key="parts" className="contents">
        <span className={ICON_CLASS}>
          <ChevronRight aria-hidden="true" className="size-3" />
          <span className="sr-only">parts</span>
        </span>
        <span>to see {parts}</span>
      </span>
    ),
    info && (
      <span key="info" className="contents">
        <span className={ICON_CLASS}>
          <Info aria-hidden="true" className="size-3" />
          <span className="sr-only">details</span>
        </span>
        <span>to see {info}</span>
      </span>
    ),
  ].filter(Boolean);
  if (!open && buttons.length === 0) return null;
  return (
    <p className="mt-1 mb-2 flex flex-wrap items-center gap-1 text-xs text-gray-600">
      {open && <>Select a row to see {open}.</>}
      {buttons.length > 0 && (
        <>
          <span>Use</span>
          {buttons.flatMap((button, index) =>
            index === 0
              ? [button]
              : [<span key={`and-${index}`}>and</span>, button],
          )}
          <span>here.</span>
        </>
      )}
    </p>
  );
}
