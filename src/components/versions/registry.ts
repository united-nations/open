/* Versions of a page, chosen with `?view=<id>` (round-1 plan C8: `view` is
 * reserved for versions). Ported from the local branch redesign/versions
 * (src/components/prototype/registry.ts), the Results pattern. Pages read
 * `?view` in the browser: the site is a static export. */

import { SITE_VARIANT } from "@/lib/featureFlags";

/**
 * Versions and their switch exist in the `preview` and `full` profiles,
 * for the owner's comparison, and never in `public` (the teaser).
 */
export const SHOW_VERSIONS =
  SITE_VARIANT === "preview" || SITE_VARIANT === "full";

export const VIEW_PARAM = "view";

export type VersionOption = {
  id: string;
  label: string;
  /** One sentence on the idea; the tooltip of the switch. */
  description: string;
};

export type VersionSet = {
  options: readonly VersionOption[];
  defaultId: string;
};

export const homeVersions = {
  options: [
    {
      id: "current",
      label: "Current",
      description:
        "The home page as it is, with search and three headline figures: two columns of pages with small charts.",
    },
    {
      id: "editorial",
      label: "Editorial",
      description:
        "The look of UN Results: a display title, two sourced figures, two ways in, search, small charts and common questions.",
    },
  ],
  defaultId: "current",
} as const satisfies VersionSet;

/** The version sets by page (pathname without trailing slash, "/" for home). */
export const versionSets: Record<string, VersionSet> = {
  "/": homeVersions,
};

/** The versions of a page; none in the `public` profile (SHOW_VERSIONS). */
export function versionSetFor(pathname: string | null) {
  const path = (pathname ?? "/").replace(/(.)\/$/, "$1");
  const set = SHOW_VERSIONS ? versionSets[path] : undefined;
  return { path, set };
}

/** The version a `?view=` value selects; the default for unknown values. */
export function selectVersion(set: VersionSet, view: string | null) {
  return set.options.find((option) => option.id === view)?.id ?? set.defaultId;
}

/**
 * The URL of one version. Keeps all other query keys (e.g. `sources`);
 * `view` is dropped for the default version.
 */
export function versionHref(
  set: VersionSet,
  path: string,
  id: string,
  search = "",
) {
  const base = path === "/" ? "/" : `${path}/`;
  const params = new URLSearchParams(search);
  if (id === set.defaultId) params.delete(VIEW_PARAM);
  else params.set(VIEW_PARAM, id);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}
