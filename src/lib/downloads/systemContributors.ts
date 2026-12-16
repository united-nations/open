/** Download for /system/contributors: revenue by contributor. */
import manifest from "../../../public/data/manifest.json";
import {
  contributorCategoryViews,
  getStatusStyle,
  isGovernmentBand,
  isUnattributed,
  type ContributorData,
  type UnresolvedFinancingRecord,
} from "@/lib/contributors";
import {
  FINANCING_INSTRUMENT_ORDER,
  getFinancingInstrumentLabel,
} from "@/lib/financingInstruments";
import { revenueCoverage } from "@/lib/revenueCoverage";
import {
  cents,
  ROW_TYPE_COLUMN,
  type Column,
  type DownloadBuilder,
  type Row,
} from "@/lib/downloads/types";
import {
  AMOUNT_COLUMN,
  cebSourceDates,
  checkEqual,
  codesOf,
  datasetYears,
  joined,
  ORGANIZATION_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  YEAR_COLUMN,
} from "@/lib/downloads/systemCommon";
import type { RevenueFile } from "@/lib/downloads/systemOrganizations";
import type { DonorContribution } from "@/types";
import type { PrintedDifferences } from "@/lib/cebPrintedDifferences";

const ROUTE = "/system/contributors";

interface DonorRecord extends ContributorData {
  categoryContributions: Record<string, Record<string, Record<string, number>>>;
  unresolvedFinancingRecords: (UnresolvedFinancingRecord & {
    sourceCode: string;
  })[];
  sourceCodes: Record<string, string[]>;
  sourceNames: Record<string, string[]>;
}

const RECORD_KINDS = [
  "reported_named",
  "reported_aggregate",
  "calculated_balance",
] as const;

const COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "contributor",
    type: "text",
    description:
      "Name of the contributor. This can also be a group of contributors that the source reports as a single figure, or a calculated balance (Unattributed, “… (not itemized)”).",
  },
  {
    key: "contributor_band",
    type: "text",
    description:
      "Grouping used on the page: Government, Non-Government or Unattributed.",
  },
  {
    key: "contributor_status",
    type: "text",
    description:
      "Member State, Observer State, Non-Member State or Non-Government, as shown on the page for this contributor category.",
  },
  {
    key: "contributor_category",
    type: "text",
    description:
      "Contributor category that the source reports (for example Government, Foundations or Private Sector). A contributor can have rows in more than one category.",
  },
  ORGANIZATION_COLUMN,
  {
    key: "financing_instrument",
    type: "text",
    description:
      "Financing instrument under its name in the source data: Assessed, Voluntary un-earmarked, Voluntary earmarked or Other, or Unresolved for historical CEB codes outside these four.",
  },
  {
    key: "financing_instrument_label",
    type: "text",
    description:
      "The label used on the page (for example “Voluntary core” for Voluntary un-earmarked and “Other financing instruments” for Unresolved).",
  },
  AMOUNT_COLUMN,
  {
    key: "financing_incomplete",
    type: "boolean",
    description:
      "True if part of this organization’s revenue from this contributor in this year falls under a historical CEB financing code outside the four financing types.",
  },
  ROW_TYPE_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  {
    key: "source_contributor_names",
    type: "text",
    description:
      "Contributor names as spelled in the CEB source rows for this organization, separated by “; ”. Empty for calculated balances and for some reported groups.",
  },
  {
    key: "source_financing_codes",
    type: "text",
    description:
      "For rows with financing instrument Unresolved, the historical CEB financing codes (R05, R07–R12) of the source rows, separated by “; ”. Empty for other rows and for calculated balances.",
  },
];

const WITHHELD_COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "contributor",
    type: "text",
    description: "Name of the contributor in the CEB source row.",
  },
  ORGANIZATION_COLUMN,
  {
    key: "financing_instrument",
    type: "text",
    description: "Financing instrument of the source rows.",
  },
  {
    key: "source_rows",
    type: "integer",
    description: "Number of CEB source rows not shown.",
  },
  {
    key: "note",
    type: "text",
    description:
      "Why the amount is not shown. The amount is unknown and is part of the organization’s Unattributed balance.",
  },
];

const PRINTED_DIFFERENCE_COLUMNS: readonly Column[] = [
  YEAR_COLUMN,
  {
    key: "contributor",
    type: "text",
    description: "Contributor or calculated balance on the page.",
  },
  ORGANIZATION_COLUMN,
  {
    key: "printed_usd",
    type: "usd",
    description: "Value printed in the CEB report or CEB’s Table 2A data.",
  },
  {
    key: "shown_usd",
    type: "usd",
    description: "Value in the CEB data, as the page shows it.",
  },
  {
    key: "printed_source",
    type: "text",
    description: "CEB report symbol, or CEB’s Table 2A data.",
  },
  {
    key: "note",
    type: "text",
    description: "The note the page shows: both values and the reason.",
  },
];

const governmentGapYears = manifest.donors.years.filter(
  (year) => revenueCoverage(year)?.government === false,
);

const contributors: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "Each row is one organization’s revenue from one contributor in one year, within one contributor category and one financing instrument. The rows for a year add up to the total revenue of all organizations on the Organizations page. This is the same money as the organization revenue in other downloads, so don’t add the two.",
    "A contributor that the source reports under more than one category has rows in each of them, as on the page.",
    "“Unattributed” is the part of an organization’s revenue that the contributor detail does not account for, and “… (not itemized)” is the part of a reported category total that the source does not break down by contributor. Both are calculated balances.",
    ...(governmentGapYears.length
      ? [
          `For ${governmentGapYears.join(" and ")}, the source has no detail on government contributors, so government revenue for these years is in Unattributed. Don’t read it as non-government revenue.`,
        ]
      : []),
    "A few CEB source rows are clear source errors and are not shown: the 2015 government contributor detail of IAEA, ICAO, IMO, ITU, UN Tourism, UNIDO, WIPO, WMO and WTO, which the source gives in local currency, and one FAO 2016 row from Ecuador that is not in the printed CEB report. Their amounts are unknown and are part of the organization’s Unattributed balance. The table withheld_contributions lists them.",
    "Some historical revenue carries the CEB financing codes R05 and R07–R12, which fall outside the four financing types. The rows show them as “Other financing instruments” (financing_instrument Unresolved). In the years concerned, part of the Unattributed balance has no known financing type either. The organizations’ revenue totals still use only the four CEB financing types.",
  ],
  build(reader) {
    const rows: Row[] = [];
    const withheldRows: Row[] = [];
    const printed = reader.json<PrintedDifferences>(
      "ceb-printed-differences.json",
    );
    const printedRows: Row[] = [];
    for (const year of datasetYears(ROUTE, manifest.donors.years)) {
      const donors = reader.json<Record<string, DonorRecord>>(
        `donors-${year}.json`,
      );
      const revenue = reader.json<RevenueFile>(`entity-revenue-${year}.json`);
      const byDonor = new Map<string, DonorContribution>(
        Object.entries(revenue).flatMap(([organization, record]) =>
          record.by_donor.map(
            (entry) => [`${entry.donor}\u0000${organization}`, entry] as const,
          ),
        ),
      );
      const pairSums = new Map<string, number>();
      let yearSum = 0;
      for (const [name, info] of Object.entries(donors)) {
        const where = `donors-${year} ${name}`;
        for (const item of printed.contributors[String(year)]?.[name] ?? [])
          printedRows.push({
            year,
            contributor: name,
            organization: item.organization,
            printed_usd: item.printed,
            shown_usd: item.shown,
            printed_source: item.report,
            note: item.note,
          });
        if (info.record_kind === "calculated_balance")
          for (const organization of Object.keys(info.contributions))
            for (const item of printed.organizations[String(year)]?.[
              organization
            ] ?? [])
              if (item.measure !== "total_expenses")
                printedRows.push({
                  year,
                  contributor: name,
                  organization,
                  printed_usd: item.printed,
                  shown_usd: item.shown,
                  printed_source: item.report,
                  note: item.note,
                });
        for (const item of info.withheld ?? []) {
          if (!item.note || !(item.rows > 0))
            throw new Error(`${where}: withheld entry without note or rows`);
          withheldRows.push({
            year,
            contributor: name,
            organization: item.entity,
            financing_instrument: item.type,
            source_rows: item.rows,
            note: item.note,
          });
        }
        const kind = info.record_kind;
        if (!kind || !RECORD_KINDS.includes(kind))
          throw new Error(`${where}: record_kind ${kind}`);
        if (
          !info.categoryContributions ||
          !info.sourceCodes ||
          !info.sourceNames
        )
          throw new Error(
            `${where}: missing categoryContributions or source fields`,
          );
        for (const view of contributorCategoryViews({ ...info, name })) {
          const band = isUnattributed(view)
            ? "Unattributed"
            : isGovernmentBand(view)
              ? "Government"
              : "Non-Government";
          const status = getStatusStyle(view.status);
          if (status.label === "Unknown")
            throw new Error(`${where}: status ${view.status}`);
          for (const [organization, amounts] of Object.entries(
            view.contributions,
          )) {
            const key = `${name}\u0000${organization}`;
            const entry = byDonor.get(key);
            if (!entry)
              throw new Error(`${where}: no by_donor entry at ${organization}`);
            if (typeof entry.financingIncomplete !== "boolean")
              throw new Error(
                `${where}: no financingIncomplete at ${organization}`,
              );
            for (const type of Object.keys(amounts))
              if (!FINANCING_INSTRUMENT_ORDER.includes(type as never))
                throw new Error(`${where}: financing instrument ${type}`);
            for (const type of FINANCING_INSTRUMENT_ORDER) {
              if (!(type in amounts)) continue;
              const amount = amounts[type];
              let financingCodes: string | null = null;
              if (type === "Unresolved") {
                const records = info.unresolvedFinancingRecords.filter(
                  (record) =>
                    record.entity === organization &&
                    record.category === view.category,
                );
                // A calculated balance has no source rows: its unresolved
                // part is the rest of the organization's unresolved revenue.
                if (kind === "calculated_balance") {
                  if (records.length)
                    throw new Error(`${where}: source rows for a balance`);
                } else
                  checkEqual(
                    records.reduce((sum, record) => sum + record.amount, 0),
                    amount,
                    `${where} ${organization}: unresolved financing records`,
                  );
                financingCodes = joined(
                  records.map(({ sourceCode }) => sourceCode).sort(),
                );
              }
              pairSums.set(key, (pairSums.get(key) ?? 0) + amount);
              yearSum += amount;
              rows.push({
                year,
                contributor: name,
                contributor_band: band,
                contributor_status: status.label,
                contributor_category: view.category,
                organization,
                financing_instrument: type,
                financing_instrument_label: getFinancingInstrumentLabel(type),
                amount_usd: cents(amount),
                financing_incomplete: entry.financingIncomplete,
                row_type: kind,
                source_organization_codes: codesOf(
                  info.sourceCodes,
                  organization,
                  where,
                ),
                source_contributor_names: codesOf(
                  info.sourceNames,
                  organization,
                  `${where} sourceNames`,
                ),
                source_financing_codes: financingCodes,
              });
            }
          }
        }
      }
      // Controls: each contributor and organization equals by_donor; the
      // year equals the organization revenue totals.
      for (const [key, entry] of byDonor)
        checkEqual(
          pairSums.get(key) ?? 0,
          entry.total,
          `donors-${year} ${key.replace("\u0000", " at ")} vs by_donor`,
        );
      for (const key of pairSums.keys())
        if (!byDonor.has(key))
          throw new Error(`donors-${year}: ${key} is not in by_donor`);
      checkEqual(
        yearSum,
        Object.values(revenue).reduce((sum, record) => sum + record.total, 0),
        `donors-${year} vs entity-revenue totals`,
        1,
      );
    }
    return {
      tables: [
        {
          name: "contributor_revenue",
          description:
            "One organization’s revenue from one contributor in one year, within one contributor category and financing instrument.",
          columns: COLUMNS,
          rows,
        },
        {
          name: "printed_report_differences",
          description:
            "Contributor amounts, and organization figures behind calculated balances, where the CEB data shown differ from a printed CEB report, with both values and the reason. Differences under USD 2,000 are not listed.",
          columns: PRINTED_DIFFERENCE_COLUMNS,
          rows: printedRows,
        },
        {
          name: "withheld_contributions",
          description:
            "Contributions that the CEB source reports but that are not shown, because the source rows are clear errors. Amounts unknown.",
          columns: WITHHELD_COLUMNS,
          rows: withheldRows,
        },
      ],
      sourceDates: cebSourceDates(reader, [
        "revenue.csv",
        "revenue_government_donors.csv",
        "revenue_non_gov_donors.csv",
        "revenue_by_financing_instruments_and_government_contributors.csv",
        "revenue_contrib_type.csv",
      ]),
    };
  },
};

export default contributors;
