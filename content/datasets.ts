/**
 * The fixed list of datasets that notes and charts refer to.
 *
 * `label` is the short source name on a chart's "About" chip. Three are
 * fixed: Accounts (CEB), Expenditure (Secretariat overview) and Budget report
 * (programme budget). Change a label here, nowhere else.
 *
 * `method` is the anchor of the dataset's methodology section on About.
 */
export const DATASETS = {
  "ceb-finance": {
    label: "Accounts",
    name: "CEB Financial Statistics",
    href: "https://unsceb.org/statistics/financial-statistics/",
    method: "/about/#ceb-methodology",
  },
  "ceb-hr": {
    label: "Staff",
    name: "CEB Human Resources Statistics",
    href: "https://unsceb.org/statistics/human-resources-statistics/",
    method: "/about/#personnel-methodology",
  },
  "ceb-assessments": {
    label: "Assessments",
    name: "CEB Financial Statistics on assessments voted and received",
    href: "https://unsceb.org/statistics/financial-statistics/",
    method: "/about/#ceb-assessments",
  },
  "ceb-outstanding": {
    label: "Balances",
    name: "CEB reports on the financial situation of organizations",
    href: "https://unsceb.org/statistics/financial-statistics/",
    method: "/about/#ceb-assessments",
  },
  uninfo: {
    label: "Cooperation Frameworks",
    name: "UNINFO",
    href: "https://uninfo.org/",
    method: "/about/#uninfo-methodology",
  },
  arwo: {
    label: "Expenditure",
    name: "Secretariat annual report data",
    href: "https://www.un.org/en/annualreport",
    method: "/about/#secretariat-overview",
  },
  ppb: {
    label: "Budget report",
    name: "Proposed programme budget documents",
    href: "https://www.un.org/en/ga/fifth/81/ppb2027.shtml",
    method: "/about/#secretariat-programme-budget",
  },
  "rb-assessments": {
    label: "Assessments",
    name: "UN regular-budget assessment circulars",
    href: "https://www.un.org/en/ga/contributions/budget.shtml",
    method: "/about/#secretariat-programme-budget-contributors",
  },
  "rb-honour-roll": {
    label: "Honour roll",
    name: "Regular-budget honour roll",
    href: "https://www.un.org/en/ga/contributions/honourroll.shtml",
    method: "/about/#secretariat-programme-budget-contributors",
  },
  "rb-outstanding": {
    label: "Balances",
    name: "UN financial situation presentations",
    href: "https://www.un.org/en/ga/contributions/financial.shtml",
    method: "/about/#secretariat-programme-budget-contributors",
  },
  "pk-budget": {
    label: "Budget report",
    name: "Peacekeeping budget and performance reports",
    href: "https://research.un.org/en/docs/peacekeeping",
    method: "/about/#secretariat-peacekeeping-budget",
  },
  "pk-assessments": {
    label: "Assessments",
    name: "UN peacekeeping assessment circulars",
    href: "https://www.un.org/en/ga/contributions/peacekeeping.shtml",
    method: "/about/#secretariat-peacekeeping-contributors",
  },
  "trust-funds": {
    label: "Trust fund accounts",
    name: "Audited schedules of individual trust funds",
    href: "https://digitallibrary.un.org/search?ln=en&p=schedule%20of%20individual%20trust%20funds",
    method: "/about/#secretariat-trust-funds",
  },
  "xb-separate": {
    label: "Entity reports",
    name: "Financial reports of UNEP, UNODC, UN-Habitat and the International Trade Centre",
    href: "https://www.un.org/en/ga/fifth/81/ppb2027.shtml",
    method: "/about/#secretariat-trust-funds",
  },
  mptf: {
    label: "Pooled funds",
    name: "Multi-Partner Trust Fund Office Gateway",
    href: "https://mptf.undp.org/",
    method: "/about/#pooled-funds-methodology",
  },
  maps: {
    label: "Map",
    name: "UN geospatial boundaries",
    href: "https://www.un.org/geospatial/",
    method: "/about/#disclaimer",
  },
  site: {
    label: "Portal",
    name: "UN Transparency Portal",
    href: "/about/",
    method: "/about/",
  },
} as const satisfies Record<
  string,
  { label: string; name: string; href: string; method: string }
>;

export type DatasetId = keyof typeof DATASETS;

export const DATASET_IDS = Object.keys(DATASETS) as DatasetId[];
