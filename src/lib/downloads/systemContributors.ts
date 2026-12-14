/** Download for /system/contributors: revenue by contributor. */
import manifest from "../../../public/data/manifest.json";
import {
  contributorCategoryViews,
  getStatusStyle,
  isGovernmentDonor,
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
      "Name of the contributor, of a group of contributors that the source reports as one figure, or of a calculated balance (Unattributed, “… (not itemized)”).",
  },
  {
    key: "contributor_band",
    type: "text",
    description:
      "Band on the page: Government, Non-Government or Unattributed.",
  },
  {
    key: "contributor_status",
    type: "text",
    description:
      "Member State, Observer State, Non-Member State or Non-Government, as the page shows it for this contributor category.",
  },
  {
    key: "contributor_category",
    type: "text",
    description:
      "Contributor category as the source reports it (for example Government, Foundations or Private Sector). One contributor can have rows in more than one category.",
  },
  ORGANIZATION_COLUMN,
  {
    key: "financing_instrument",
    type: "text",
    description:
      "Financing instrument as the source data names it: Assessed, Voluntary un-earmarked, Voluntary earmarked, Other, or Unresolved for historical CEB codes outside these four.",
  },
  {
    key: "financing_instrument_label",
    type: "text",
    description:
      "The label on the page (for example “Voluntary core” for Voluntary un-earmarked and “Other financing instruments” for Unresolved).",
  },
  AMOUNT_COLUMN,
  {
    key: "financing_incomplete",
    type: "boolean",
    description:
      "True if part of this contributor’s revenue to this organization in this year has a historical CEB financing code outside the four financing types.",
  },
  ROW_TYPE_COLUMN,
  SOURCE_ORGANIZATION_CODES_COLUMN,
  {
    key: "source_contributor_names",
    type: "text",
    description:
      "Contributor names as the CEB source rows spell them for this organization, separated by “; ”. Empty for calculated balances and for some reported groups.",
  },
  {
    key: "source_financing_codes",
    type: "text",
    description:
      "Rows with financing instrument Unresolved: the historical CEB financing codes (R05, R07–R12) of the source rows, separated by “; ”. Empty for other rows and for calculated balances.",
  },
];

const governmentGapYears = manifest.donors.years.filter(
  (year) => revenueCoverage(year)?.government === false,
);

const contributors: DownloadBuilder = {
  route: ROUTE,
  notes: [
    "Each row is the revenue of one organization from one contributor, in one contributor category and one financing instrument, in one year. The rows of one year add up to the total revenue of all organizations on the Organizations page.",
    "A contributor with more than one source category has rows in each category, as on the page.",
    "“Unattributed” is the part of an organization’s revenue that the contributor detail does not explain. “… (not itemized)” is the part of a reported category total that the source does not give by contributor. Open UN calculates both.",
    ...(governmentGapYears.length
      ? [
          `${governmentGapYears.join(" and ")}: the source has no detail for government contributors. Government revenue for these years is in Unattributed. It is not non-government revenue.`,
        ]
      : []),
    "Some historical revenue has CEB financing codes R05 and R07–R12. These codes are outside the four financing types. The rows show them as “Other financing instruments” (financing_instrument Unresolved). In these years, part of the Unattributed balance also has no known financing type. The revenue totals of the organizations stay in the four CEB financing types.",
    "Do not add these rows to the organization revenue in other files: they are the same money.",
  ],
  build(reader) {
    const rows: Row[] = [];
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
            : isGovernmentDonor(view.status)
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
            "Revenue of one organization from one contributor, in one contributor category and financing instrument, in one year.",
          columns: COLUMNS,
          rows,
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
