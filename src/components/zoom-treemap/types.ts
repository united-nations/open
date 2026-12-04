/** One node of a zoomable treemap. Plain data: built on the server, passed
 * to the client component. */
export type ZNode = {
  /** Unique among its siblings; one segment of the URL path (`?at=`). */
  key: string;
  label: string;
  /** Label for small cells (an acronym, a number). */
  short?: string;
  /** The size; > 0. A parent's value is the sum of its children. */
  value: number;
  /** Fill colour (hex or a CSS colour). */
  color?: string;
  /** Name of the level ("Part", "Section", "Office", "Subprogramme"…). */
  level?: string;
  description?: string;
  /** A page about this node. */
  href?: string;
  /** One line shown in the panel. */
  note?: string;
  /** Drawn hatched: money that is in the total but is not like the rest
   * (separately administered, offset by income). `note` says why. */
  hatched?: boolean;
  children?: ZNode[];
  /** Data for the panel of the page that uses the treemap. */
  data?: Record<string, unknown>;
};

/** A node with its ancestors (`trail[0]` is the root). */
export type ZTrail = ZNode[];

/** The nodes of a path of keys; stops at the first unknown key. */
export function resolvePath(root: ZNode, path: readonly string[]): ZTrail {
  const trail: ZTrail = [root];
  for (const key of path) {
    const next = trail[trail.length - 1].children?.find(
      (child) => child.key === key,
    );
    if (!next) break;
    trail.push(next);
  }
  return trail;
}

/** "VI/24/OHCHR/3" from a trail (root excluded). */
export const pathOf = (trail: ZTrail) => trail.slice(1).map((node) => node.key);
