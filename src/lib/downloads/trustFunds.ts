/** Table builders for the trust-fund pages. */
import { SHOW_ADDITIONAL_TRUST_FUNDS } from "@/lib/featureFlags";
import { entityShortName } from "@/lib/entities";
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
    description: "Identifier of the fund or account.",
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
    description: "Code of the Secretariat entity that the fund is assigned to.",
  },
  {
    key: "entity_mapping_status",
    type: "text",
    description:
      "How the fund gets its entity: trust_fund_crosswalk (the entity that the annual report data give the fund for that year), fund_account, unmapped (no entity for that year), not_attributed (a year before 2019, which the annual report data do not cover) or separate_financial_reporting_entity (an entity total taken from the entity’s own report).",
  },
  {
    key: "expenses_usd",
    type: "usd",
    description:
      "Total expenses of the fund for the year, in US dollars. Zero and negative amounts appear as reported.",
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
      entity_code:
        parent.entity?.relationship === "not_attributed"
          ? null
          : (parent.entity?.acronym ?? parent.code ?? parent.label),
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

/** Entities with one total from their own report, by year (see the notes). */
const SEPARATE_ENTITY_ROWS = [
  "2023: ITC, UN-Habitat, UNEP, UNODC",
  "2024: ITC, UN-Habitat, UNEP, UNODC",
  "2025: UN-Habitat, UNEP, UNODC",
];

export const trustFundExpenses: DownloadBuilder = {
  route: EXPENSES_ROUTE,
  flags: ["additionalTrustFunds"],
  notes: [
    "Each row is one trust fund, and the rows add up to the page total.",
    "A fund’s expenses can include transfers to other funds, so the same money can be counted more than once.",
    "Don’t add these figures to the programme budget or the Secretariat overview: they overlap.",
    "The schedules don’t give an entity. From 2019, each fund has the entity that the annual report data give it for that year, so a fund can change entity between years. Before 2019, funds have no entity.",
    ...(SHOW_ADDITIONAL_TRUST_FUNDS
      ? [
          "For UNEP, UNODC, UN-Habitat and ITC in 2023 and 2024, and for UNEP, UNODC and UN-Habitat in 2025, the file follows the page and gives one total per entity, taken from the entity’s own financial report (entity_mapping_status separate_financial_reporting_entity). For UNEP, UNODC and UN-Habitat this is audited expenditure without regular-budget expenses, and for ITC it is the “gross extrabudgetary expenditures” that the financial overview (chapter IV) of its financial report gives.",
          "Only 2023, 2024 and 2025 have rows for these entities. ITC has no row for 2025: its 2025 financial report does not give gross extrabudgetary expenditures. The years and entities without a row are not in the totals.",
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
    const separateByYear = new Map<unknown, string[]>();
    for (const row of rows) {
      if (row.entity_mapping_status !== "separate_financial_reporting_entity")
        continue;
      const entities = separateByYear.get(row.year) ?? [];
      entities.push(String(row.entity_code));
      separateByYear.set(row.year, entities);
    }
    const separateRows = [...separateByYear]
      .map(([year, entities]) => `${year}: ${entities.sort().join(", ")}`)
      .sort();
    if (
      SHOW_ADDITIONAL_TRUST_FUNDS &&
      separateRows.join("; ") !== SEPARATE_ENTITY_ROWS.join("; ")
    )
      throw new Error(
        `trust_fund_expenses: separate entity rows ${separateRows.join("; ")}; update the notes`,
      );
    return {
      tables: [
        {
          name: "trust_fund_expenses",
          description: "One trust fund’s expenses in one year.",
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
      "Contributor, as named on the page. Empty for adjustments and the residual.",
  },
  {
    key: "counterparty_group",
    type: "text",
    description:
      "The contributor’s group on the page: Government, Others, Mixed (several groups) or Unspecified.",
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
      "The flow’s group on the page: Government, Others, Category not reported, Inter-organizational arrangements, Internal transfers or Contributors unspecified.",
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
    description: "Code of the Secretariat entity that the fund is assigned to.",
  },
  {
    key: "entity_mapping_status",
    type: "text",
    description:
      "mapped if the annual report data give the fund an entity for that year; unresolved if they give none; not_attributed for years before 2019, which the annual report data do not cover.",
  },
  {
    key: "amount_usd",
    type: "usd",
    description:
      "Amount in US dollars, net of refunds. Negative amounts appear as reported.",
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
          entity_code:
            destination.entity_code === null
              ? null
              : entityShortName(destination.entity_code),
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
    "Rows without a contributor are either adjustments reported in the statement (row_type reported_aggregate) or the residual that the data does not allocate (row_type calculated_balance). Together with these, the rows add up to the statement’s total of contributions and transfers.",
    "Inter-organizational arrangements and internal transfers move money between funds and organizations. They are not new external funding and can count the same money a second time.",
    "The flows include transfers from the UNDP Multi-Partner Trust Fund Office (MPTF), so don’t add these figures to Pooled Funds data.",
    "The flows do not include receivables, and they are not cash receipts.",
    "From 2019, each fund has the entity that the annual report data give it for that year; before 2019, funds have no entity. The entity does not mean that a contributor paid for any particular expense.",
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
