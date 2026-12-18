/** Table builders for the Secretariat pages. */
import manifest from "../../../public/data/manifest.json";
import {
  peacekeepingAssessments,
  peacekeepingBudget,
} from "@/lib/downloads/peacekeeping";
import { programmeBudget } from "@/lib/downloads/programmeBudget";
import { regularBudgetContributors } from "@/lib/downloads/regularBudget";
import { FUNDING_SOURCE_LABELS } from "@/lib/downloads/secretariatCommon";
import { AMOUNT_BASES } from "@/lib/secretariatAmountBasis";
import { entityShortName } from "@/lib/entities";
import {
  trustFundContributions,
  trustFundExpenses,
} from "@/lib/downloads/trustFunds";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
} from "@/lib/downloads/types";

interface OverviewRecord {
  id: string;
  input: string;
  ordinal: number;
  /** Programme budget section of the source row; in newer exports only. */
  section_id?: string | null;
  year: number;
  financial_year: string;
  original_code: string;
  code: string;
  name: string;
  priority_area: string;
  funding_source: string;
  source_type: string;
  reference: string;
  note: string | null;
  amount: number;
  /** What the amount measures; see AMOUNT_BASES. */
  amountBasis: string;
  /** The document that prints the amount. */
  basisSource?: string | null;
  arrangement?: {
    family?: string;
    label?: string;
    fund_codes?: string[];
  };
}

interface OverviewData {
  meta: {
    total: number;
    funding_families: Record<string, string>;
    source: { label: string; url: string };
  };
  records: OverviewRecord[];
}

const OVERVIEW_COLUMNS: readonly Column[] = [
  {
    key: "year",
    type: "year",
    description: "Calendar year of the annual report.",
  },
  {
    key: "financial_year",
    type: "text",
    description:
      "Financial period as reported. Peacekeeping rows can use the July–June period, for example 2024/25.",
  },
  {
    key: "entity_code",
    type: "text",
    description: "Code of the Secretariat entity, as used on the page.",
  },
  {
    key: "source_entity_code",
    type: "text",
    description: "Entity code that the source reports.",
  },
  { key: "entity_name", type: "text", description: "Name of the entity." },
  {
    key: "priority_area",
    type: "text",
    description: "Priority area of the Organization, as the source reports it.",
  },
  {
    key: "funding_source",
    type: "text",
    description: "Regular budget, Other assessed or Extrabudgetary.",
  },
  {
    key: "source_funding_type",
    type: "text",
    description: "Funding type that the source reports.",
  },
  {
    key: "funding_arrangement",
    type: "text",
    description:
      "Budget or fund family: programme budget, peacekeeping budget, trust funds and others.",
  },
  {
    key: "funding_arrangement_name",
    type: "text",
    description: "Name of the budget, fund or arrangement.",
  },
  {
    key: "fund_codes",
    type: "text",
    description: "Fund codes of the arrangement, separated by “; ”.",
  },
  { key: "notes", type: "text", description: "Note in the source row." },
  {
    key: "expenditure_usd",
    type: "usd",
    description:
      "Amount in US dollars. It is expenditure, except in rows where amount_basis is approved_budget. Negative amounts appear as reported.",
  },
  {
    key: "amount_basis",
    type: "text",
    description:
      "What expenditure_usd measures: financial_statement_expenses, budget_document_expenditure or performance_report_expenditure (expenditure as the named document reports it); converted_expenditure (expenditure that the source prints in Swiss francs, converted to US dollars); preliminary_expenditure (regular-budget expenditure from an input made before the final figures, so it can change); unreconciled_expenditure (expenditure whose rows do not add up to the section total that the cited budget document prints); estimate (an estimate, not final expenditure); approved_budget (an approved budget, not expenditure).",
  },
  {
    key: "amount_basis_source",
    type: "text",
    description:
      "Document that prints the amount. It is different from source_reference where the amount comes from a document other than the one that the source row cites. Empty when the data does not give it.",
  },
  ROW_TYPE_COLUMN,
  {
    key: "source_reference",
    type: "text",
    description:
      "Source of the figure: a document symbol (for example A/80/6) or Financial Statement.",
  },
  {
    key: "section_id",
    type: "text",
    description:
      "Programme budget section that the source row gives. Empty when the data does not give it.",
  },
  {
    key: "source_file",
    type: "text",
    description: "Source data file of the row.",
  },
  {
    key: "source_row",
    type: "integer",
    description:
      "Row number in the source data file (1 is the first row after the header). Rows with the same other values are different source rows.",
  },
];

function sectionId(record: OverviewRecord): string | null {
  const value = record.section_id;
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !value)
    throw new Error(`Unknown section_id in record ${record.id}`);
  return value;
}

const overview: DownloadBuilder = {
  route: "/secretariat",
  notes: [
    "Each row is one record from the annual report data. The page shows the same records grouped by entity, priority area and funding source.",
    "Peacekeeping figures run from July to June. The overview puts each period in the calendar year in which the annual report shows it.",
    "Some amounts are not reported US-dollar expenditure; the column amount_basis says which. The International Trade Centre’s extrabudgetary expenditure is printed in Swiss francs in the budget document and converted to US dollars at the rate that the budget document applies to the same year’s expenditure (converted_expenditure), in every year. These are the figures of the programme budget download. preliminary_expenditure: the 2025 regular-budget rows add up to less than the 2025 expenditure that the budget Introduction (A/81/6) prints; the input looks like an extract made before the final figures, so these amounts can change.",
    "For 2025, the peacekeeping and support account rows give the expenditure from the performance reports (A/80/643 and A/80/631) in place of the apportionments in the annual report data.",
    "These figures overlap with the programme budget, peacekeeping budget and trust fund downloads, so don’t add them together.",
  ],
  build(reader) {
    const rows: Row[] = [];
    const sources = new Set<string>();
    for (const year of manifest.secretariatOverview.years) {
      const data = reader.json<OverviewData>(
        `secretariat-overview-${year}.json`,
      );
      sources.add(`${data.meta.source.label}: ${data.meta.source.url}`);
      let sum = 0;
      for (const record of data.records) {
        const fundingSource =
          FUNDING_SOURCE_LABELS[
            record.funding_source as keyof typeof FUNDING_SOURCE_LABELS
          ];
        if (!fundingSource)
          throw new Error(`Unknown funding source: ${record.funding_source}`);
        if (!(record.amountBasis in AMOUNT_BASES))
          throw new Error(
            `Unknown amountBasis in record ${record.id}: ${record.amountBasis}`,
          );
        const family = record.arrangement?.family;
        sum += record.amount;
        rows.push({
          year: record.year,
          financial_year: record.financial_year,
          entity_code: entityShortName(record.code),
          source_entity_code: record.original_code,
          entity_name: record.code === "STA" ? "Staff Assessment" : record.name,
          priority_area: record.priority_area,
          funding_source: fundingSource,
          source_funding_type: record.source_type,
          funding_arrangement: family
            ? (data.meta.funding_families[family] ?? family)
            : null,
          funding_arrangement_name: record.arrangement?.label ?? null,
          fund_codes: record.arrangement?.fund_codes?.join("; ") || null,
          notes: record.note || null,
          expenditure_usd: cents(record.amount),
          amount_basis: record.amountBasis,
          amount_basis_source: record.basisSource || null,
          // The source gives these as one figure for the entity, with no
          // named fund or convention.
          row_type:
            family === "unitemized" || family === "unresolved"
              ? "reported_aggregate"
              : "reported_named",
          source_reference: record.reference,
          section_id: sectionId(record),
          source_file: record.input,
          source_row: record.ordinal,
        });
      }
      if (Math.abs(sum - data.meta.total) > 0.5)
        throw new Error(
          `secretariat-overview-${year}: records sum to ${sum}, total is ${data.meta.total}`,
        );
    }
    return {
      tables: [
        {
          name: "secretariat_expenditure",
          description:
            "Expenditure of one Secretariat entity in one year, for one priority area, funding source and arrangement.",
          columns: OVERVIEW_COLUMNS,
          rows,
        },
      ],
      sourceDates: [...sources].map((value) => ({
        label: "Source",
        value,
      })),
    };
  },
};

export const SECRETARIAT_BUILDERS: readonly DownloadBuilder[] = [
  overview,
  programmeBudget,
  regularBudgetContributors,
  peacekeepingBudget,
  peacekeepingAssessments,
  trustFundExpenses,
  trustFundContributions,
];
