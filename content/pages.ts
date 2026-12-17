import type { PublicFaqId } from "../src/lib/noteIds";

/**
 * Questions shown at the bottom of each page: only the questions that relate
 * to that page, at most five, in order of importance for the page. A page can
 * have none. General questions (about the site, the data in general and how
 * to use it) are not on data pages: they are only on About, which lists every
 * question by topic.
 */
export const PAGES = {
  home: {
    path: "/",
    faq: [
      "explore-site",
      "official-source",
      "find-organization",
      "compare-over-time",
    ],
  },
  "system-organizations": {
    path: "/system/organizations",
    faq: [
      "total-un-cost",
      "quote-safely",
      "revenue-vs-expenditure",
      "secretariat-two-tiles",
      "world-bank-imf-excluded",
    ],
  },
  "system-contributors": {
    path: "/system/contributors",
    faq: [
      "country-total",
      "contributor-change",
      "earmarked-share",
      "unattributed",
      "funding-terms",
    ],
  },
  "system-assessments": {
    path: "/system/contributors/assessments",
    faq: [
      "ceb-outstanding-assessments",
      "peacekeeping-payments",
      "funding-terms",
      "country-total",
    ],
  },
  "system-locations": {
    path: "/system/locations",
    faq: [
      "location-country-figure",
      "location-totals",
      "location-coverage-by-year",
      "other-sources-differ",
    ],
  },
  "system-functions": {
    path: "/system/functions",
    faq: ["functions", "overhead"],
  },
  "system-goals": {
    path: "/system/goals",
    faq: ["goals-not-specified"],
  },
  "system-pooled-funds": {
    path: "/system/pooled-funds",
    faq: ["pooled-funds-not-additive"],
  },
  "secretariat-overview": {
    path: "/secretariat",
    faq: [
      "secretariat-three-totals",
      "unep-habitat-unodc-itc",
      "extrabudgetary-four-figures",
    ],
  },
  "secretariat-programme-budget": {
    path: "/secretariat/programme-budget",
    faq: [
      "programme-vs-regular-budget",
      "budget-stages",
      "unhcr-unrwa-unwomen",
      "extrabudgetary-four-figures",
      "secretariat-three-totals",
    ],
  },
  "secretariat-programme-budget-contributors": {
    path: "/secretariat/programme-budget/contributors",
    faq: [
      "assessment-scale",
      "who-pays-not-paid",
      "outstanding-over-100",
      "country-total",
    ],
  },
  "secretariat-peacekeeping-budget": {
    path: "/secretariat/peacekeeping-budget",
    faq: ["un-dpo", "budget-stages"],
  },
  "secretariat-peacekeeping-contributors": {
    path: "/secretariat/peacekeeping-budget/contributors",
    faq: ["peacekeeping-payments", "assessment-scale", "country-total"],
  },
  "secretariat-peace-operations": {
    path: "/secretariat/peacekeeping-budget/peace-operations",
    faq: ["un-dpo"],
  },
  "secretariat-trust-funds": {
    path: "/secretariat/trust-funds",
    faq: [
      "extrabudgetary-four-figures",
      "funding-terms",
      "pooled-funds-not-additive",
    ],
  },
  "secretariat-trust-fund-contributors": {
    path: "/secretariat/trust-funds/contributors",
    faq: ["extrabudgetary-four-figures", "funding-terms", "country-total"],
  },
} as const satisfies Record<
  string,
  { path: string; faq: readonly PublicFaqId[] }
>;

export type PageId = keyof typeof PAGES;

export const PAGE_IDS = Object.keys(PAGES) as PageId[];

/** Groups of the central FAQ, in order. */
/**
 * FAQ sections in reading order: how to use the site, then who is counted,
 * then which total to use, then the terms, then payments.
 */
export const FAQ_GROUP_TITLES = {
  "using-data": "Using the data",
  "who-is-counted": "Organizations and scope",
  "which-number": "Totals and figures",
  "money-terms": "Budget and funding terms",
  payments: "Contributions and payments",
} as const;

/**
 * Questions that relate to no single data page. They are on About, the
 * central question page and the home page; tests keep them off data pages.
 */
export const GENERAL_FAQ = [
  "explore-site",
  "compare-over-time",
  "latest-year",
  "system-vs-secretariat",
  "data-currency",
  "find-organization",
  "download-data",
  "cite-and-trust",
  "amount-abbreviations",
  "official-source",
  "country-names",
] as const satisfies readonly PublicFaqId[];
