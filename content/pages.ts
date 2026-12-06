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
    faq: [],
  },
  "system-organizations": {
    path: "/system/organizations",
    faq: [
      "total-un-cost",
      "secretariat-two-tiles",
      "unep-habitat-unodc-itc",
      "world-bank-imf-excluded",
      "secretariat-three-totals",
    ],
  },
  "system-contributors": {
    path: "/system/contributors",
    faq: ["country-total", "funding-terms"],
  },
  "system-assessments": {
    path: "/system/contributors/assessments",
    faq: ["outstanding-over-100", "funding-terms", "country-total"],
  },
  "system-locations": {
    path: "/system/locations",
    faq: [],
  },
  "system-functions": {
    path: "/system/functions",
    faq: ["overhead-and-staff"],
  },
  "system-goals": {
    path: "/system/goals",
    faq: [],
  },
  "system-pooled-funds": {
    path: "/system/pooled-funds",
    faq: ["pooled-funds-not-additive"],
  },
  "secretariat-overview": {
    path: "/secretariat",
    faq: [
      "secretariat-three-totals",
      "chart-source-labels",
      "extrabudgetary-four-figures",
      "unep-habitat-unodc-itc",
      "unhcr-unrwa-unwomen",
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
      "who-pays-not-paid",
      "outstanding-over-100",
      "programme-vs-regular-budget",
      "country-total",
    ],
  },
  "secretariat-peacekeeping-budget": {
    path: "/secretariat/peacekeeping-budget",
    faq: ["un-dpo", "budget-stages"],
  },
  "secretariat-peacekeeping-contributors": {
    path: "/secretariat/peacekeeping-budget/contributors",
    faq: ["who-pays-not-paid", "country-total"],
  },
  "secretariat-peace-operations": {
    path: "/secretariat/peacekeeping-budget/peace-operations",
    faq: ["un-dpo", "secretariat-three-totals"],
  },
  "secretariat-trust-funds": {
    path: "/secretariat/trust-funds",
    faq: [
      "extrabudgetary-four-figures",
      "funding-terms",
      "unep-habitat-unodc-itc",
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
export const FAQ_GROUP_TITLES = {
  "who-is-counted": "Organizations and scope",
  "which-number": "Totals and figures",
  "money-terms": "Budget and funding terms",
  payments: "Contributions and payments",
  "using-data": "Using the data",
} as const;

/**
 * Questions that relate to no single data page. They are only on About
 * (and the central question page); tests keep them off data pages.
 */
export const GENERAL_FAQ = [
  "system-vs-secretariat",
  "data-currency",
  "find-organization",
  "download-data",
  "cite-and-trust",
] as const satisfies readonly PublicFaqId[];
