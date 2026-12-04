/* Prototype versions of the redesign, chosen with `?view=<id>` (the Results
 * pattern, results/src/components/variants/registry.tsx, as in the Mandates
 * prototype). The current page stays reachable as "Current"; the default is
 * the recommended new version. Pages read `?view` on the client: the site
 * is a static export. */

import { FEATURES } from "@/lib/featureFlags";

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
      id: "map",
      label: "Map of the money",
      description:
        "Two maps where each box is as large as its money: the Secretariat programme budget by priority area and the UN System chart by expenditure, Goal or function; select a box to zoom in.",
    },
    {
      id: "current",
      label: "Current",
      description: "The home page as it is today: a directory of the pages.",
    },
    {
      id: "headline",
      label: "Headline",
      description:
        "One sentence and the big figures, the nine priority areas and the 17 Goals as ways in, then common questions.",
    },
    {
      id: "money",
      label: "Follow the money",
      description:
        "One flow from revenue to organizations to what the money is used for, each stage opening its page.",
    },
  ],
  defaultId: "map",
} as const satisfies VersionSet;

export const programmeBudgetVersions = {
  options: [
    {
      id: "current",
      label: "Current",
      description:
        "The page as it is today: measures, funding sources and the treemap of parts, sections and entities.",
    },
    {
      id: "by-area",
      label: "By priority area",
      description:
        "The nine priority areas, then sections and offices, then subprogrammes, each with its expenditure and links to its mandates and results.",
    },
    {
      id: "zoom",
      label: "Zoomable map",
      description:
        "One treemap to zoom into: part, section, office, subprogramme, with a panel for each level and links to mandates and results.",
    },
  ],
  defaultId: "by-area",
} as const satisfies VersionSet;

export const systemOrganizationsVersions = {
  options: [
    {
      id: "current",
      label: "Current",
      description:
        "The page as it is today: financing and staff treemaps, trends and the financial flows diagram.",
    },
    {
      id: "by-type",
      label: "By type of organization",
      description:
        "The organizations grouped as on UN Results and the Mandate Registry, each a card with expenditure, trend, financing and staff, and a side panel.",
    },
  ],
  defaultId: "by-type",
} as const satisfies VersionSet;

export const systemContributorsVersions = {
  options: [
    {
      id: "current",
      label: "Current",
      description:
        "The page as it is today: all contributors as a treemap, with filters by financing type and organization.",
    },
    {
      id: "profile",
      label: "Member State profile",
      description:
        "Pick one of the 193 Member States: regular budget and honour roll, peacekeeping, CEB revenue and assessments, trust funds, MPTF Office deposits and expenditure in the country, each from its own dataset.",
    },
    {
      id: "contributor",
      label: "Contributor profile",
      description:
        "Pick any contributor in the CEB data (also non-State ones): what it gave in a year and to whom, by financing type, over time.",
    },
  ],
  defaultId: "current",
} as const satisfies VersionSet;

/** The version sets by page (pathname without trailing slash). */
export const versionSets: Record<string, VersionSet> = {
  "/": homeVersions,
  "/secretariat/programme-budget": programmeBudgetVersions,
  "/system": systemOrganizationsVersions,
  "/system/organizations": systemOrganizationsVersions,
  "/system/contributors": systemContributorsVersions,
};

/** The versions of a page; none in the `public` profile (the teaser). */
export function versionSetFor(pathname: string | null) {
  const path = (pathname ?? "/").replace(/(.)\/$/, "$1");
  const set = FEATURES.portal ? versionSets[path] : undefined;
  return { path, set };
}

/** The version a `?view=` value selects; the default for unknown values. */
export function selectVersion(set: VersionSet, view: string | null) {
  return set.options.find((option) => option.id === view)?.id ?? set.defaultId;
}

/** The URL of one version: `?view=` is dropped for the default version. */
export function versionHref(set: VersionSet, path: string, id: string) {
  const base = path === "/" ? "/" : `${path}/`;
  return id === set.defaultId ? base : `${base}?view=${id}`;
}
