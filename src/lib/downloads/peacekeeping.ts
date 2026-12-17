/** Table builders for the peacekeeping budget and assessment pages. */
import { COST_CLASS_KEYS, COST_CLASS_LABELS } from "@/lib/budgetGroupings";
import type { BudgetStage } from "@/lib/globalYear";
import {
  cycleLabel,
  peacekeepingKey,
  pkoFiscalYear,
  type PkoDataset,
} from "@/lib/fiscalYears";
import {
  peacekeepingAccountKind,
  peacekeepingBudgetRowNodes,
  peacekeepingMissionCode,
  resolvePeacekeepingLocation,
} from "@/lib/peacekeepingBudgetRows";
import {
  checkControl,
  pageList,
  routeStageYears,
  routeYears,
  STAGES,
  sum,
} from "@/lib/downloads/secretariatCommon";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DataReader,
  type DownloadBuilder,
  type Row,
  type RowType,
} from "@/lib/downloads/types";
import type {
  BudgetData,
  BudgetNode,
  BudgetNodeSource,
  PeacekeepingBudgetAccount,
  PeacekeepingContributorsData,
  SecretariatEntitiesData,
} from "@/types";

/** "2022/23–2026/27": the first and last financial years of the rows. */
function cycleCoverage(rows: readonly Row[]): string {
  const ends = rows
    .map((row) => row.cycle_end)
    .filter((value): value is number => typeof value === "number");
  if (!ends.length) throw new Error("Peacekeeping download: no cycle_end");
  const first = cycleLabel(ends.reduce((a, b) => Math.min(a, b)));
  const last = cycleLabel(ends.reduce((a, b) => Math.max(a, b)));
  return first === last ? first : `${first}–${last}`;
}

const BUDGET_ROUTE = "/secretariat/peacekeeping-budget";
const ASSESSMENTS_ROUTE = "/secretariat/peacekeeping-budget/contributors";

const MEASURES: Record<BudgetStage, string> = {
  expenditure: "expenditure",
  approved: "appropriation",
  proposed: "proposed",
};

type AccountKind = PeacekeepingBudgetAccount["category"];

const ACCOUNT_KIND_LABELS: Record<AccountKind, string> = {
  pko: "Peacekeeping mission",
  support_office: "Support office",
  support: "Service centre",
  support_account: "Peacekeeping support account",
};

const CYCLE_COLUMNS: readonly Column[] = [
  {
    key: "cycle",
    type: "text",
    description: "Financial year from 1 July to 30 June, for example 2024/25.",
  },
  {
    key: "cycle_start",
    type: "year",
    description: "Calendar year in which the financial year starts (1 July).",
  },
  {
    key: "cycle_end",
    type: "year",
    description:
      "Calendar year in which the financial year ends (30 June). The page and its year selector use this year.",
  },
];

const BUDGET_COLUMNS: readonly Column[] = [
  {
    key: "stage",
    type: "text",
    description:
      "Budget stage: proposed, approved or expenditure. Each stage comes from different documents.",
  },
  ...CYCLE_COLUMNS,
  {
    key: "account_code",
    type: "text",
    description:
      "Code of the mission or account, for example UNMISS or PK-SUPPORT (support account).",
  },
  {
    key: "account_name",
    type: "text",
    description: "Name of the mission or account.",
  },
  {
    key: "account_kind",
    type: "text",
    description:
      "Peacekeeping mission, Support office, Service centre or Peacekeeping support account, as grouped on the page.",
  },
  {
    key: "level",
    type: "text",
    description:
      "mission or account for the total of one mission or account (these rows add up to the page total); cost_class and item for parts of a mission; account_breakdown for parts of an account; published_total, published_total_adjustment and in_kind for memo rows.",
  },
  {
    key: "cost_class",
    type: "text",
    description:
      "Military and police personnel, Civilian personnel or Operational costs. Filled for cost_class and item rows.",
  },
  {
    key: "item",
    type: "text",
    description: "Name of the cost item or the part of an account.",
  },
  {
    key: "amount_usd",
    type: "usd",
    description:
      "Gross amount in US dollars: proposed or approved resources, or expenditure.",
  },
  ROW_TYPE_COLUMN,
  {
    key: "source_document",
    type: "text",
    description: "Symbol of the document that prints the figure.",
  },
  { key: "source_url", type: "text", description: "Link to the document." },
  {
    key: "source_pages",
    type: "text",
    description: "PDF pages that print the figure, separated by “; ”.",
  },
  {
    key: "source_row_label",
    type: "text",
    description: "Row label in the document’s table.",
  },
];

function sourceCells(source: BudgetNodeSource | undefined) {
  return {
    source_document: source?.symbol ?? null,
    source_url: source?.url ?? null,
    source_pages: pageList(source),
    source_row_label: source?.rowLabel ?? null,
  };
}

/** "directly_printed" figures are in the source; every row here is one. */
function printedRowType(node: BudgetNode): RowType {
  if (node.basis !== "directly_printed")
    throw new Error(`Peacekeeping ${node.id}: basis ${node.basis}`);
  return "reported_named";
}

function budgetRows(
  data: BudgetData,
  stage: BudgetStage,
  key: number,
  entities: SecretariatEntitiesData,
): Row[] {
  const file = `budget-pko-${stage}-${key}`;
  const { meta } = data;
  const cycle = pkoFiscalYear(`budget-pko-${stage}` as PkoDataset, key);
  if (
    meta.stream !== "pko" ||
    meta.year !== key ||
    meta.measure !== MEASURES[stage] ||
    meta.fiscalYearEnd !== cycle.end
  )
    throw new Error(`${file}: unexpected meta`);
  const supplement = data.peacekeepingSupplement;
  if (!supplement) throw new Error(`${file}: no peacekeepingSupplement`);

  const base = {
    stage,
    cycle: cycle.label,
    cycle_start: cycle.start,
    cycle_end: cycle.end,
  };
  const { missions, accounts } = peacekeepingBudgetRowNodes(data);
  const classNodes = data.nodes.filter((node) => node.tier === "class");
  const itemNodes = data.nodes.filter((node) => node.tier === "item");
  for (const node of data.nodes) {
    if (!["whole", "mission", "class", "item", "account"].includes(node.tier))
      throw new Error(`${file}: unexpected tier ${node.tier}`);
    // Account nodes repeat the supplement accounts in the tree, so that the
    // root equals meta.total; the rows below come from the supplement.
    if (
      node.tier === "account" &&
      !accounts.some(
        (account) =>
          account.code === node.code && account.amount === node.amount,
      )
    )
      throw new Error(`${file}: account node ${node.id} has no account`);
  }

  // The page's rows: one for each mission and account, largest first.
  const top = [
    ...missions.map((node) => ({
      code: peacekeepingMissionCode(node),
      amount: node.amount,
      node,
      account: undefined,
    })),
    ...accounts.map((account) => ({
      code: account.code,
      amount: account.amount,
      node: undefined,
      account,
    })),
  ].sort((a, b) => b.amount - a.amount || a.code.localeCompare(b.code));

  const rows: Row[] = [];
  for (const { code, node, account } of top) {
    if (node) {
      const kind = peacekeepingAccountKind(
        code,
        resolvePeacekeepingLocation(code, entities),
      );
      const mission = {
        ...base,
        account_code: code,
        account_name: node.label,
        account_kind: ACCOUNT_KIND_LABELS[kind],
      };
      rows.push({
        ...mission,
        level: "mission",
        cost_class: null,
        item: null,
        amount_usd: cents(node.amount),
        row_type: printedRowType(node),
        ...sourceCells(node.source),
      });
      for (const costClass of COST_CLASS_KEYS) {
        const classes = classNodes.filter(
          (item) => item.mission === code && item.costClass === costClass,
        );
        if (classes.length > 1)
          throw new Error(`${file}: ${code} has two ${costClass} rows`);
        const classNode = classes[0];
        const items = itemNodes
          .filter(
            (item) => item.mission === code && item.costClass === costClass,
          )
          .sort(
            (a, b) => b.amount - a.amount || a.label.localeCompare(b.label),
          );
        if (!classNode) {
          if (items.length)
            throw new Error(`${file}: ${code} ${costClass} items, no class`);
          continue;
        }
        const classLabel = COST_CLASS_LABELS[costClass];
        rows.push({
          ...mission,
          level: "cost_class",
          cost_class: classLabel,
          item: null,
          amount_usd: cents(classNode.amount),
          row_type: printedRowType(classNode),
          ...sourceCells(classNode.source),
        });
        for (const item of items)
          rows.push({
            ...mission,
            level: "item",
            cost_class: classLabel,
            item: item.label,
            amount_usd: cents(item.amount),
            row_type: printedRowType(item),
            ...sourceCells(item.source),
          });
      }
    } else if (account) {
      const kind = ACCOUNT_KIND_LABELS[account.category];
      if (!kind)
        throw new Error(`${file}: unknown account ${account.category}`);
      const accountCells = {
        ...base,
        account_code: account.code,
        account_name: account.label,
        account_kind: kind,
      };
      rows.push({
        ...accountCells,
        level: "account",
        cost_class: null,
        item: null,
        amount_usd: cents(account.amount),
        row_type: "reported_named",
        ...sourceCells(account.source),
      });
      for (const part of account.breakdown)
        rows.push({
          ...accountCells,
          level: "account_breakdown",
          cost_class: null,
          item: part.label,
          amount_usd: cents(part.amount),
          row_type: "reported_named",
          ...sourceCells(part.source),
        });
      if (account.breakdown.length)
        checkControl(
          `${file} ${account.code}: breakdown`,
          sum(account.breakdown.map((part) => part.amount)),
          account.amount,
        );
    }
  }

  // Control: the mission and account rows add up to the page total.
  const total = sum(top.map((row) => row.amount));
  checkControl(`${file}: mission and account rows`, total, meta.total);

  // Memo rows: the published total where it differs, and in-kind amounts.
  const memo = {
    ...base,
    account_code: null,
    account_kind: null,
    cost_class: null,
    item: null,
    row_type: "memo",
  };
  const adjustments = supplement.adjustments ?? [];
  checkControl(
    `${file}: published total and adjustments`,
    supplement.publishedTotal.amount +
      sum(adjustments.map((item) => item.amount)),
    meta.total,
  );
  if (adjustments.length) {
    rows.push({
      ...memo,
      account_name: "Total as published",
      level: "published_total",
      amount_usd: cents(supplement.publishedTotal.amount),
      ...sourceCells(supplement.publishedTotal.source),
    });
    for (const adjustment of adjustments)
      rows.push({
        ...memo,
        account_name: `Change to the published total: ${adjustment.source.rowLabel} (${adjustment.source.symbol}) in place of ${adjustment.previous.columnHeader} (${adjustment.previous.symbol})`,
        level: "published_total_adjustment",
        amount_usd: cents(adjustment.amount),
        ...sourceCells(adjustment.source),
      });
  }
  if (supplement.inKind)
    rows.push({
      ...memo,
      account_name: "Voluntary contributions in kind",
      level: "in_kind",
      amount_usd: cents(supplement.inKind.amount),
      ...sourceCells(supplement.inKind.source),
    });
  return rows;
}

export const peacekeepingBudget: DownloadBuilder = {
  route: BUDGET_ROUTE,
  notes: [
    "Only the rows with level mission or account add up to the page total. Cost classes and items are parts of a mission, and account_breakdown rows are parts of an account, so don’t add rows from different levels or stages.",
    "Where the source publishes an account separately for a mission (for example UNMISS in 2023/24), the account row replaces the mission row, as it does on the page. The file then leaves out that mission’s cost classes so that no amount counts twice.",
    "Rows with row_type memo are not part of the total. They are voluntary contributions in kind and a published total that a later decision changed (2025/26 approved: the final appropriation for the United Nations Support Office in Haiti).",
    "The data files are keyed by the year in which the financial year starts. The page and its year selector use the year in which it ends (cycle_end).",
  ],
  build(reader) {
    const entities = reader.json<SecretariatEntitiesData>(
      "secretariat-entities.json",
    );
    const rows: Row[] = [];
    const releases = new Set<string>();
    for (const stage of STAGES) {
      for (const calendarYear of routeStageYears(BUDGET_ROUTE, stage)) {
        const key = peacekeepingKey(calendarYear);
        const data = reader.json<BudgetData>(`budget-pko-${stage}-${key}.json`);
        const { release, url } = data.meta.source;
        releases.add(url ? `${release}: ${url}` : release);
        rows.push(...budgetRows(data, stage, key, entities));
      }
    }
    return {
      coverage: cycleCoverage(rows),
      tables: [
        {
          name: "peacekeeping_budget",
          description:
            "One figure from the peacekeeping budget, either a mission or account total or a part of one, for one stage and financial year.",
          columns: BUDGET_COLUMNS,
          rows,
        },
      ],
      sourceDates: [...releases].map((value) => ({
        // Most years come from the budget data release (named, without a
        // link); some from a source document with its URL.
        label: value.includes("://") ? "Source document" : "Budget data release",
        value,
      })),
    };
  },
};

const ASSESSMENT_COLUMNS: readonly Column[] = [
  ...CYCLE_COLUMNS,
  {
    key: "member_state",
    type: "text",
    description:
      "Member State. Empty for an amount that the source includes in a total without showing a row for it.",
  },
  {
    key: "mission_code",
    type: "text",
    description: "Code of the peacekeeping mission or account.",
  },
  {
    key: "mission_name",
    type: "text",
    description: "Name of the peacekeeping mission or account.",
  },
  {
    key: "gross_usd",
    type: "usd",
    description:
      "Gross assessment in US dollars: the sum of all assessment periods and credits of the financial year.",
  },
  {
    key: "net_usd",
    type: "usd",
    description:
      "Net assessment in US dollars, after the staff assessment credit. This is the amount that the page shows.",
  },
  {
    key: "tax_equalization_usd",
    type: "usd",
    description:
      "net_usd minus gross_usd: the staff assessment credit (tax equalization) as a negative amount, because the credit reduces the gross assessment. It is 0 for the United States (see “How to read the data”).",
  },
  ROW_TYPE_COLUMN,
  {
    key: "notes",
    type: "text",
    description: "Note on amounts that the source does not itemize.",
  },
  {
    key: "source_correction",
    type: "text",
    description:
      "Reviewed correction of the source: the section, page and Member State name that the source prints for a part of this row, and why the row is under another Member State. Empty for rows without a correction.",
  },
  {
    key: "source_document",
    type: "text",
    description: "Symbol of the assessment document.",
  },
  {
    key: "source_url",
    type: "text",
    description: "Link to the assessment document or its index page.",
  },
  {
    key: "statement_urls",
    type: "text",
    description:
      "Links to the statements for each assessment period, separated by “; ” (from 2025/26).",
  },
];

function assessmentRows(data: PeacekeepingContributorsData, key: number) {
  const file = `peacekeeping-contributors-${key}`;
  const { meta } = data;
  const cycle = pkoFiscalYear("peacekeeping-contributors", key);
  if (meta.cycle_year !== key || meta.fiscal_year_end !== cycle.end)
    throw new Error(`${file}: unexpected meta`);
  const base = {
    cycle: cycle.label,
    cycle_start: cycle.start,
    cycle_end: cycle.end,
  };
  const names = new Map(
    (meta.source_documents ?? []).map((doc) => [
      doc.mission_code,
      doc.mission_name,
    ]),
  );
  const rows: Row[] = [];
  for (const contributor of [...data.contributors].sort(
    (a, b) =>
      b.net_assessment - a.net_assessment || a.name.localeCompare(b.name),
  )) {
    checkControl(
      `${file} ${contributor.name}: gross`,
      sum(contributor.missions.map((m) => m.gross_assessment)),
      contributor.gross_assessment,
    );
    checkControl(
      `${file} ${contributor.name}: net`,
      sum(contributor.missions.map((m) => m.net_assessment)),
      contributor.net_assessment,
    );
    checkControl(
      `${file} ${contributor.name}: tax equalization`,
      contributor.net_assessment - contributor.gross_assessment,
      contributor.tax_equalization_adjustment,
    );
    for (const mission of contributor.missions)
      rows.push({
        ...base,
        member_state: contributor.name,
        mission_code: mission.code,
        mission_name: mission.name,
        gross_usd: cents(mission.gross_assessment),
        net_usd: cents(mission.net_assessment),
        tax_equalization_usd: cents(
          mission.net_assessment - mission.gross_assessment,
        ),
        row_type: "reported_named",
        notes: mission.sections_without_row?.length
          ? `The source has no row for this Member State in section ${mission.sections_without_row.join(", ")}; that amount is in the row with an empty member_state.`
          : null,
        source_correction:
          mission.source_corrections
            ?.map(
              (item) =>
                `Section ${item.section}, page ${item.pdf_page}: printed as ${item.printed_name}. ${item.note}`,
            )
            .join(" ") || null,
        source_document: mission.source_symbol,
        source_url: mission.source_url,
        statement_urls: mission.source_statement_urls?.join("; ") || null,
      });
  }
  const unitemized = meta.verification.unitemized_in_source;
  for (const item of unitemized)
    rows.push({
      ...base,
      member_state: null,
      mission_code: item.mission_code,
      mission_name: names.get(item.mission_code) ?? null,
      gross_usd: cents(item.gross),
      net_usd: cents(item.net),
      tax_equalization_usd: cents(item.net - item.gross),
      row_type: "reported_aggregate",
      notes: `Included in the printed total of section ${item.section} (pages ${item.pages.join(", ")}) but not shown as a row. Member States without a row: ${item.member_states_without_row.join(", ")}.`,
      source_correction: null,
      source_document: item.symbol,
      source_url: null,
      statement_urls: null,
    });

  // Control: the rows add up to the published net and gross totals.
  const missionRows = data.contributors.flatMap((c) => c.missions);
  checkControl(
    `${file}: net`,
    sum(missionRows.map((m) => m.net_assessment)) +
      sum(unitemized.map((item) => item.net)),
    meta.total_net_assessment,
  );
  checkControl(
    `${file}: gross`,
    sum(missionRows.map((m) => m.gross_assessment)) +
      sum(unitemized.map((item) => item.gross)),
    meta.total_gross_assessment,
  );
  return rows;
}

export const peacekeepingAssessments: DownloadBuilder = {
  route: ASSESSMENTS_ROUTE,
  notes: [
    "Each row is one Member State’s assessment for one mission or account in one financial year: the sum of that year’s assessment periods and credits.",
    "The page shows net assessments (net_usd), and its total is the sum of the Member State rows.",
    "For the United States, the net amount keeps the country’s share of the staff assessment credits, which the UN holds for tax refunds. Its net amount therefore equals its gross amount, and the sum of net amounts can be higher than the net total in the summary of a circular.",
    "The 2024/25 financial year uses two scales of assessment: the 2022–2024 rates for periods in 2024 and the 2025–2027 rates for periods in 2025. This is why the file gives amounts rather than rates.",
    "In two 2023/24 circulars (ST/ADM/SER.B/1058 for UNFICYP and ST/ADM/SER.B/1064 for MINUSMA), some Member State names are printed against the rates and amounts of another Member State. The file gives these amounts under the Member State whose rates they carry, as the page does, and keeps the printed amounts. The column source_correction marks these rows and gives the printed name.",
    "Rows with an empty member_state are amounts that the source includes in a section total without showing a row for them (row_type reported_aggregate). Without them the rows would not add up to the published total.",
  ],
  build(reader: DataReader) {
    const rows: Row[] = [];
    const sources = new Set<string>();
    for (const calendarYear of routeYears(ASSESSMENTS_ROUTE).years) {
      const key = peacekeepingKey(calendarYear);
      const data = reader.json<PeacekeepingContributorsData>(
        `peacekeeping-contributors-${key}.json`,
      );
      sources.add(data.meta.source_page);
      rows.push(...assessmentRows(data, key));
    }
    return {
      coverage: cycleCoverage(rows),
      tables: [
        {
          name: "peacekeeping_assessments",
          description:
            "One Member State’s peacekeeping assessment for one mission or account in one financial year.",
          columns: ASSESSMENT_COLUMNS,
          rows,
        },
      ],
      sourceDates: [...sources].map((value) => ({
        label: "Assessment documents",
        value,
      })),
    };
  },
};
