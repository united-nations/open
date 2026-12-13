import type { ReactNode } from "react";
import {
  SHOW_ADDITIONAL_TRUST_FUNDS,
  SHOW_REGULAR_BUDGET_OUTSTANDING,
  SHOW_UNINFO,
  SHOW_STAFF,
} from "@/lib/featureFlags";
import { pageSourceHref, type PageSourceKey } from "@/components/PageSources";
import { PageFaq, type DataOwnerLink } from "@/components/notes/PageFaq";
import { CEB_ASSESSMENTS_SECTION } from "@/lib/cebAssessments";
import { getNote } from "@/lib/notes/public";
import { CebNotes } from "@/components/CebNotes";
import { PAGES, type PageId } from "../../content/pages";

function DataPageFooter({
  page,
  anchor,
  credit,
  explore,
  bullets,
  extracted = false,
  cebNotes = false,
}: {
  page: PageId;
  anchor: string;
  credit: ReactNode;
  explore: readonly DataOwnerLink[];
  bullets: readonly string[];
  extracted?: boolean;
  /** Show the notes that CEB publishes with its financial statistics. */
  cebNotes?: boolean;
}) {
  return (
    <PageFaq
      ids={PAGES[page].faq}
      methodologyHref={`/about/#${anchor}`}
      credit={credit}
      explore={explore}
      notes={
        <>
          <ul data-reading-notes className="list-disc space-y-1 pl-5">
            {bullets.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          {extracted && (
            <p data-extraction-disclaimer>
              {getNote("extraction-notice").short}
            </p>
          )}
          {cebNotes && <CebNotes />}
        </>
      }
    />
  );
}

const explore = (source: PageSourceKey, label: string): DataOwnerLink => ({
  href: pageSourceHref(source),
  label,
});

type FinancialTab =
  | "organizations"
  | "contributors"
  | "locations"
  | "functions"
  | "goals";

export function CebMethodologyLink({ tab }: { tab: FinancialTab }) {
  const bullets = [
    "Amounts are in nominal US dollars.",
    "Transfers between organizations can count twice in gross totals.",
    "A gap means the source has no figure for that year.",
  ];
  if (tab === "locations")
    bullets.push("Regional and global amounts stay at the level reported.");
  if (tab === "goals")
    bullets.push(
      "Organizations report Non-SDG expenditure. Open UN calculates the balance shown as Not specified.",
    );
  const staff = SHOW_STAFF && (tab === "organizations" || tab === "locations");
  const uninfo = SHOW_UNINFO && (tab === "locations" || tab === "goals");
  return (
    <DataPageFooter
      page={`system-${tab}`}
      anchor="ceb-methodology"
      bullets={bullets}
      cebNotes
      credit={
        <>
          The UN System Chief Executives Board for Coordination (CEB) publishes
          the financial statistics
          {staff && " and the human resources statistics"}.
          {uninfo &&
            " UN country teams report their Cooperation Framework activities in UNINFO."}
        </>
      }
      explore={[
        explore("ceb", "Explore CEB Financial Statistics"),
        ...(staff
          ? [explore("personnel", "Explore CEB Human Resources Statistics")]
          : []),
        ...(uninfo ? [explore("uninfo", "Explore UNINFO")] : []),
      ]}
    />
  );
}

export function AssessmentsMethodologyLink() {
  return (
    <DataPageFooter
      page="system-assessments"
      anchor={CEB_ASSESSMENTS_SECTION}
      extracted
      cebNotes
      credit="The UN System Chief Executives Board for Coordination (CEB) publishes assessments, receipts and year-end outstanding balances."
      explore={[
        explore("cebAssessments", "Explore CEB assessments and receipts"),
        explore(
          "financialSituationTable",
          "Read the CEB financial situation report",
        ),
      ]}
      bullets={[
        "Receipts can relate to the current year or earlier years.",
        "Outstanding balances include earlier years. A blank means the source has no figure.",
      ]}
    />
  );
}

type SecretariatMethodologyPage =
  | "overview"
  | "programme-budget"
  | "programme-budget-contributors"
  | "peacekeeping-budget"
  | "peacekeeping-contributors"
  | "trust-funds"
  | "trust-fund-contributors"
  | "peace-operations";

interface SecretariatFooter {
  anchor: string;
  credit: ReactNode;
  explore: readonly DataOwnerLink[];
  bullets: readonly string[];
}

export function SecretariatMethodologyLink({
  page,
}: {
  page: SecretariatMethodologyPage;
}) {
  const sources: Record<SecretariatMethodologyPage, SecretariatFooter> = {
    overview: {
      anchor: "secretariat-overview",
      credit:
        "The UN Secretariat compiles these figures for the Secretary-General’s annual report.",
      explore: [explore("annualReport", "Explore the annual report")],
      bullets: [
        "The overview combines budget expenditure and financial-statement figures.",
        "The 2025 peacekeeping figures use approved budgets.",
      ],
    },
    "peace-operations": {
      anchor: "secretariat-overview",
      credit:
        "The UN Secretariat compiles mission figures for the Secretary-General’s annual report.",
      explore: [explore("annualReport", "Explore the annual report")],
      bullets: [
        "The view includes peacekeeping operations and special political missions.",
        "Peacekeeping figures for 2025 use approved budgets.",
      ],
    },
    "programme-budget": {
      anchor: "secretariat-programme-budget",
      credit:
        "The Secretary-General proposes the programme budget, and the Fifth Committee of the General Assembly considers it. Its documents list the budget by section.",
      explore: [
        explore("programmeBudget", "Explore the programme budget documents"),
        explore("fifthCommittee", "Visit the Fifth Committee website"),
      ],
      bullets: [
        "The documents show proposals, approved amounts and expenditure for different years.",
        "Other assessed and extrabudgetary resources appear in separate columns.",
      ],
    },
    "programme-budget-contributors": {
      anchor: "secretariat-programme-budget-contributors",
      credit: (
        <>
          The Committee on Contributions publishes the assessment circulars and
          the honour roll
          {SHOW_REGULAR_BUDGET_OUTSTANDING &&
            ", and presentations on the financial situation"}
          .
        </>
      ),
      explore: [
        explore("regularAssessments", "Explore the assessment circulars"),
        explore("honourRoll", "See the honour roll"),
        ...(SHOW_REGULAR_BUDGET_OUTSTANDING
          ? [
              explore(
                "financialSituation",
                "Explore the financial situation presentations",
              ),
            ]
          : []),
      ],
      bullets: [
        "The circular gives each Member State’s annual assessment.",
        "The honour roll lists the date of full payment.",
      ],
    },
    "peacekeeping-budget": {
      anchor: "secretariat-peacekeeping-budget",
      credit:
        "The Fifth Committee considers the peacekeeping budgets and performance reports.",
      explore: [
        explore("peacekeepingSession", "Explore the Fifth Committee documents"),
        explore(
          "peacekeepingDocuments",
          "Open the UN Library peacekeeping guide",
        ),
      ],
      bullets: [
        "Each financial year runs from 1 July to 30 June.",
        "Budget reports give proposals. Performance reports give expenditure.",
      ],
    },
    "peacekeeping-contributors": {
      anchor: "secretariat-programme-budget-contributors",
      credit:
        "The Committee on Contributions publishes peacekeeping assessments by mission and Member State.",
      explore: [
        explore(
          "peacekeepingAssessments",
          "Explore the peacekeeping assessment circulars",
        ),
      ],
      bullets: [
        "Amounts are the net assessments in the circulars.",
        "A mission can have several assessment periods in one year.",
      ],
    },
    "trust-funds": {
      anchor: "secretariat-trust-funds",
      credit:
        "The UN Secretariat publishes individual trust fund schedules with its Volume I financial statements.",
      explore: [
        explore(
          "trustFunds",
          "Explore the schedules in the UN Digital Library",
        ),
      ],
      bullets: [
        "Expenditure comes from each fund’s schedule.",
        "Transfers between funds can appear in more than one account.",
      ],
    },
    "trust-fund-contributors": {
      anchor: "secretariat-trust-funds",
      credit:
        "The UN Secretariat reports contributions in the schedules that come with its Volume I financial statements.",
      explore: [
        explore(
          "trustFunds",
          "Explore the schedules in the UN Digital Library",
        ),
      ],
      bullets: [
        "Contributions and transfers are separate measures.",
        "Refunds retain the sign shown in the schedule.",
      ],
    },
  };
  const entry = sources[page];
  const additional =
    SHOW_ADDITIONAL_TRUST_FUNDS &&
    (page === "trust-funds" || page === "trust-fund-contributors");
  return (
    <DataPageFooter
      page={`secretariat-${page}`}
      {...entry}
      extracted={page !== "overview" && page !== "peace-operations"}
      bullets={
        additional
          ? [
              ...entry.bullets,
              "Separate entity figures come from the reports cited beside them.",
            ]
          : entry.bullets
      }
    />
  );
}

export function PooledFundsMethodologyLink() {
  return (
    <DataPageFooter
      page="system-pooled-funds"
      anchor="pooled-funds-methodology"
      credit="The Multi-Partner Trust Fund Office publishes fund accounts and project reports. OCHA publishes contributions and allocations of the humanitarian pooled funds by project and sector."
      explore={[
        explore("mptf", "Explore the MPTF Office Gateway"),
        explore("ocha", "Explore the OCHA Pooled Funds Data Hub"),
      ]}
      bullets={[
        "The two portfolios overlap. Adding their totals can count the same funds twice.",
        "Deposits, transfers, allocations and expenditure measure different stages of funding.",
      ]}
    />
  );
}
