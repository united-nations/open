import type { CSSProperties, ReactNode } from "react";

/**
 * The parts that a breakdown row's chevron opens, the same in every panel: a
 * guide line from the open chevron down along the parts, a line in line with
 * their labels (their count, and facts about the opened row), then the parts.
 *
 * Panel rows follow one rule: the row opens its own panel (arrow), the
 * chevron at the start shows its parts here, and the info button at the end
 * shows facts about the row here. A row without parts has no chevron.
 */
export function BreakdownParts({
  id,
  depth,
  label,
  children,
}: {
  /** The id that the chevron's aria-controls names. */
  id: string;
  /** The depth of the row that opened the parts. */
  depth: number;
  /** The count of the parts, and other facts of the opened row. */
  label: ReactNode;
  /** The part rows (<li> elements). */
  children: ReactNode;
}) {
  return (
    <div
      id={id}
      className="relative"
      style={{ "--depth": depth } as CSSProperties}
    >
      {/* The chevron column is 2.5rem wide, 2rem from sm. */}
      <span
        aria-hidden="true"
        className="absolute start-[calc(var(--depth)*0.75rem_+_1.25rem)] top-0 bottom-1 w-px bg-gray-200 sm:start-[calc(var(--depth)*0.75rem_+_1rem)]"
      />
      <div className="ps-[calc(var(--depth)*0.75rem_+_3.625rem)] pt-0.5 text-xs text-gray-500 sm:ps-[calc(var(--depth)*0.75rem_+_3.125rem)]">
        {label}
      </div>
      <ul className="mt-0.5 space-y-0.5">{children}</ul>
    </div>
  );
}

/** A count such as "1 class" or "12 classes". */
export function partsCount(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
