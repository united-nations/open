import { createElement, type ElementType, type ReactNode } from "react";
import { srcAttrs, type SrcKind } from "@/lib/sources/attrs";
import { partsAttrs, type Aggregate } from "@/lib/sources/parts";

/**
 * Hook-free markers for the Sources overlay. They add only data-src-*
 * attributes; visitors see no change. Aggregate registers its parts on the
 * client; use it only inside client components.
 */
export function Src({
  kind,
  from,
  note,
  as = "span",
  className,
  children,
}: {
  kind: SrcKind;
  from: string;
  note?: string;
  as?: ElementType;
  className?: string;
  children?: ReactNode;
}) {
  return createElement(
    as,
    { className, ...srcAttrs(kind, from, note) },
    children,
  );
}

/** Marks a total; the overlay lists the parts that `build` returns. */
export function SrcAggregate({
  id,
  from,
  build,
  as = "span",
  className,
  children,
}: {
  id: string;
  from: string;
  build: () => Aggregate;
  as?: ElementType;
  className?: string;
  children?: ReactNode;
}) {
  return createElement(
    as,
    { className, ...partsAttrs(id, from, build) },
    children,
  );
}
