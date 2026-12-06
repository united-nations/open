"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Picks one prerendered page FAQ block by route. Only for shared footers that
 * do not know their page (round 1 does not edit pages). Fails the build when
 * a route has no block.
 */
export function PageFaqForPath({
  blocks,
}: {
  blocks: Readonly<Record<string, ReactNode>>;
}) {
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  if (!(pathname in blocks))
    throw new Error(`No page FAQ block for ${pathname}`);
  return blocks[pathname];
}
