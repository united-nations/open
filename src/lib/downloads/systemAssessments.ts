/** Download for /system/contributors/assessments: CEB assessed contributions. */
import manifest from "../../../public/data/manifest.json";
import {
  assessmentExcludedOrganizations,
  assessmentsForDisplay,
  CEB_ASSESSMENTS_SOURCE,
} from "@/lib/cebAssessments";
import {
  assessmentOutstandingForDisplay,
  outstandingFootnotes,
  outstandingSourceUrl,
} from "@/lib/cebAssessmentOutstanding";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
  type SourceDate,
} from "@/lib/downloads/types";
import {
  codesOf,
  datasetYears,
  ORGANIZATION_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  systemPageYears,
} from "@/lib/downloads/systemCommon";
import type { CebAssessmentOutstandingData, CebAssessmentsData } from "@/types";

const ROUTE = "/system/contributors/assessments";

const ASSESSMENT_COLUMNS: readonly Column[] = [
  {
    key: "year",
    type: "year",
    description: "Calendar year of the assessments and receipts.",
  },
  {
    key: "contributor_id",
    type: "text",
    description: "Open UN identifier of the contributor.",
  },
  { key: "contributor", type: "text", description: "Name of the contributor." },
  ORGANIZATION_COLUMN,
  {
    key: "observation",
    type: "integer",
    description:
      "1 for the first source row of this contributor and organization in the year; 2 for a second row. The source can have more than one row (for example ISA in 2024). The page adds them.",
  },
  {
    key: "assessed_usd",
    type: "usd",
    description:
      "Assessed contributions payable for the year, in US dollars. Empty if the source has no figure.",
  },
  {
    key: "paid_same_year_usd",
    type: "usd",
    description:
      "Payments received in the year towards the assessments of the same year, in US dollars. Empty if the source has no figure.",
  },
  {
    key: "paid_earlier_years_usd",
    type: "usd",
    description:
      "Payments received in the year towards the assessments of earlier years, in US dollars. Empty if the source has no figure (unknown, not zero).",
  },
  ROW_TYPE_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
];

const OUTSTANDING_COLUMNS: readonly Column[] = [
  {
    key: "year",
    type: "year",
    description: "Year of the balance (the report year of the CEB table).",
  },
  ORGANIZATION_COLUMN,
  {
    key: "source_entity",
    type: "text",
    description: "Organization name as the source table prints it.",
  },
  {
    key: "observation",
    type: "integer",
    description:
      "1 for the first balance of the organization in the source table; 2 and up for more balances of the same organization. Do not add these balances: each is a separate figure.",
  },
  {
    key: "outstanding_usd",
    type: "usd",
    description:
      "Assessed contributions not yet received, for the current and earlier years, in US dollars. Empty if the source has no figure.",
  },
  {
    key: "as_of",
    type: "date",
    description:
      "Date of the balance, as the page shows it. Peacekeeping balances are at 30 June: a note in the source table gives this for 2025, and the audited financial statements (A/80/5 Vol. II, note 7) confirm it for 2024. Empty if the date is not known.",
  },
  {
    key: "as_of_basis",
    type: "text",
    description:
      "Where the date comes from: table_header, table_note, audited_statements or uncertain.",
  },
  {
    key: "reported_header_as_of",
    type: "date",
    description:
      "Date in the header of the source table. It can differ from as_of.",
  },
  {
    key: "accounting_basis",
    type: "text",
    description:
      "gross or net, where Open UN has checked the basis of the balance. Empty if not checked.",
  },
  {
    key: "accounting_basis_note",
    type: "text",
    description: "Note on the accounting basis of the balance.",
  },
  {
    key: "source_document",
    type: "text",
    description: "Document symbol of the CEB report.",
  },
  {
    key: "source_url",
    type: "text",
    description: "Link to the page of the source document.",
  },
  {
    key: "source_page",
    type: "integer",
    description: "Page of the PDF file with the figure.",
  },
  { key: "notes", type: "text", description: "Notes on the source row." },
  ROW_TYPE_COLUMN,
];

const assessments: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "The files contain the years that the page shows. Earlier years in the source are not reliable enough to show.",
    "The page and the files leave out organizations without reliable payment reporting: IRMCT in all years, and ICAO in 2024.",
    "Do not subtract receipts from assessments to get a balance. Use the table outstanding_assessments.",
    "The CEB assessments of “UN Secretariat” and “Peacekeeping Operations” overlap the Secretariat regular budget and peacekeeping assessment downloads. Do not add them.",
    "The outstanding balances come from the CEB report on the budgetary and financial situation of the organizations. They are a different source from the assessments.",
  ],
  build(reader) {
    const years = systemPageYears(ROUTE);
    const sourceDates: SourceDate[] = [
      { label: "CEB assessments and receipts", value: CEB_ASSESSMENTS_SOURCE },
    ];
    const assessmentRows: Row[] = [];
    for (const year of datasetYears(ROUTE, manifest.cebAssessments.years)) {
      const raw = reader.json<CebAssessmentsData>(
        `ceb-assessments-${year}.json`,
      );
      if (raw.year !== year)
        throw new Error(`ceb-assessments-${year}: year ${raw.year}`);
      // One source file can cover several years: list it once.
      const label = `CEB assessments source file (SHA-256 ${raw.sha256})`;
      if (!sourceDates.some((entry) => entry.label === label))
        sourceDates.push({ label, value: raw.source });
      const data = assessmentsForDisplay(raw);
      const observations = new Map<string, number>();
      for (const contributor of data.contributors)
        for (const [
          organization,
          assessed,
          current,
          prior,
        ] of contributor.rows) {
          const where = `ceb-assessments-${year} ${contributor.id}`;
          if (assessmentExcludedOrganizations(year).includes(organization))
            throw new Error(`${where}: excluded organization ${organization}`);
          const key = `${contributor.id}\u0000${organization}`;
          const observation = (observations.get(key) ?? 0) + 1;
          observations.set(key, observation);
          assessmentRows.push({
            year,
            contributor_id: contributor.id,
            contributor: contributor.name,
            organization,
            observation,
            assessed_usd: cents(assessed),
            paid_same_year_usd: cents(current),
            paid_earlier_years_usd: cents(prior),
            row_type: "reported_named",
            source_organization_codes: codesOf(
              contributor.sourceCodes,
              organization,
              where,
            ),
          });
        }
    }
    const outstandingRows: Row[] = [];
    for (const year of years) {
      if (!manifest.cebAssessmentOutstanding.years.includes(year))
        throw new Error(`No outstanding balances for ${year}`);
      const raw = reader.json<CebAssessmentOutstandingData>(
        `ceb-assessment-outstanding-${year}.json`,
      );
      if (raw.year !== year || raw.currency !== "USD")
        throw new Error(`ceb-assessment-outstanding-${year}: year or currency`);
      const data = assessmentOutstandingForDisplay(raw);
      const reportLabel = `CEB report ${data.source.symbol}, table ${data.source.table} (SHA-256 ${data.source.sha256})`;
      // Two years can come from the same report: give its notes once.
      const newReport = !sourceDates.some(
        (entry) => entry.label === reportLabel,
      );
      if (newReport)
        sourceDates.push({ label: reportLabel, value: data.source.url });
      for (const note of newReport ? outstandingFootnotes(data) : [])
        sourceDates.push({
          label: `${data.source.symbol}, table ${data.source.table}, note ${note.marker} (page ${note.pdfPage})`,
          value: note.text,
        });
      const seen = new Set<string>();
      for (const record of data.organizations) {
        const key = `${record.entity}\u0000${record.sourceRowOccurrence}`;
        if (seen.has(key))
          throw new Error(`ceb-assessment-outstanding-${year}: ${key} twice`);
        seen.add(key);
        outstandingRows.push({
          year,
          organization: record.entity,
          source_entity: record.sourceEntity,
          observation: record.sourceRowOccurrence,
          outstanding_usd: cents(record.outstanding),
          as_of: record.asOf,
          as_of_basis: record.asOfBasis,
          reported_header_as_of: record.reportedHeaderAsOf,
          accounting_basis: record.accountingBasis?.kind ?? null,
          accounting_basis_note: record.accountingBasis?.note ?? null,
          source_document: data.source.symbol,
          source_url: outstandingSourceUrl(data, record),
          source_page: record.pdfPage,
          notes: record.notes.join(" ") || null,
          row_type: "reported_named",
        });
      }
    }
    return {
      tables: [
        {
          name: "assessments",
          description:
            "Assessed contributions of one contributor to one organization in one year, with the payments received in that year.",
          columns: ASSESSMENT_COLUMNS,
          rows: assessmentRows,
        },
        {
          name: "outstanding_assessments",
          description:
            "Assessed contributions that one organization has not yet received, at the end of one year.",
          columns: OUTSTANDING_COLUMNS,
          rows: outstandingRows,
        },
      ],
      sourceDates,
    };
  },
};

export default assessments;
