/** Table builders for the trust-fund pages. */
import { SHOW_ADDITIONAL_TRUST_FUNDS } from "@/lib/featureFlags";
import {
  isTrustFundAccountingNode,
  TRUST_FUND_CONTRIBUTOR_GROUP_STYLES,
  trustFundReportingData,
} from "@/lib/trustFundReporting";
import {
  checkControl,
  label,
  routeYears,
  singlePage,
  sum,
} from "@/lib/downloads/secretariatCommon";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
  type RowType,
} from "@/lib/downloads/types";
import type {
  BudgetData,
  BudgetNode,
  BudgetNodeSource,
  TrustFundContributorsData,
  TrustFundFlow,
} from "@/types";

const EXPENSES_ROUTE = "/secretariat/trust-funds";
const CONTRIBUTIONS_ROUTE = "/secretariat/trust-funds/contributors";

const SOURCE_COLUMNS: readonly Column[] = [
  {
    key: "source_document",
    type: "text",
    description: "Document that prints the figure.",
  },
  { key: "source_url", type: "text", description: "Link to the document." },
  {
    key: "source_page",
    type: "integer",
    description: "Page of the PDF that prints the figure.",
  },
  {
    key: "source_table",
    type: "text",
    description: "Schedule or table of the document.",
  },
];

function sourceCells(source: BudgetNodeSource | undefined) {
  return {
    source_document: source?.symbol ?? null,
    source_url: source?.url ?? null,
    source_page: singlePage(source),
    source_table: source?.tableTitle ?? null,
  };
}

/** One reference for the row; several only if they share document, page and table. */
function oneSource(
  sources: readonly BudgetNodeSource[] | undefined,
  what: string,
) {
  if (!sources?.length) return undefined;
  const cells = sources.map(sourceCells);
  if (cells.some((cell) => JSON.stringify(cell) !== JSON.stringify(cells[0])))
    throw new Error(`${what}: references on different pages`);
  return sources[0];
}

const EXPENSE_COLUMNS: readonly Column[] = [
  { key: "year", type: "year", description: "Calendar year." },
  {
    key: "fund_id",
    type: "text",
    description: "Open UN identifier of the fund or account.",
  },
  {
    key: "fund_code",
    type: "text",
    description:
      "Fund code in the schedules. Empty for accounts that the source names only in a column heading (for example MPTF accounts in Schedule 8.1).",
  },
  { key: "fund_name", type: "text", description: "Name of the fund." },
  {
    key: "schedule_group_code",
    type: "text",
    description: "Number of the schedule group in the table of contents.",
  },
  {
    key: "schedule_group",
    type: "text",
    description:
      "Schedule group of the fund for the year, for example Political affairs.",
  },
  {
    key: "entity_code",
    type: "text",
    description:
      "Code of the Secretariat entity that Open UN assigns the fund to.",
  },
  {
    key: "entity_mapping_status",
    type: "text",
    description:
      "How the fund gets its entity: trust_fund_crosswalk (Open UN list of funds and entities), fund_account, unmapped (no verified entity), or separate_financial_reporting_entity (an entity total from its own report).",
  },
  {
    key: "expenses_usd",
    type: "usd",
    description:
      "Total expenses of the fund for the year, in US dollars. Zero and negative amounts are as reported.",
  },
  ROW_TYPE_COLUMN,
  ...SOURCE_COLUMNS,
];

function expenseRows(raw: BudgetData, year: number): Row[] {
  const file = `budget-trust-funds-${year}`;
  const data = trustFundReportingData(raw);
  if (data.meta.stream !== "trust_funds" || data.meta.year !== year)
    throw new Error(`${file}: unexpected meta`);
  const byId = new Map(data.nodes.map((node) => [node.id, node]));
  const roots = data.nodes.filter((node) => node.parentId === null);
  if (roots.length !== 1) throw new Error(`${file}: ${roots.length} roots`);
  const funds = data.nodes.filter(isTrustFundAccountingNode);
  const rows = funds.map((node): Row => {
    const parent: BudgetNode | undefined = node.chartAsAggregate
      ? node
      : node.parentId
        ? byId.get(node.parentId)
        : undefined;
    if (!parent) throw new Error(`${file} ${node.id}: no entity`);
    let rowType: RowType;
    if (node.basis === "directly_printed") rowType = "reported_named";
    else if (node.chartAsAggregate) rowType = "derived_total";
    else throw new Error(`${file} ${node.id}: basis ${node.basis}`);
    if (!node.chartAsAggregate && !node.scheduleGroup)
      throw new Error(`${file} ${node.id}: no schedule group`);
    return {
      year,
      fund_id: node.id,
      fund_code: node.code,
      fund_name: node.label,
      schedule_group_code: node.scheduleGroup?.code ?? null,
      schedule_group: node.scheduleGroup?.label ?? null,
      entity_code: parent.entity?.acronym ?? parent.code ?? parent.label,
      entity_mapping_status: parent.entity?.relationship ?? null,
      expenses_usd: cents(node.amount),
      row_type: rowType,
      ...sourceCells(
        node.chartAsAggregate
          ? node.source
          : (oneSource(node.supportingSources, `${file} ${node.id}`) ??
              node.source),
      ),
    };
  });
  // Control: the fund rows add up to the page total.
  checkControl(
    `${file}: funds`,
    sum(funds.map((node) => node.amount)),
    roots[0].amount,
  );
  checkControl(`${file}: meta.total`, roots[0].amount, data.meta.total);
  return rows;
}

export const trustFundExpenses: DownloadBuilder = {
  route: EXPENSES_ROUTE,
  flags: ["additionalTrustFunds"],
  notes: [
    "Each row is one trust fund. The rows add up to the total of the page.",
    "Expenses of a fund can include transfers to other funds. Transfers between funds can count the same money more than once.",
    "Do not add these figures to the programme budget or the Secretariat overview: they overlap.",
    "The entity of a fund is an Open UN assignment, not part of the schedules.",
    ...(SHOW_ADDITIONAL_TRUST_FUNDS
      ? [
          "For UNEP, UNODC, UN-Habitat and ITC in 2023 and 2024, the file gives one total for each entity from its own financial report, as the page does (entity_mapping_status separate_financial_reporting_entity). UNEP, UNODC and UN-Habitat: audited expenditure without regular-budget expenses. ITC: gross extrabudgetary programme delivery.",
        ]
      : []),
  ],
  build(reader) {
    const rows: Row[] = [];
    const sources = new Set<string>();
    for (const year of routeYears(EXPENSES_ROUTE).years) {
      const data = reader.json<BudgetData>(`budget-trust-funds-${year}.json`);
      if (data.meta.documentSymbol)
        sources.add(
          `${year}: ${data.meta.documentSymbol}${data.meta.documentUrl ? ` (${data.meta.documentUrl})` : ""}`,
        );
      rows.push(...expenseRows(data, year));
    }
    return {
      tables: [
        {
          name: "trust_fund_expenses",
          description: "The expenses of one trust fund in one year.",
          columns: EXPENSE_COLUMNS,
          rows,
        },
      ],
      sourceDates: [...sources].map((value) => ({
        label: "Financial statements",
        value,
      })),
    };
  },
};

const FLOW_TYPES: Record<string, string> = {
  voluntary_contribution: "Voluntary contributions",
  other_transfer_allocation_contributions:
    "Other transfers and allocations: contributions",
  other_transfer_allocation_internal_transfers:
    "Other transfers and allocations: internal transfers",
};

const FLOW_GROUP_LABELS: Record<TrustFundFlow["group"], string> =
  Object.fromEntries(
    Object.entries(TRUST_FUND_CONTRIBUTOR_GROUP_STYLES).map(([key, style]) => [
      key,
      style.label,
    ]),
  ) as Record<TrustFundFlow["group"], string>;

const CONTRIBUTION_COLUMNS: readonly Column[] = [
  { key: "year", type: "year", description: "Calendar year." },
  {
    key: "contributor",
    type: "text",
    description:
      "Contributor, as the page names it. Empty for adjustments and the residual.",
  },
  {
    key: "counterparty_group",
    type: "text",
    description:
      "Group of the contributor on the page: Government, Others, Mixed (several groups) or Unspecified.",
  },
  {
    key: "flow_type",
    type: "text",
    description:
      "Line of the schedule: Voluntary contributions, or Other transfers and allocations (contributions or internal transfers).",
  },
  {
    key: "flow_group",
    type: "text",
    description:
      "Group of the flow on the page: Government, Others, Category not reported, Inter-organizational arrangements, Internal transfers or Contributors unspecified.",
  },
  {
    key: "fund_code",
    type: "text",
    description:
      "Code of the fund that receives the flow. Empty for MPTF accounts without a fund code.",
  },
  {
    key: "fund_name",
    type: "text",
    description: "Name of the fund, or the label of an adjustment.",
  },
  {
    key: "entity_code",
    type: "text",
    description:
      "Code of the Secretariat entity that Open UN assigns the fund to.",
  },
  {
    key: "entity_mapping_status",
    type: "text",
    description:
      "mapped if the fund has a verified entity; unresolved if it has none.",
  },
  {
    key: "amount_usd",
    type: "usd",
    description:
      "Amount in US dollars, net of refunds. Negative amounts are as reported.",
  },
  ROW_TYPE_COLUMN,
  ...SOURCE_COLUMNS,
];

function contributionRows(data: TrustFundContributorsData, year: number) {
  const file = `trust-fund-contributors-${year}`;
  const { meta } = data;
  if (meta.year !== year) throw new Error(`${file}: meta.year ${meta.year}`);
  const rows: Row[] = [];
  let flows = 0;
  for (const contributor of data.contributors) {
    for (const destination of contributor.destinations) {
      if (!destination.flows?.length)
        throw new Error(`${file} ${contributor.name}: a fund has no flows`);
      checkControl(
        `${file} ${contributor.name} ${destination.fund_name}: flows`,
        sum(destination.flows.map((flow) => flow.amount_usd)),
        destination.amount_usd,
      );
      for (const flow of destination.flows) {
        flows += flow.amount_usd;
        rows.push({
          year,
          contributor: contributor.name,
          counterparty_group: contributor.counterparty_group,
          flow_type: label(FLOW_TYPES, flow.type, "flow type"),
          flow_group: label(FLOW_GROUP_LABELS, flow.group, "flow group"),
          fund_code: destination.fund_code,
          fund_name: destination.fund_name,
          entity_code: destination.entity_code,
          entity_mapping_status: destination.mapping_status ?? null,
          amount_usd: cents(flow.amount_usd),
          row_type:
            flow.group === "unitemized"
              ? "reported_aggregate"
              : "reported_named",
          ...sourceCells(
            oneSource(
              flow.supportingSources,
              `${file} ${contributor.name} ${destination.fund_name}`,
            ),
          ),
        });
      }
    }
  }
  checkControl(
    `${file}: contributor_total_usd`,
    flows,
    meta.contributor_total_usd,
  );

  const reconciliation = {
    year,
    contributor: null,
    counterparty_group: null,
    flow_type: null,
    flow_group: null,
    fund_code: null,
    entity_code: null,
    entity_mapping_status: null,
    source_document: meta.source.symbol,
    source_url: meta.source.url,
    source_page: null,
    source_table: null,
  };
  for (const adjustment of data.adjustments)
    rows.push({
      ...reconciliation,
      fund_name: adjustment.label,
      amount_usd: cents(adjustment.amount_usd),
      row_type: "reported_aggregate",
    });
  checkControl(
    `${file}: adjustment_total_usd`,
    sum(data.adjustments.map((item) => item.amount_usd)),
    meta.adjustment_total_usd,
  );
  if (meta.unallocated_residual_usd !== 0)
    rows.push({
      ...reconciliation,
      fund_name: "Residual not allocated to contributors",
      amount_usd: cents(meta.unallocated_residual_usd),
      row_type: "calculated_balance",
    });

  // Control: all rows add up to the statement total.
  checkControl(
    `${file}: statement_total_usd`,
    flows + meta.adjustment_total_usd + meta.unallocated_residual_usd,
    meta.statement_total_usd,
  );
  return rows;
}

export const trustFundContributions: DownloadBuilder = {
  route: CONTRIBUTIONS_ROUTE,
  notes: [
    "Each row is one flow from one contributor to one fund in one year. The page total is the sum of the contributor rows.",
    "Rows without a contributor are adjustments that the statement reports (row_type reported_aggregate) and the residual that the data does not allocate (row_type calculated_balance). With them, the rows add up to the total of contributions and transfers in the statement.",
    "Inter-organizational arrangements and internal transfers move money between funds and organizations. They can count the same money again. They are not new external funding.",
    "The flows include transfers from the UNDP Multi-Partner Trust Fund Office (MPTF). Do not add these figures to Pooled Funds data.",
    "Receivables are not included. The flows are not cash receipts.",
    "The entity of a fund is an Open UN assignment. It does not show that a contributor paid for a particular expense.",
  ],
  build(reader) {
    const rows: Row[] = [];
    const sources = new Set<string>();
    for (const year of routeYears(CONTRIBUTIONS_ROUTE).years) {
      const data = reader.json<TrustFundContributorsData>(
        `trust-fund-contributors-${year}.json`,
      );
      sources.add(
        `${year}: ${data.meta.source.symbol} (${data.meta.source.url})`,
      );
      rows.push(...contributionRows(data, year));
    }
    return {
      tables: [
        {
          name: "trust_fund_contributions",
          description:
            "One flow from one contributor to one trust fund in one year, or one reconciliation amount.",
          columns: CONTRIBUTION_COLUMNS,
          rows,
        },
      ],
      sourceDates: [...sources].map((value) => ({
        label: "Financial statements",
        value,
      })),
    };
  },
};
