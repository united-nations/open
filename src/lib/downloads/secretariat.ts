/** Table builders for the Secretariat pages. */
import manifest from "../../../public/data/manifest.json";
import {
  peacekeepingAssessments,
  peacekeepingBudget,
} from "@/lib/downloads/peacekeeping";
import { programmeBudget } from "@/lib/downloads/programmeBudget";
import { regularBudgetContributors } from "@/lib/downloads/regularBudget";
import { FUNDING_SOURCE_LABELS } from "@/lib/downloads/secretariatCommon";
import { entityShortName } from "@/lib/entities";
import {
  trustFundContributions,
  trustFundExpenses,
} from "@/lib/downloads/trustFunds";
import {
  cents,
  type Column,
  type DownloadBuilder,
  type Row,
} from "@/lib/downloads/types";

interface OverviewRecord {
  id: string;
  year: number;
  financial_year: string;
  original_code: string;
  code: string;
  name: string;
  priority_area: string;
  part_id: string;
  part_description: string;
  section_id: string;
  section_description: string;
  funding_source: string;
  source_type: string;
  reference: string;
  note: string | null;
  amount: number;
  arrangement?: { fund_codes?: string[] };
}

interface OverviewData {
  meta: {
    total: number;
    source: { label: string; url: string };
  };
  records: OverviewRecord[];
}

/** The columns of the earlier Open UN download, then the page code, name and fund codes. */
const OVERVIEW_COLUMNS: readonly Column[] = [
  {
    key: "priority_area",
    type: "text",
    description: "Priority area of the Organization, as the source reports it.",
  },
  {
    key: "part_id",
    type: "text",
    description: "Part of the programme budget, as the source reports it.",
  },
  {
    key: "part_description",
    type: "text",
    description: "Name of the budget part, as the source reports it.",
  },
  {
    key: "section_id",
    type: "text",
    description: "Section of the programme budget, as the source reports it.",
  },
  {
    key: "section_description",
    type: "text",
    description: "Name of the budget section, as the source reports it.",
  },
  {
    key: "un_entity",
    type: "text",
    description: "Code of the Secretariat entity, as the source reports it.",
  },
  {
    key: "entity_code",
    type: "text",
    description: "Code of the entity on this page.",
  },
  { key: "entity_name", type: "text", description: "Name of the entity." },
  {
    key: "year",
    type: "year",
    description: "Calendar year of the annual report.",
  },
  {
    key: "financial_year",
    type: "text",
    description:
      "Financial period. Peacekeeping rows use the July–June period, for example 2024/25.",
  },
  {
    key: "amount",
    type: "usd",
    description:
      "Expenditure in US dollars. Negative amounts appear as reported.",
  },
  {
    key: "source_type",
    type: "text",
    description:
      "Funding type as the source reports it: Regular assessed, Other Assessed or Voluntary.",
  },
  {
    key: "reference",
    type: "text",
    description:
      "Source of the figure: a document symbol (for example A/80/6) or Financial Statement.",
  },
  { key: "note", type: "text", description: "Note in the source row." },
  {
    key: "fund_codes",
    type: "text",
    description:
      "Codes of the trust funds in the audited Schedules of Individual Trust Funds that have the fund name of the note, separated by “; ”. Empty when no fund matches.",
  },
];

const overview: DownloadBuilder = {
  route: "/secretariat",
  notes: [
    "Each row is one record from the annual report data. The page shows the same records grouped by entity, priority area and funding source.",
    "Peacekeeping figures run from July to June. The overview puts each period in the calendar year in which the annual report shows it.",
    "The International Trade Centre’s extrabudgetary expenditure is printed in Swiss francs in the budget document. The amount is divided by the rate that the budget document applies to the same year’s expenditure.",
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
        if (!(record.funding_source in FUNDING_SOURCE_LABELS))
          throw new Error(`Unknown funding source: ${record.funding_source}`);
        sum += record.amount;
        rows.push({
          priority_area: record.priority_area,
          part_id: record.part_id,
          part_description: record.part_description,
          section_id: record.section_id,
          section_description: record.section_description,
          un_entity: record.original_code,
          entity_code: entityShortName(record.code),
          entity_name: record.code === "STA" ? "Staff Assessment" : record.name,
          year: record.year,
          financial_year: record.financial_year,
          amount: cents(record.amount),
          source_type: record.source_type,
          reference: record.reference,
          note: record.note || null,
          fund_codes: record.arrangement?.fund_codes?.join("; ") || null,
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
