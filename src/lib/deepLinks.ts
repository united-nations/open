/**
 * The one link helper for search hits and home entries (round-1 plan C6).
 *
 * There are no profile pages yet: a Member State, an organization or an
 * entity is a hash drawer on a data page. Every search target and every
 * home link to a drawer goes through `deepLinkHref`, so round 2 can move a
 * drawer kind to a profile route here, in one place.
 *
 * Pure module without imports: the search-index script and the tests load it
 * as it is.
 */

export interface DrawerSpec {
  /** Route of the page that holds the drawer, without trailing slash. */
  route: string;
  /** Hash key that the page's `useDeepLink` reads. */
  hash: string;
  /** True if the page also reads `?year=` before it opens the drawer. */
  yearParam: boolean;
  /** What the drawer shows; the label of a search sub-target. */
  label: string;
}

export const DRAWERS = {
  organization: {
    route: "/system/organizations",
    hash: "entity",
    yearParam: true,
    label: "Expenditure and revenue",
  },
  personnel: {
    route: "/system/organizations",
    hash: "personnel",
    yearParam: false,
    label: "Staff",
  },
  donor: {
    route: "/system/contributors",
    hash: "donor",
    yearParam: true,
    label: "Contributions to UN System organizations",
  },
  country: {
    route: "/system/locations",
    hash: "country",
    yearParam: true,
    label: "UN System expenditure in the country",
  },
  goal: {
    route: "/system/goals",
    hash: "sdg",
    yearParam: true,
    label: "Expenditure by Goal",
  },
  function: {
    route: "/system/functions",
    hash: "function",
    yearParam: true,
    label: "Expenditure by function",
  },
  pooledFund: {
    route: "/system/pooled-funds",
    hash: "fund",
    yearParam: true,
    label: "Pooled fund",
  },
  secretariatEntity: {
    route: "/secretariat",
    hash: "secretariat-entity",
    yearParam: false,
    label: "Secretariat expenditure",
  },
  budget: {
    route: "/secretariat/programme-budget",
    hash: "regular-budget",
    yearParam: false,
    label: "Programme budget",
  },
  regularBudgetContributor: {
    route: "/secretariat/programme-budget/contributors",
    hash: "regular-budget-contributor",
    yearParam: false,
    label: "Regular budget assessment",
  },
  peacekeepingMission: {
    route: "/secretariat/peacekeeping-budget",
    hash: "pko-mission",
    yearParam: false,
    label: "Peacekeeping budget",
  },
  peacekeepingContributor: {
    route: "/secretariat/peacekeeping-budget/contributors",
    hash: "peacekeeping-contributor",
    yearParam: false,
    label: "Peacekeeping assessment",
  },
  trustFund: {
    route: "/secretariat/trust-funds",
    hash: "trust-fund",
    yearParam: false,
    label: "Trust funds",
  },
  trustFundContributor: {
    route: "/secretariat/trust-funds/contributors",
    hash: "trust-fund-contributor",
    yearParam: false,
    label: "Trust fund contributions",
  },
} as const satisfies Record<string, DrawerSpec>;

export type DrawerKind = keyof typeof DRAWERS;

export const DRAWER_KINDS = Object.keys(DRAWERS) as DrawerKind[];

/** A drawer on a data page, or a plain page (with an optional anchor). */
export type LinkTarget =
  | { drawer: DrawerKind; value: string; year?: number }
  | { page: string; anchor?: string };

/** The route of a target, without trailing slash ("" for the home page). */
export function targetRoute(target: LinkTarget): string {
  const route = "drawer" in target ? DRAWERS[target.drawer].route : target.page;
  return route.replace(/\/+$/, "");
}

/** The label of a target as a search sub-target. */
export function targetLabel(target: LinkTarget, pageLabel = "Page"): string {
  return "drawer" in target ? DRAWERS[target.drawer].label : pageLabel;
}

/**
 * The href of a target, with the site's trailing slash and without base
 * path (next/link and the router add it). `?year=` is set only where the
 * page reads it; other drawers carry their year in the value, if at all.
 */
export function deepLinkHref(target: LinkTarget): string {
  const path = `${targetRoute(target)}/`;
  if (!("drawer" in target)) {
    return target.anchor ? `${path}#${target.anchor}` : path;
  }
  const spec: DrawerSpec = DRAWERS[target.drawer];
  if (target.year !== undefined && !spec.yearParam) {
    throw new Error(
      `deepLinkHref: ${target.drawer} does not read ?year=; put the year in the value`,
    );
  }
  const query = target.year === undefined ? "" : `?year=${target.year}`;
  return `${path}${query}#${spec.hash}=${encodeURIComponent(target.value)}`;
}

/** `personnel` drawer value: one organization, all scopes, one year. */
export function personnelValue(org: string, year: number): string {
  return `org|${org}|all@${year}`;
}

/** `pko-mission` drawer value; the same format as peacekeepingSidebarValue. */
export function peacekeepingMissionValue(code: string, year: number): string {
  return `${code}|expenditure|${year}`;
}
