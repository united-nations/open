import type { PublicNoteId } from "../src/lib/noteIds";
import type { DatasetId } from "./datasets";

/**
 * The fixed list of charts. `ChartAbout` reads its entry.
 *
 * - `dataset`: the main source. It gives the chip label, the source link and
 *   the "Method" link.
 * - `basis` and `covers`: one short line each.
 * - `notes`: at most three public notes, in the order shown.
 *
 * Related questions are not listed here: a FAQ names its charts in its own
 * front matter (`charts:`).
 */
export interface ChartEntry {
  title: string;
  dataset: DatasetId;
  basis: string;
  covers: string;
  notes: readonly PublicNoteId[];
}

export const CHARTS = {
  "entities-treemap": {
    title: "Organizations",
    dataset: "ceb-finance",
    basis:
      "Expenditure and revenue from audited financial statements, by financial year (peacekeeping operations: July to June).",
    covers:
      "Organizations that report to CEB. Not the World Bank Group or the IMF.",
    notes: ["system-chart-grouping", "ceb-gross-totals", "nominal-usd"],
  },
  "entity-trends": {
    title: "Organization trends",
    dataset: "ceb-finance",
    basis:
      "Expenditure and revenue from audited financial statements, by financial year (peacekeeping operations: July to June).",
    covers: "Organizations that report to CEB.",
    notes: ["ceb-coverage-by-year", "gaps-are-not-zero", "nominal-usd"],
  },
  "contributors-treemap": {
    title: "Contributors",
    dataset: "ceb-finance",
    basis:
      "Revenue that organizations recorded, by contributor and financial year (peacekeeping operations: July to June).",
    covers: "Contributors to the organizations that report to CEB.",
    notes: ["ceb-revenue-not-cash", "ceb-gross-totals", "nominal-usd"],
  },
  "functions-chart": {
    title: "Functions",
    dataset: "ceb-finance",
    basis:
      "Expenditure from audited statements by function, by financial year (peacekeeping operations: July to June).",
    covers: "Organizations that report to CEB.",
    notes: ["functions-2018-classification", "ceb-gross-totals", "nominal-usd"],
  },
  "locations-map": {
    title: "Locations",
    dataset: "ceb-finance",
    basis:
      "Expenditure from audited statements by country and region, by financial year (peacekeeping operations: July to June).",
    covers: "Organizations that report to CEB.",
    notes: ["location-totals-not-allocated", "map-boundaries", "nominal-usd"],
  },
  "goals-treemap": {
    title: "Goals",
    dataset: "ceb-finance",
    basis:
      "Expenditure by Sustainable Development Goal, as accrual expenses or budgetary-basis expenditure, by financial year (peacekeeping operations: July to June).",
    covers: "Organizations that report to CEB.",
    notes: ["sdg-snapshots-not-comparable", "nominal-usd"],
  },
  "ceb-assessments": {
    title: "Assessed contributions",
    dataset: "ceb-assessments",
    basis: "Assessments voted and amounts received, by calendar year.",
    covers: "Organizations that report assessments to CEB.",
    notes: ["ceb-assessments-vs-revenue", "gaps-are-not-zero", "nominal-usd"],
  },
  "ceb-outstanding": {
    title: "Outstanding assessments",
    dataset: "ceb-outstanding",
    basis:
      "Balances each organization reports as outstanding at the end of its fiscal year.",
    covers: "Organizations that publish their financial situation.",
    notes: ["balance-ratio", "gaps-are-not-zero"],
  },
  personnel: {
    title: "Staff",
    dataset: "ceb-hr",
    basis: "Headcount on 31 December.",
    covers: "Staff of organizations that report to CEB.",
    notes: ["hr-staff-definition", "hr-dpo-not-un-dpo"],
  },
  "secretariat-overview": {
    title: "Secretariat overview",
    dataset: "arwo",
    basis: "Budget expenditure and financial-statement figures, combined.",
    covers:
      "The Secretariat with UNEP, UNODC, UN-Habitat, the International Trade Centre and the Residual Mechanism for Criminal Tribunals.",
    notes: [
      "overview-2025-sources",
      "overview-not-consolidated",
      "itc-estimate",
    ],
  },
  "programme-budget": {
    title: "Programme budget",
    dataset: "ppb",
    basis: "Budget documents: proposed, approved and expenditure.",
    covers: "The regular budget by section, with other money for context.",
    notes: ["ppb-editions", "rb-grants-to-entities", "ppb-provisional"],
  },
  "rb-contributors": {
    title: "Regular-budget contributors",
    dataset: "rb-assessments",
    basis: "Assessments for the year and paid-in-full dates.",
    covers: "The 193 Member States.",
    notes: [
      "honour-roll-full-settlement",
      "rb-outstanding-snapshot",
      "balance-ratio",
    ],
  },
  "peacekeeping-budget": {
    title: "Peacekeeping budget",
    dataset: "pk-budget",
    basis: "Budget documents: proposed, approved and expenditure.",
    covers: "Peacekeeping missions and their central support costs.",
    notes: ["fiscal-year-july-june", "untso-unmogip", "nominal-usd"],
  },
  "peacekeeping-contributors": {
    title: "Peacekeeping contributors",
    dataset: "pk-assessments",
    basis: "Net amounts assessed to each Member State.",
    covers: "Peacekeeping missions with assessments in the year.",
    notes: ["fiscal-year-july-june", "nominal-usd"],
  },
  "trust-funds": {
    title: "Extrabudgetary",
    dataset: "trust-funds",
    basis:
      "Expenditure from the audited accounts of each trust fund, by calendar year.",
    covers: "Trust funds of the UN Secretariat.",
    notes: [
      "trust-fund-schedules-scope",
      "mptf-not-additive",
      "gaps-are-not-zero",
    ],
  },
  "trust-fund-contributors": {
    title: "Extrabudgetary contributors",
    dataset: "trust-funds",
    basis: "Contributions and transfers recorded in the trust-fund accounts.",
    covers: "Trust funds of the UN Secretariat.",
    notes: [
      "trust-fund-schedules-scope",
      "overview-not-consolidated",
      "nominal-usd",
    ],
  },
  "pooled-funds": {
    title: "Pooled funds",
    dataset: "mptf",
    basis:
      "Multi-Partner Trust Fund Office: deposits, transfers and reported expenditure, by calendar year. OCHA: paid contributions and outstanding pledges by fiscal year, allocations by allocation year.",
    covers:
      "Funds that the Multi-Partner Trust Fund Office administers, and the OCHA pooled funds: the Central Emergency Response Fund (CERF) and the country-based pooled funds (CBPFs).",
    notes: ["mptf-not-additive", "nominal-usd"],
  },
} as const satisfies Record<string, ChartEntry>;

export type ChartId = keyof typeof CHARTS;

export const CHART_IDS = Object.keys(CHARTS) as ChartId[];
