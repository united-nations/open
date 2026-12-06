import type { PublicFaqId } from "../src/lib/noteIds";

/**
 * Questions shown at the bottom of each data page, in order: first the
 * question that can make a visitor mistrust the site ("which number is
 * right?"), then scope, then terms, then data currency. Three to five each.
 */
export const PAGES = {
  home: {
    path: "/",
    faq: ["system-vs-secretariat", "total-un-cost", "find-organization"],
  },
  "system-organizations": {
    path: "/system/organizations",
    faq: [
      "secretariat-three-totals",
      "total-un-cost",
      "secretariat-two-tiles",
      "unep-habitat-unodc-itc",
      "world-bank-imf-excluded",
    ],
  },
  "system-contributors": {
    path: "/system/contributors",
    faq: [
      "country-total",
      "funding-terms",
      "who-pays-not-paid",
      "data-currency",
    ],
  },
  "system-assessments": {
    path: "/system/contributors/assessments",
    faq: [
      "who-pays-not-paid",
      "outstanding-over-100",
      "country-total",
      "funding-terms",
    ],
  },
  "system-locations": {
    path: "/system/locations",
    faq: ["total-un-cost", "data-currency", "download-data"],
  },
  "system-functions": {
    path: "/system/functions",
    faq: ["overhead-and-staff", "total-un-cost", "data-currency"],
  },
  "system-goals": {
    path: "/system/goals",
    faq: ["total-un-cost", "data-currency", "download-data"],
  },
  "system-pooled-funds": {
    path: "/system/pooled-funds",
    faq: ["pooled-funds-not-additive", "total-un-cost", "data-currency"],
  },
  "secretariat-overview": {
    path: "/secretariat",
    faq: [
      "secretariat-three-totals",
      "extrabudgetary-four-figures",
      "unep-habitat-unodc-itc",
      "unhcr-unrwa-unwomen",
      "data-currency",
    ],
  },
  "secretariat-programme-budget": {
    path: "/secretariat/programme-budget",
    faq: [
      "secretariat-three-totals",
      "programme-vs-regular-budget",
      "unhcr-unrwa-unwomen",
      "budget-stages",
      "extrabudgetary-four-figures",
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
    faq: ["un-dpo", "budget-stages", "data-currency"],
  },
  "secretariat-peacekeeping-contributors": {
    path: "/secretariat/peacekeeping-budget/contributors",
    faq: ["country-total", "who-pays-not-paid", "un-dpo"],
  },
  "secretariat-peace-operations": {
    path: "/secretariat/peacekeeping-budget/peace-operations",
    faq: ["un-dpo", "secretariat-three-totals", "data-currency"],
  },
  "secretariat-trust-funds": {
    path: "/secretariat/trust-funds",
    faq: [
      "extrabudgetary-four-figures",
      "pooled-funds-not-additive",
      "unep-habitat-unodc-itc",
      "funding-terms",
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
  "which-number": "Which number?",
  "who-is-counted": "Who is counted?",
  "money-terms": "Money terms",
  payments: "Payments and debts",
  "using-data": "Using the data",
} as const;
