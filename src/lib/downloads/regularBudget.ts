/** Table builder for /secretariat/programme-budget/contributors. */
import { regularBudgetCreditDownloadNotes } from "@/lib/regularBudgetCredits";
import manifest from "../../../public/data/manifest.json";
import { SHOW_REGULAR_BUDGET_OUTSTANDING } from "@/lib/featureFlags";
import { REGULAR_BUDGET_STATUS_STYLES } from "@/lib/regularBudgetContributors";
import {
  checkControl,
  label,
  routeYears,
  sum,
} from "@/lib/downloads/secretariatCommon";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
  type SourceDate,
  type Table,
} from "@/lib/downloads/types";
import type {
  RegularBudgetContributorsData,
  RegularBudgetOutstandingData,
} from "@/types";

const ROUTE = "/secretariat/programme-budget/contributors";

const STATUS_LABELS = Object.fromEntries(
  Object.entries(REGULAR_BUDGET_STATUS_STYLES).map(([key, style]) => [
    key,
    style.label,
  ]),
);

const OUTSTANDING_BASIS: Record<
  RegularBudgetOutstandingData["contributors"][number]["basis"],
  { label: string; rowType: "reported_named" | "calculated_balance" }
> = {
  reported_balance: {
    label: "Balance in the list of the source",
    rowType: "reported_named",
  },
  complete_list_complement: {
    label:
      "Not in the list of the source, which names every Member State with a balance: 0",
    rowType: "calculated_balance",
  },
};

const ASSESSMENT_COLUMNS: readonly Column[] = [
  {
    key: "year",
    type: "year",
    description: "Calendar year of the assessment.",
  },
  { key: "member_state", type: "text", description: "Member State." },
  {
    key: "assessment_rate_percent",
    type: "percent_points",
    description:
      "Rate on the scale of assessments, in per cent (22.000 means 22 %).",
  },
  {
    key: "assessment_usd",
    type: "usd",
    description:
      "Assessed contribution to the regular budget for the year, in US dollars, from the circular column that amount_basis names.",
  },
  {
    key: "amount_basis",
    type: "text",
    description:
      "Column of the assessment circular that the amount comes from: “Net contributions” up to 2024, “Total contributions” from 2025.",
  },
  {
    key: "payment_status",
    type: "text",
    description:
      "Paid in full within 30 days, Paid in full after 30 days, or Not listed as paid in full (on the honour roll as of honour_roll_as_of).",
  },
  {
    key: "payment_date",
    type: "date",
    description: "Date of full payment according to the honour roll, if any.",
  },
  {
    key: "due_date",
    type: "date",
    description:
      "Last day of the 30-day due period that the honour roll gives.",
  },
  {
    key: "honour_roll_as_of",
    type: "date",
    description: "Date of the honour roll that gives the payment status.",
  },
  ROW_TYPE_COLUMN,
  {
    key: "source_document",
    type: "text",
    description: "Symbol of the assessment circular.",
  },
  {
    key: "source_url",
    type: "text",
    description: "Link to the assessment circular.",
  },
  {
    key: "source_page",
    type: "integer",
    description: "Page of the circular PDF with the Member State’s row.",
  },
];

const OUTSTANDING_COLUMNS: readonly Column[] = [
  {
    key: "snapshot_year",
    type: "year",
    description: "Year of the financial situation presentation.",
  },
  {
    key: "as_of",
    type: "date",
    description: "Date on which the balance was outstanding.",
  },
  { key: "member_state", type: "text", description: "Member State." },
  {
    key: "outstanding_usd",
    type: "usd",
    description:
      "Regular budget contributions outstanding on the as_of date, in US dollars, including amounts from earlier years.",
  },
  {
    key: "basis",
    type: "text",
    description:
      "Where the figure comes from: either a balance in the source’s list, or 0 because that list names every Member State with a balance.",
  },
  ROW_TYPE_COLUMN,
  {
    key: "source_url",
    type: "text",
    description: "Link to the financial situation presentation.",
  },
  {
    key: "source_page",
    type: "integer",
    description: "Page or slide of the presentation with the list.",
  },
];

function assessments(reader: Parameters<DownloadBuilder["build"]>[0]) {
  const rows: Row[] = [];
  const dates: SourceDate[] = [];
  for (const year of routeYears(ROUTE).years) {
    const file = `regular-budget-contributors-${year}.json`;
    const data = reader.json<RegularBudgetContributorsData>(file);
    const { meta } = data;
    if (meta.year !== year) throw new Error(`${file}: meta.year ${meta.year}`);
    const control = meta.assessment_source_control;
    if (control && control.column !== meta.assessment_amount_column)
      throw new Error(`${file}: the source control uses another column`);
    for (const member of data.contributors) {
      if (!member.name) throw new Error(`${file}: a row has no name`);
      rows.push({
        year,
        member_state: member.name,
        assessment_rate_percent: member.assessment_rate,
        assessment_usd: cents(member.assessment_amount),
        amount_basis: meta.assessment_amount_column,
        payment_status: label(
          STATUS_LABELS,
          member.payment_status,
          "payment status",
        ),
        payment_date: member.payment_date,
        due_date: meta.due_date,
        honour_roll_as_of: meta.as_of,
        row_type: "reported_named",
        source_document: meta.sources.assessment_document.symbol,
        source_url: meta.sources.assessment_document.url,
        source_page: member.pdfPage ?? null,
      });
    }
    const total = sum(data.contributors.map((item) => item.assessment_amount));
    checkControl(`${file}: assessment_total`, total, meta.assessment_total);
    if (control)
      checkControl(`${file}: printed total`, total, control.amount, 1);
    dates.push({ label: `Honour roll ${year}, as of`, value: meta.as_of });
  }
  return { rows, dates };
}

function outstanding(reader: Parameters<DownloadBuilder["build"]>[0]) {
  const rows: Row[] = [];
  const dates: SourceDate[] = [];
  // The page's chart of outstanding balances shows every snapshot year.
  for (const year of manifest.regularBudgetOutstanding.years) {
    const file = `regular-budget-outstanding-${year}.json`;
    const data = reader.json<RegularBudgetOutstandingData>(file);
    const { meta } = data;
    if (meta.year !== year) throw new Error(`${file}: meta.year ${meta.year}`);
    for (const member of data.contributors) {
      const basis = OUTSTANDING_BASIS[member.basis];
      if (!basis) throw new Error(`${file}: unknown basis ${member.basis}`);
      if (
        member.basis === "complete_list_complement" &&
        member.outstanding_amount !== 0
      )
        throw new Error(
          `${file}: ${member.name} is not in the list, but not 0`,
        );
      rows.push({
        snapshot_year: year,
        as_of: meta.as_of,
        member_state: member.name,
        outstanding_usd: cents(member.outstanding_amount),
        basis: basis.label,
        row_type: basis.rowType,
        source_url: meta.source.url,
        source_page: meta.source.page,
      });
    }
    const total = sum(data.contributors.map((item) => item.outstanding_amount));
    checkControl(`${file}: total_outstanding`, total, meta.total_outstanding);
    // The source prints a rounded total. A larger difference must have a
    // reconciliation note (2021); the README names it.
    if (meta.reconciliation_note === null)
      checkControl(
        `${file}: reported_total`,
        total,
        meta.reported_total,
        meta.reported_total_tolerance,
      );
    else if (year !== 2021)
      throw new Error(`${file}: new reconciliation note; update the README`);
    dates.push({
      label: `Financial situation ${year}, balances as of`,
      value: meta.as_of,
    });
  }
  return { rows, dates };
}

export const regularBudgetContributors: DownloadBuilder = {
  route: ROUTE,
  flags: ["regularBudgetOutstanding"],
  notes: [
    "The assessment circular changes its amount column in 2025: up to 2024 the amount is “Net contributions”, and from 2025 it is “Total contributions”, which includes the assessment for the Peacebuilding Fund. The column amount_basis says which applies in each year.",
    "The payment status is the one on the honour roll on the date in honour_roll_as_of. “Not listed as paid in full” does not mean that the Member State paid nothing.",
    ...regularBudgetCreditDownloadNotes(),
    ...(SHOW_REGULAR_BUDGET_OUTSTANDING
      ? [
          "Outstanding balances are snapshots on the as_of date, and each one includes amounts from earlier years, so never add balances across years.",
          "In 2021, the balances in the source’s list add up to 1,254,267,798 US dollars, while the source gives the total as 1,255 million US dollars.",
          "A Member State that is missing from the source’s list has a balance of 0 (row_type calculated_balance), because the list names every Member State with a balance.",
        ]
      : []),
  ],
  build(reader) {
    const assessed = assessments(reader);
    const tables: Table[] = [
      {
        name: "regular_budget_assessments",
        description:
          "One Member State’s regular budget assessment for one year, with its payment status.",
        columns: ASSESSMENT_COLUMNS,
        rows: assessed.rows,
      },
    ];
    const dates = [...assessed.dates];
    if (SHOW_REGULAR_BUDGET_OUTSTANDING) {
      const balances = outstanding(reader);
      tables.push({
        name: "regular_budget_outstanding",
        description:
          "One Member State’s outstanding regular budget contributions on the date of one financial situation presentation.",
        columns: OUTSTANDING_COLUMNS,
        rows: balances.rows,
      });
      dates.push(...balances.dates);
    }
    return { tables, sourceDates: dates };
  },
};
