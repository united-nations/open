export type PooledFundMetric = "deposits" | "netTransfers" | "expenditure";
export interface PooledFundAmounts {
  deposits: number | null;
  grossDeposits: number | null;
  routedDeposits: number | null;
  commitments: number | null;
  refunds: number | null;
  netTransfers: number | null;
  expenditure: number | null;
  budget: number | null;
  category?: string | null;
  typology?: string | null;
  scope?: string | null;
  /** False for a fund with no row in the fund totals (refund-only funds). */
  inFundTotals?: boolean;
  /** Category from the same fund in other years (no same-year recipient row). */
  categoryFromOtherYears?: boolean;
}
export interface PooledFundIdentity {
  id: string;
  name: string;
  url?: string;
  category: string;
  typology: string;
  scope: string;
  description?: string;
  descriptionSource?: string;
  descriptionRetrievedAt?: string;
}
export interface PooledFundContributor {
  id: string | null;
  name: string;
  portalName: string | null;
  sourceType: string | null;
  deposit: number | null;
  refund: number | null;
  commitment: number | null;
}
export interface PooledFundOrganization {
  id: string | null;
  groupId: string | null;
  name: string;
  portalName: string | null;
  netTransfers: number | null;
  expenditure: number | null;
  budget: number | null;
}
export interface PooledFundCountry {
  id: string | null;
  name: string;
  netTransfers: number | null;
  expenditure: number | null;
}
export interface PooledFundDetail extends PooledFundAmounts {
  contributors: PooledFundContributor[];
  organizations: PooledFundOrganization[];
  countries: PooledFundCountry[];
}
export interface PooledFundYearSummary {
  year: number;
  snapshotAt: string;
  totals: PooledFundAmounts;
  funds: Record<string, PooledFundAmounts>;
}
export interface PooledFundYear {
  year: number;
  snapshotAt: string;
  totals: PooledFundAmounts;
  funds: Record<string, PooledFundDetail>;
}
export interface PooledFundsIndex {
  meta: { years: number[]; snapshotAt: string; source: string };
  funds: Record<string, PooledFundIdentity>;
  annual: PooledFundYearSummary[];
}

export interface Entity {
  entity: string;
  entity_long: string;
  entity_combined: string;
  entity_description: string | null;
  entity_link: string;
  entity_link_is_un_org: number;
  system_grouping: string;
  category: string;
  un_principal_organ: string | string[];
  is_ceb_member: boolean | null;
  head_of_entity_level: string | null;
  head_of_entity_title_specific: string | null;
  head_of_entity_title_general: string | null;
  head_of_entity_name: string | null;
  head_of_entity_bio: string | null;
  head_of_entity_headshot: string | null;
  global_leadership_team_url: string | null;
  on_display: string;
  foundational_mandate: string | null;
  organizational_chart_link: string | null;
  budget_financial_reporting_link: string | null;
  results_framework_link: string | null;
  strategic_plan_link: string | null;
  annual_reports_link: string | null;
  transparency_portal_link: string | null;
  socials_linkedin: string | null;
  socials_twitter: string | null;
  socials_instagram: string | null;
  entity_news_page: string | null;
  entity_branding_page: string | null;
  entity_data_page: string | null;
  entity_logo_page: string | null;
  entity_wikipedia_page: string | null;
}

export interface Impact {
  id: number;
  entity: string;
  highlight: string;
  impact: string;
}

export interface BudgetEntry {
  entity: string;
  source: string;
  year?: number;
  amount: number;
}

export interface DonorContribution {
  donor: string;
  total: number;
  record_kind?: "reported_named" | "reported_aggregate" | "calculated_balance";
  unresolvedTotal?: number;
  financingIncomplete?: boolean;
  Assessed?: number;
  "Voluntary earmarked"?: number;
  "Voluntary un-earmarked"?: number;
  Other?: number;
  Unresolved?: number;
  /** CEB entity codes as the source rows print them. */
  source_codes?: string[];
  /** CEB contributor spellings; empty for calculated balances. */
  source_names?: string[];
  /** The CEB source leaves cells blank behind this amount: it is partial. */
  partial?: boolean;
  missingSourceCells?: number;
}

export type RegularBudgetPaymentStatus =
  | "paid_on_time"
  | "paid_late"
  | "not_paid_in_full";

export interface RegularBudgetOutstandingContributor {
  name: string;
  outstanding_amount: number;
  basis: "reported_balance" | "complete_list_complement";
}

export interface CebAssessmentOutstandingRecord {
  entity: string;
  sourceEntity: string;
  sourceRow: number;
  sourceRowOccurrence: number;
  outstanding: number | null;
  asOf: string | null;
  asOfBasis: "table_header" | "table_note" | "audited_statements" | "uncertain";
  asOfSourcePdfPage: number;
  reportedHeaderAsOf: string;
  notes: string[];
  pdfPage: number;
  rawOutstanding: string;
  dateSource?: { url: string; pdfPage: number };
  accountingBasis?: {
    kind: "gross" | "net";
    note: string;
    sourceUrl: string;
    pdfPage: number;
  };
}

export interface CebAssessmentOutstandingData {
  schemaVersion: number;
  year: number;
  currency: "USD";
  scope: string;
  source: {
    symbol: string;
    url: string;
    sha256: string;
    table: number;
    pdfPages: number[];
    notes: {
      marker: string;
      text: string;
      pdfPage: number;
      years?: number[];
    }[];
  };
  organizations: CebAssessmentOutstandingRecord[];
}

export interface RegularBudgetOutstandingData {
  meta: {
    year: number;
    as_of: string;
    currency: "USD";
    total_outstanding: number;
    reported_total: number;
    reported_total_tolerance: number;
    debtor_count: number;
    member_state_count: number;
    reconciliation_note: string | null;
    source: {
      url: string;
      page: number;
      format: "pdf" | "pptx";
      sha256: string;
    };
  };
  contributors: RegularBudgetOutstandingContributor[];
}

export interface RegularBudgetContributor {
  name: string;
  assessment_rate: number;
  assessment_amount: number;
  pdfPage?: number;
  payment_status: RegularBudgetPaymentStatus;
  payment_date: string | null;
}

export interface RegularBudgetContributorsData {
  meta: {
    year: number;
    as_of: string;
    due_date: string;
    member_state_count: number;
    assessment_total: number;
    assessment_source_control?: {
      amount: number;
      pdfPage: number;
      column: "Net contributions" | "Total contributions";
    };
    assessment_amount_column: "Net contributions" | "Total contributions";
    paid_in_full_count: number;
    paid_on_time_count: number;
    paid_late_count: number;
    not_paid_in_full_count: number;
    amount_reconciliation: {
      checked_paid_states: number;
      exact_matches: number;
      discrepancies: {
        name: string;
        honour_roll_amount: number;
        assessment_document_amount: number;
      }[];
    };
    sources: {
      assessment_document: { symbol: string; url: string };
      honour_roll: { url: string; archive_url: string };
      scale: { url: string; workbook_url: string };
    };
  };
  contributors: RegularBudgetContributor[];
}

export interface PeacekeepingMissionAssessment {
  code: string;
  name: string;
  gross_assessment: number;
  net_assessment: number;
  source_symbol: string;
  source_url: string;
  /** Direct statement PDFs when one circular is split across mandate periods. */
  source_statement_urls?: string[];
  /** Sections whose printed total includes this Member State without a row. */
  sections_without_row?: string[];
  /** Reviewed rows printed under another name; rates identify this state. */
  source_corrections?: {
    section: string;
    pdf_page: number;
    printed_name: string;
    gross: number;
    net: number;
    note: string;
  }[];
}

export interface PeacekeepingContributor {
  name: string;
  gross_assessment: number;
  net_assessment: number;
  tax_equalization_adjustment: number;
  missions: PeacekeepingMissionAssessment[];
}

export interface PeacekeepingContributorsData {
  meta: {
    stream: "pko-contributors";
    title: string;
    cycle_year: number;
    fiscal_year: string;
    /** Calendar year in which the July-June cycle ends (see lib/fiscalYears). */
    fiscal_year_end: number;
    period: string;
    currency: "USD";
    measure: "net_assessment";
    total_gross_assessment: number;
    total_net_assessment: number;
    source_page: string;
    source_documents?: {
      mission_code: string;
      mission_name: string;
      symbol: string;
      url: string;
      sections: {
        heading: string;
        label: string;
        kind: string;
        pages: number[];
        source_url?: string;
        member_pages?: Record<string, number>;
        member_amounts?: Record<string, { gross: number; net: number }>;
        sign: number;
      }[];
    }[];
    scope: string;
    coverage: {
      missions: number;
      contributors: number;
      table_sections: number;
    };
    verification: {
      member_states_per_section: number;
      country_sets_consistent: boolean;
      rates_total_100_percent: boolean;
      gross_rows_match_source_summary: boolean;
      row_rates_match_member_state?: boolean;
      mission_documents: number;
      source_rate_anomalies: {
        mission_code: string;
        symbol: string;
        section: string;
        contributor: string;
        printed_peacekeeping_rate: number;
        implied_rate_from_gross_amount: number;
        difference_percentage_points: number;
      }[];
      /** Printed section totals that include amounts without a row. */
      unitemized_in_source: {
        mission_code: string;
        symbol: string;
        section: string;
        gross: number;
        net: number;
        member_states_without_row: string[];
        pages: number[];
      }[];
    };
  };
  contributors: PeacekeepingContributor[];
}

export interface TrustFundFlow {
  group:
    | "governments"
    | "other"
    | "category_unknown"
    | "inter_organizational"
    | "internal"
    | "unitemized";
  supportingSources?: BudgetNodeSource[];
  type: string;
  label: string;
  amount_usd: number;
}

export interface TrustFundDestination {
  flows?: TrustFundFlow[];
  mapping_status?: "mapped" | "unresolved" | "not_attributed";
  supportingSources?: BudgetNodeSource[];
  fund_code: string | null;
  fund_id?: string;
  fund_name: string;
  entity_code: string | null;
  entity_name: string | null;
  entity_id: string | null;
  amount_usd: number;
}

export interface TrustFundContributor {
  flows?: TrustFundFlow[];
  name: string;
  note?: string;
  counterparty_group: "Government" | "Others" | "Mixed" | "Unspecified";
  amount_usd: number;
  positive_amount_usd: number;
  negative_amount_usd: number;
  reported_names: string[];
  destinations: TrustFundDestination[];
}

export interface TrustFundContributorsData {
  meta: {
    year: number;
    currency: "USD";
    measure: "Contributions and transfers";
    statement_total_usd: number;
    named_rows_total_usd: number;
    contributor_total_usd: number;
    mptf_voluntary_contributions_usd?: number;
    adjustment_total_usd: number;
    unallocated_residual_usd: number;
    named_row_completeness: number;
    /** Null for years without entity attribution. */
    unresolved_entity_amount_usd: number | null;
    entityAttribution?: boolean;
    source: { symbol: string; url: string };
    method_note: string;
    mapping_note: string;
  };
  contributors: TrustFundContributor[];
  adjustments: { label: string; amount_usd: number }[];
  reconciliation: {
    fund_code: string;
    statement_amount_usd: number;
    named_rows_amount_usd: number;
    residual_usd: number;
  }[];
}

export type SecretariatFundingSource =
  | "regular_budget"
  | "other_assessed"
  | "extrabudgetary";

export type SecretariatGroup =
  | "secretariat"
  | "regional"
  | "spm"
  | "pko"
  | "other"
  | "common"
  | "unallocated";

export interface SecretariatGroupDefinition {
  label: string;
  color: string;
  text_color: string;
  order: number;
  field_legend: boolean;
}

export interface SecretariatOverviewCell {
  record_ids: string[];
  amount_exact: string;
  priority_area: string;
  funding_source: SecretariatFundingSource;
  amount: number;
  /** What the amount measures (python/secretariat_ledger.py amount_basis).
   * "converted_expenditure": printed in Swiss francs, divided by the rate that
   * the budget document applies to the same year's expenditure
   * (see isConvertedAmount). */
  amountBasis?: SecretariatAmountBasis;
  /** Document that prints the amount, e.g. "A/80/6 (Sect. 13), table 13.4". */
  basisSource?: string;
}

export type SecretariatAmountBasis =
  | "budget_document_expenditure"
  | "performance_report_expenditure"
  | "financial_statement_expenses"
  | "converted_expenditure"
  | "approved_budget"
  | "preliminary_expenditure"
  | "unreconciled_expenditure"
  | "estimate";

export interface SecretariatOverviewEntity {
  name: string;
  entity_id: string | null;
  code: string;
  total: number;
  primary_priority: string;
  split_across_priorities: boolean;
  group: SecretariatGroup;
  group_basis: string;
  cells: SecretariatOverviewCell[];
}

export interface SecretariatOverviewData {
  records: import("@/lib/secretariatFlows").SecretariatRecord[];
  meta: {
    year: number;
    currency: "USD";
    measure: "expenses";
    total: number;
    priorities: string[];
    funding_sources: SecretariatFundingSource[];
    groups: Record<SecretariatGroup, SecretariatGroupDefinition>;
    funding_families: Record<string, string>;
    classification_note: string;
    source: { label: string; url: string };
  };
  entities: SecretariatOverviewEntity[];
}

export interface SecretariatMissionLocation {
  code: string;
  name: string;
  /** Map kind; the financial group is in the overview classification. */
  kind: "pko" | "spm" | "support" | "other";
  /** Budget presentation category, independent of the office mandate. */
  budgetCategory?: "field_mission" | "support_office" | "support_center";
  area: string;
  /** Broad geographic name for financial tooltips; independent of marker placement. */
  displayArea?: string;
  displayAreaSource?: string;
  areaKind: "country" | "territory" | "subnational" | "region";
  iso3: string | null;
  lat: number;
  long: number;
  certainty: "certain" | "approximate" | "contested";
  officeElsewhere?: boolean;
  note?: string;
}

export interface SecretariatEntitiesData {
  schema_version: 1;
  classification_note: string;
  /** mapKind: the kind of the entity's map location; absent without one. */
  entities: Record<
    string,
    { mapKind?: SecretariatMissionLocation["kind"]; basis: string }
  >;
  aliases: Record<string, string>;
  map_notes: {
    placement: string;
    boundary_disclaimer: string;
    kashmir_disclaimer: string;
  };
  locations: SecretariatMissionLocation[];
  excluded_from_map: Array<{ code: string; reason: string }>;
}

export interface EntityRevenue {
  total: number;
  year: number;
  by_type: Record<string, number>;
  by_donor: DonorContribution[];
  /** CEB entity codes as the source rows print them. */
  source_codes?: string[];
  /** Blank CEB control cells per financing type; those controls are partial. */
  partialControls?: Record<string, number>;
}

export interface CountryExpense {
  iso3: string;
  name: string;
  region: string;
  lat: number;
  long: number;
  total: number;
  entities: Record<string, number>;
  /** CEB entity codes as the source rows print them, by organization. */
  sourceCodes?: Record<string, string[]>;
  /** Year-scoped source scope of an organization key, e.g. "UN Secretariat incl. UN-Habitat". */
  entityLabels?: Record<string, string>;
}

export interface EntitySpendingBreakdown {
  byCountry: { name: string; iso3: string; amount: number }[];
  bySDG: { sdg: number; amount: number }[];
  /** Year-scoped scope label of the organization's location rows. */
  countryScope: string | null;
  /** The organization whose location rows include this one in the year. */
  countryIncludedIn: string | null;
}

// /secretariat page — budget-document treemaps distilled by python/12 from the
// `financial-data` release that python/12 names (RELEASE); meta.source
// records its name in each file.
// One flat node list per view; `parentId` gives the hierarchy.

/**
 * The level of the chart a node sits at. The programme budget runs
 * whole -> part -> section -> budget unit -> detail; the budget-unit tier is
 * the one the treemap draws as tiles, and it is the same kind of thing in
 * every section, which the rows below it are not.
 */
export type BudgetNodeTier =
  | "whole"
  | "part"
  | "section"
  | "budget_unit"
  | "detail"
  | "mission"
  | "class"
  | "item"
  // Peacekeeping: a separately published account below the root (support
  // account, support office, a mission without release detail).
  | "account";

export type BudgetNodeKind =
  // Programme budget: the whole, its parts and sections, then what the fascicle
  // calls the rows below them.
  | "whole"
  | "part"
  | "section"
  | "entity"
  | "programme"
  | "component"
  | "subprogramme"
  | "allocation"
  // Peacekeeping: mission, cost class, cost item, separately published account.
  | "mission"
  | "class"
  | "item"
  | "account";

/** What a budget unit is: a heading the fascicle prints, or a generated wrapper. */
export type BudgetUnitType =
  | "entity"
  | "programme"
  | "special_purpose"
  | "unassigned";

/** Why a budget unit exists, which is what decides how it may be labelled. */
export type BudgetUnitRole =
  | "source_node"
  | "section_scope"
  | "special_purpose"
  | "coverage_remainder";

/**
 * An organization the release ties to this row, from the source-evidenced
 * entity dimension. `relationship` says on what grounds: `direct_financial_entity`
 * is a heading the fascicle prints for this very row, `section_owner` is the one
 * organization the release says owns the whole section.
 */
export interface BudgetNodeEntity {
  /** Stable canonical entity identity from the source-evidenced dimension. */
  id?: string;
  name: string;
  acronym: string | null;
  relationship: string;
  evidenceUrl?: string | null;
}

export interface BudgetNodeSource {
  symbol: string;
  url: string;
  sourceCellId?: string;
  /** Signed input to the displayed calculation, in the source currency. */
  operand?: { amount: number; currency: "USD" | "CHF"; rowSign?: number };
  /** Physical PDF page, when independently located by the producer. */
  pdfPage?: number | null;
  /** Physical pages for a multi-page table or supporting records. */
  pdfPages?: number[];
  /** Optional financial context, such as funding source or fund name. */
  label?: string;
  pageStatus?: string | null;
  pdfPageScope?: "row" | "table" | "section";
  pageLocatedBy?: string | null;
  /** Displayed budget item supported by this reference. */
  budgetItem?: string;
  rowLabel: string;
  columnHeader: string;
  tableTitle?: string | null;
}

export type TrustFundSourceGroup = "volume_i" | "separate_entities";

export type BudgetFundingSource =
  | "regular_budget"
  | "other_assessed"
  | "extrabudgetary";

export type BudgetSourceLens = BudgetFundingSource | "total_all_sources";

export type BudgetMetricKey = "expenditure" | "approved" | "proposed";

export interface BudgetMetricDefinition {
  label: string;
  description: string;
  dataYear: number;
  yearOffset: number;
  total: number;
  sourceEdition?: number;
  sourceDocument?: string;
}

export interface BudgetNodeBreakdown {
  /** Sum of the displayed immediate children, where it can be tested. */
  childAmount: number | null;
  /** Parent minus immediate children. */
  difference: number | null;
  outcome: string;
  completeness?: string;
}

export interface BudgetChfConversion {
  /** Original printed PPB amount, in CHF, retained alongside its USD equivalent. */
  amount: number;
  usdEquivalent: number;
  chfPerUsd: string;
  /** Year whose rate is used: the expenditure year, or the following budget
   * year where the budget document prints no rate for the expenditure year. */
  rateYear: number;
  /** python/ppb_chf_layout.py itc_rate; data/itc-chf-expenditure-rates.json. */
  rateRule: "budget_document_expenditure_year" | "following_year_budget_rate";
  rateSource: BudgetNodeSource;
  rateMethod: string;
  year: number;
  sourceCell: string;
  source: BudgetNodeSource;
}

export interface TrustFundDescriptionText {
  text: string;
  /** UTF-16 offsets into this paragraph or list item's text. */
  links?: { start: number; end: number; href: string }[];
}

export interface BudgetNode {
  id: string;
  parentId: string | null;
  /** Which level of the chart this is. */
  tier: BudgetNodeTier;
  /** What the budget document calls the row. */
  kind: BudgetNodeKind;
  code: string | null;
  label: string;
  /**
   * Position among its siblings in the source fascicle (programme budget
   * rows below a budget unit only), e.g. A, B, C Programme of work, D.
   */
  order?: number;
  /** USD amount, including USD equivalents of any CHF source amounts. */
  amount: number;
  /**
   * Set by the page: the source publishes no value for the selected stage
   * (the amount is 0 for layout only and is shown as "Not published").
   */
  notPublished?: boolean;
  chf?: BudgetChfConversion;
  /** Source USD amount before adding the explicitly identified CHF conversion. */
  publishedUsdAmount?: number;
  /** "printed"/"directly_printed" = in the source document; otherwise derived. */
  basis: string;
  /** All-source control before UI funding filters; CHF conversion is explicit in chf. */
  allSourcesAmount?: number;
  /** Sum of the separately published RB/OA/XB values. */
  fundingBreakdownTotal?: number;
  /** allSourcesAmount minus fundingBreakdownTotal. */
  fundingDifference?: number;
  /** The same amount split by funding source, where the source publishes it. */
  values?: Partial<Record<BudgetFundingSource, number>>;
  /** The same stable PPB hierarchy valued under each published budget lens. */
  metricValues?: Partial<
    Record<BudgetMetricKey, Partial<Record<BudgetFundingSource, number>>>
  >;
  metricAmounts?: Partial<Record<BudgetMetricKey, number>>;
  /** Citations bound to the same measure, year and funding source as each value. */
  metricSources?: Partial<
    Record<
      BudgetMetricKey,
      Partial<Record<BudgetFundingSource, BudgetNodeSource[]>>
    >
  >;
  /** Source reconciliation by funding lens, retained separately from spend. */
  breakdowns?: Partial<
    Record<
      | "regular_budget"
      | "other_assessed"
      | "extrabudgetary"
      | "total_all_sources"
      | "selected_funding_sources",
      BudgetNodeBreakdown
    >
  >;
  /** Reconciliation for the funding sources currently selected in the UI. */
  breakdown?: BudgetNodeBreakdown;
  completeness?: string;
  /** The document prints this row as a lump, without itemizing it. */
  isRemainder?: boolean;
  /** Funding sources whose 0 the document prints as a dash ("–", nil). */
  printedNil?: BudgetFundingSource[];
  /** What the release says about how this figure was arrived at. */
  note?: string;
  /** Reviewed note on what this printed figure includes (e.g. commitment authority), with its source. */
  basisNote?: { text: string; symbol: string; pdfPage: number };
  /** A printed control (e.g. the Introduction section total) that differs from the amount shown; difference = printed minus shown. */
  controlDifference?: {
    control: string;
    printedAmount: number;
    difference: number;
    /** Physical PDF page of the printed control, when the exporter records it. */
    pdfPage?: number;
  };
  /** Fund purpose and authority, as printed in the selected year's schedule annex. */
  description?: string;
  descriptionBlocks?: (
    | ({ type: "paragraph" } & TrustFundDescriptionText)
    | { type: "list"; items: ({ label: string } & TrustFundDescriptionText)[] }
  )[];
  descriptionSources?: BudgetNodeSource[];
  /** Selected-year heading from the trust-fund schedule's table of contents. */
  scheduleGroup?: {
    code: string;
    label: string;
    source: BudgetNodeSource;
  };
  /** Budget units only. */
  unitType?: BudgetUnitType;
  role?: BudgetUnitRole;
  /** The organization the release ties to this row, where it names one. */
  entity?: BudgetNodeEntity;
  /** Sections only: the release's verdict on who owns the section, and why. */
  entityStatus?: string;
  entityNote?: string;
  /** PKO only. */
  mission?: string;
  costClass?: string;
  /** PKO account nodes only: the kind of account, as in peacekeepingSupplement.accounts. */
  category?: PeacekeepingBudgetAccount["category"];
  /** Producer-designated source for each numeric PPB funding lens. */
  sources?: Partial<Record<BudgetSourceLens, BudgetNodeSource>>;
  source?: BudgetNodeSource;
  /** Year-end accounting stocks, distinct from contributions and expenditure. */
  financialPosition?: {
    asOf: string;
    fundCount: number;
    scopeNote?: string;
    metrics: Array<{
      key: string;
      label: string;
      amount: number | null;
      fundsCovered: number;
      /** Sum of the funds that print the line, where only some do. */
      partialAmount?: number;
      components?: Array<{ label: string; amount: number }>;
      supportingSources: BudgetNodeSource[];
    }>;
  };
  /** Supporting references for totals derived from several source records. */
  supportingSources?: BudgetNodeSource[];
  /** Contextual documents, distinct from evidence for the selected amount. */
  referenceSources?: BudgetNodeSource[];
  sourceGroup?: TrustFundSourceGroup;
  xbEntity?: string;
  contributorScope?: string;
  detailGrouping?: boolean;
  detailRoundingDifference?: number;
  /** Net entity totals must not be drawn as a sum of gross account children. */
  chartAsAggregate?: boolean;
  sourceMeasure?: string;
  detailLabel?: string;
  contributorsAvailable?: boolean;
  /** Named-column accounts in Schedule 8.1 have no individual source fund code. */
  fundAccountType?: "mptf";
  contributorCoverageNote?: string;
  expenseReconciliation?: {
    detailTotal: number;
    eliminations: number;
    roundingDifference: number;
    entityTotal: number;
    supportingSources: BudgetNodeSource[];
  };
}

export interface BudgetCoverage {
  missionsInCycleReference?: number;
  missionsDisplayed?: number;
  displayedMissionCodes?: string[];
  missingCanonicalDetail?: string[];
  noPublishedValueForLens?: string[];
  completeness?: string;
}

/** How much of the year is covered by the release's entity dimension. */
export interface BudgetEntityDimension {
  entities: number;
  sections: number;
  relationships: number;
  printedFinancialEntities?: number;
  sectionsWithoutSingleEntity?: number;
  unresolvedPrintedFinancialEntities?: number;
  /** Budget units this portal could name, out of the units it draws. */
  namedUnits: number;
  units: number;
  producer: string;
  producerGitHead: string;
  sourceFiles: Array<{ path: string; sha256: string }>;
}

/** A node the budget document publishes only in part, so it cannot be drawn. */
export interface BudgetOmission {
  kind: BudgetNodeKind;
  code: string | null;
  label: string;
  values: Record<string, number>;
  reason: string;
  /** Id of the parent node, when the parent is published. */
  parentId?: string | null;
  /** The published node that includes this one (e.g. a combined row). */
  includedIn?: string;
}

export interface BudgetMeta {
  stream: "ppb" | "pko" | "trust_funds";
  /** Whether the tree comes from audited actuals or budget documents. */
  sourceKind?:
    | "audited"
    | "budget_document"
    | "trust_fund_schedule"
    | "mixed_trust_fund_sources";
  sourceGroups?: Array<{
    id: TrustFundSourceGroup;
    label: string;
    description: string;
    amount: number | null;
  }>;
  title: string;
  label: string;
  measure: string;
  /** Expenditure year (PPB), or the first year of the July-June cycle (PKO). */
  year: number;
  /** How the year is written: "2023", or "2024/25" for peacekeeping. */
  fiscalYear: string;
  /** PKO only: calendar year in which the July-June cycle ends (see lib/fiscalYears). */
  fiscalYearEnd?: number;
  currency: string;
  currencyNote?: string;
  publishedUsdTotal?: number;
  publishedChfTotal?: number;
  total: number;
  metrics?: Partial<Record<BudgetMetricKey, BudgetMetricDefinition>>;
  metricCoverage?: {
    budgetUnits: number;
    byMetric: Partial<Record<BudgetMetricKey, number>>;
  };
  sourceNote?: string;
  sourceEdition?: number;
  sourcePublicationYear?: number;
  sourceDocument?: string;
  scopeLabel: string;
  scopeWarning: string;
  /** True when the year publishes only some of the funding sources. */
  partial?: boolean;
  /** Trust funds: false for years without entity attribution (no entity grouping). */
  entityAttribution?: boolean;
  fundingStates?: Record<string, string>;
  edition?: number;
  cycle?: number;
  documentSymbol?: string | null;
  documentUrl?: string | null;
  fundingSources?: string[];
  /** Dataset-specific display names for the shared funding-source keys. */
  fundingLabels?: Record<string, string>;
  costClasses?: Record<string, string>;
  missionNames?: Record<string, string>;
  coverage?: BudgetCoverage;
  /** Source-evidenced organization lookup for every displayed PPB edition. */
  entityDimension?: BudgetEntityDimension | null;
  omitted?: BudgetOmission[];
  /** PKO only: views of the same fiscal lens from earlier release cycles that this view replaces. */
  supersedes?: Array<{ cycle: number; total: number }>;
  /** PPB proposed only: the one recosting basis of the edition's proposed estimates. */
  basis?: {
    recosting: string;
    label: string;
    rowsOnOtherBasisOnly: string[];
    /** Rows (Sect. 3 special political missions) that use a requirements column without a recosting split. */
    requirementsRows?: {
      count: number;
      measure: string;
      control: {
        nodeId: string;
        symbol: string;
        table: string;
        column: string;
        pdfPage: number;
        amount: number;
      } | null;
      note: string;
    };
  };
  /** PPB approved/proposed only: expenditure-tree nodes with no value for this stage, left out of the file. */
  prunedNodes?: Array<{ id: string; parentId: string | null; label: string }>;
  verification?: Record<string, string>;
  source: {
    /** A data release is named only; a source document also has its publisher and URL. */
    repo?: string;
    release: string;
    url?: string;
    /** Release manifest checksum and verification state (budget documents). */
    manifestSha256?: string;
    dataVerification?: string;
    releaseIntegrity?: string;
    verification?: {
      verdict: string;
      artifactKind: string;
      verificationRunId: string;
      producerGitHead: string;
      reviewedException?: string;
    };
  };
}

export interface BudgetData {
  meta: BudgetMeta;
  nodes: BudgetNode[];
  peacekeepingSupplement?: {
    accounts: PeacekeepingBudgetAccount[];
    publishedTotal: { amount: number; source: BudgetNodeSource };
    inKind?: { amount: number; source: BudgetNodeSource };
    adjustments?: Array<{
      amount: number;
      previous: BudgetNodeSource;
      source: BudgetNodeSource;
    }>;
  };
}

export interface PeacekeepingBudgetAccount {
  code: string;
  label: string;
  category: "pko" | "support_office" | "support" | "support_account";
  amount: number;
  source: BudgetNodeSource;
  note?: string;
  breakdown: Array<{ label: string; amount: number; source: BudgetNodeSource }>;
}

/** Separately reported donor measures are never added to Volume I revenue. */
export interface XBContributorRow {
  name: string;
  amount: number;
  sources: BudgetNodeSource[];
  grouped?: boolean;
  needsReview?: boolean;
  components: Array<{
    id: string;
    label: string;
    amount: number;
    sources: BudgetNodeSource[];
  }>;
}
export interface XBContributorSeries {
  entity: string;
  year: number;
  scope: string;
  scopeLabel: string;
  measure: string;
  coverage: string;
  rows: XBContributorRow[];
  otherCategories: XBContributorRow[];
  contributorTotal: number;
  reportedTotal: number | null;
  rowTotal: number;
  difference: number | null;
  /** The printed rows do not add to the printed total by rounding only. */
  differenceIsRounding?: boolean;
  notes: string[];
  sources: BudgetNodeSource[];
}
export interface XBContributorsData {
  schemaVersion: number;
  series: XBContributorSeries[];
}

export type CebAssessmentRow = [
  entity: string,
  assessed: number | null,
  current: number | null,
  prior: number | null,
];

export interface CebAssessmentContributor {
  id: string;
  name: string;
  aliases: string[];
  rows: CebAssessmentRow[];
  /** CEB entity codes as the workbook prints them, by organization. */
  sourceCodes?: Record<string, string[]>;
}

export interface CebAssessmentsData {
  year: number;
  source: string;
  sha256: string;
  contributors: CebAssessmentContributor[];
}

/** Side-by-side context for the pooled funds overview; sources are never summed. */
export interface PooledFundsOverviewData {
  meta: {
    mptfSnapshotAt: string;
    ochaSnapshotAt: string;
    sharedFunds: Record<string, string>;
  };
  portfolios: {
    year: number;
    mptfDeposits: number | null;
    ochaPaid: number | null;
    sharedDeposits: number | null;
  }[];
}
