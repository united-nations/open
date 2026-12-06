import {
  createElement,
  type ComponentPropsWithRef,
  type ElementType,
  type ReactNode,
} from "react";
import { srcAttrs, type SrcKind } from "@/lib/sources/attrs";
import { partsAttrs, type Aggregate } from "@/lib/sources/parts";

/**
 * Hook-free markers for the Sources overlay. They add only data-src-*
 * attributes; visitors see no change. All other props, `ref` included
 * (React 19 passes it as a prop), go to the element, so a marker can be the
 * direct child of a Radix `asChild` trigger such as Tooltip.
 */
type Rest = Omit<ComponentPropsWithRef<"span">, "children">;

export function Src({
  kind,
  from,
  note,
  as = "span",
  children,
  ...rest
}: Rest & {
  kind: SrcKind;
  from: string;
  note?: string;
  as?: ElementType;
  children?: ReactNode;
}) {
  return createElement(
    as,
    { ...rest, ...srcAttrs(kind, from, note) },
    children,
  );
}

/**
 * Marks a total; with ?sources=1 the overlay lists the parts that `build`
 * returns. `build` runs only in the overlay; put all citation work in it.
 * Use only inside client components (registration happens in the browser).
 */
export function SrcAggregate({
  partsId,
  from,
  build,
  as = "span",
  children,
  ...rest
}: Rest & {
  partsId: string;
  /** One line on the total; shown in the card, not written to the DOM. */
  from?: string;
  build: () => Aggregate;
  as?: ElementType;
  children?: ReactNode;
}) {
  return createElement(
    as,
    {
      ...rest,
      ...partsAttrs(partsId, from ? () => ({ ...build(), from }) : build),
    },
    children,
  );
}
