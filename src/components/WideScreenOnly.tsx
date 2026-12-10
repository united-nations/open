import type { ReactNode } from "react";

/**
 * Content that cannot be read on a phone, such as a flow diagram with
 * several columns. Below 768px a short note replaces it. Hidden content
 * does not come near the viewport, so deferred charts do not load.
 */
export function WideScreenOnly({
  note,
  children,
}: {
  note: string;
  children: ReactNode;
}) {
  return (
    <>
      <div className="hidden md:block">{children}</div>
      <p className="mt-12 text-sm text-gray-500 md:hidden">{note}</p>
    </>
  );
}
