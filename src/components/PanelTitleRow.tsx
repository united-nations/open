import type { ReactNode } from "react";
import { DrawerTitle } from "@/components/DetailDrawer";
import { cn } from "@/lib/utils";

/**
 * The title and controls of a side panel that draws its own header, laid
 * out as in the DetailPanel of @un-eosg/ui: the controls keep their own
 * line at the top, and the title stays beside them only when its text fits
 * there on one line. A longer title takes the full width below the
 * controls, so it is never squeezed into a narrow column next to them.
 */
export function PanelTitleRow({
  titleId,
  title,
  controls,
  className,
}: {
  titleId: string;
  title: ReactNode;
  controls: ReactNode;
  /** Classes of the title, for its type style. */
  className?: string;
}) {
  return (
    // wrap-reverse: the controls (last item) take the top line when the
    // two do not fit on one line. The title's flex basis is its one-line
    // width, so it moves down as soon as that width does not fit.
    <div className="flex flex-wrap-reverse items-end gap-x-3 gap-y-2">
      <h2
        id={titleId}
        className={cn(
          "min-w-0 flex-[1_1_auto] pt-1 break-words whitespace-normal",
          className,
        )}
      >
        <DrawerTitle>{title}</DrawerTitle>
      </h2>
      <div className="ms-auto flex shrink-0 items-center gap-2">{controls}</div>
    </div>
  );
}
