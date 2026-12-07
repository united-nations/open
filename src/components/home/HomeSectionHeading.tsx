import type { ReactNode } from "react";

/**
 * The quiet heading of the secondary home sections (questions, further
 * resources): small capitals with a rule, as on results.un.org. The two
 * boxed columns above them keep the larger titles.
 */
export function HomeSectionHeading({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4">
      <h2
        id={id}
        className="text-xs font-semibold tracking-[0.12em] text-gray-500 uppercase"
      >
        {children}
      </h2>
      <span aria-hidden className="h-px flex-1 bg-gray-200" />
    </div>
  );
}
