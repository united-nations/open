import type { ReactNode } from "react";
import {
  SHOW_ADDITIONAL_TRUST_FUNDS,
  SHOW_REGULAR_BUDGET_OUTSTANDING,
  SHOW_UNINFO,
  SHOW_STAFF,
} from "@/lib/featureFlags";
import { PageSourceLink } from "@/components/PageSources";
import { PageFaq } from "@/components/notes/PageFaq";
import { CEB_ASSESSMENTS_SECTION } from "@/lib/cebAssessments";
import { getNote } from "@/lib/notes/public";
import { PAGES, type PageId } from "../../content/pages";

function DataPageFooter({
  page,
  anchor,
  credit,
  bullets,
  extracted = false,
}: {
  page: PageId;
  anchor: string;
  credit: ReactNode;
  bullets: readonly string[];
  extracted?: boolean;
}) {
  return (
    <PageFaq
      ids={PAGES[page].faq}
      methodologyHref={`/about/#${anchor}`}
      notice={
        <>
          <p>{credit}</p>
          <ul className="list-disc space-y-1 pl-5">
            {bullets.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <p data-extraction-disclaimer={extracted ? "" : undefined}>
            {extracted && getNote("extraction-notice").short + " "}
            {getNote("disclaimer").short}
          </p>
        </>
      }
    />
  );
}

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
  return (
    <DataPageFooter
      page={`system-${tab}`}
      anchor="ceb-methodology"
      bullets={bullets}
      credit={
        <>
          The UN System Chief Executives Board for Coordination (CEB) publishes
          the financial statistics.{" "}
          <PageSourceLink
            source="ceb"
            label="Explore CEB Financial Statistics"
          />
          .
          {SHOW_STAFF && (tab === "organizations" || tab === "locations") && (
            <>
              {" "}
              For staff counts, explore <PageSourceLink source="personnel" />.
            </>
          )}
          {SHOW_UNINFO && (tab === "locations" || tab === "goals") && (
            <>
              {" "}
              For country programme activities, explore{" "}
              <PageSourceLink source="uninfo" />.
            </>
          )}
        </>
      }
    />
  );
}

export function AssessmentsMethodologyLink() {
  return (
    <DataPageFooter
      page="system-assessments"
      anchor={CEB_ASSESSMENTS_SECTION}
      extracted
      credit={
        <>
          The UN System Chief Executives Board for Coordination publishes
          assessments, payments and year-end balances. Explore{" "}
          <PageSourceLink
            source="cebAssessments"
            label="CEB assessments and receipts"
          />{" "}
          and the <PageSourceLink source="financialSituationTable" />.
        </>
      }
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

export function SecretariatMethodologyLink({
  page,
}: {
  page: SecretariatMethodologyPage;
}) {
  const sources = {
    overview: {
      anchor: "secretariat-overview",
      credit: (
        <>
          The UN Secretariat compiles these figures for the Secretary-General’s
          annual report.{" "}
          <PageSourceLink
            source="annualReport"
            label="Explore the annual report"
          />
          .
        </>
      ),
      bullets: [
        "The overview combines budget expenditure and financial-statement figures.",
        "The 2025 peacekeeping figures use approved budgets.",
      ],
    },
    "peace-operations": {
      anchor: "secretariat-overview",
      credit: (
        <>
          The UN Secretariat compiles mission figures for the
          Secretary-General’s annual report.{" "}
          <PageSourceLink
            source="annualReport"
            label="Explore the annual report"
          />
          .
        </>
      ),
      bullets: [
        "The view includes peacekeeping operations and special political missions.",
        "Peacekeeping figures for 2025 use approved budgets.",
      ],
    },
    "programme-budget": {
      anchor: "secretariat-programme-budget",
      credit: (
        <>
          The Fifth Committee lists the Secretary-General’s{" "}
          <PageSourceLink source="programmeBudget" /> by section. Explore other
          budget years on the{" "}
          <PageSourceLink
            source="fifthCommittee"
            label="Fifth Committee website"
          />
          .
        </>
      ),
      bullets: [
        "The documents show proposals, approved amounts and expenditure for different years.",
        "Other assessed and extrabudgetary resources appear in separate columns.",
      ],
    },
    "programme-budget-contributors": {
      anchor: "secretariat-programme-budget-contributors",
      credit: (
        <>
          Explore the Committee on Contributions’{" "}
          <PageSourceLink
            source="regularAssessments"
            label="assessment circulars"
          />{" "}
          and <PageSourceLink source="honourRoll" />
          {SHOW_REGULAR_BUDGET_OUTSTANDING && (
            <>
              , and its{" "}
              <PageSourceLink
                source="financialSituation"
                label="financial situation presentations"
              />
            </>
          )}
          .
        </>
      ),
      bullets: [
        "The circular gives each Member State’s annual assessment.",
        "The honour roll lists the date of full payment.",
      ],
    },
    "peacekeeping-budget": {
      anchor: "secretariat-peacekeeping-budget",
      credit: (
        <>
          The Fifth Committee lists peacekeeping budgets and performance
          reports. Explore its{" "}
          <PageSourceLink
            source="peacekeepingSession"
            label="session documents"
          />{" "}
          and the{" "}
          <PageSourceLink
            source="peacekeepingDocuments"
            label="UN Library peacekeeping guide"
          />
          .
        </>
      ),
      bullets: [
        "Each financial year runs from 1 July to 30 June.",
        "Budget reports give proposals. Performance reports give expenditure.",
      ],
    },
    "peacekeeping-contributors": {
      anchor: "secretariat-programme-budget-contributors",
      credit: (
        <>
          The Committee on Contributions publishes peacekeeping assessments by
          mission and Member State.{" "}
          <PageSourceLink
            source="peacekeepingAssessments"
            label="Explore the peacekeeping assessment circulars"
          />
          .
        </>
      ),
      bullets: [
        "Amounts are the net assessments in the circulars.",
        "A mission can have several assessment periods in one year.",
      ],
    },
    "trust-funds": {
      anchor: "secretariat-trust-funds",
      credit: (
        <>
          The UN Secretariat publishes individual trust fund schedules with its
          Volume I financial statements.{" "}
          <PageSourceLink
            source="trustFunds"
            label="Explore the schedules in the UN Digital Library"
          />
          .
        </>
      ),
      bullets: [
        "Expenditure comes from each fund’s schedule.",
        "Transfers between funds can appear in more than one account.",
      ],
    },
    "trust-fund-contributors": {
      anchor: "secretariat-trust-funds",
      credit: (
        <>
          The UN Secretariat reports contributions in the schedules accompanying
          its Volume I financial statements.{" "}
          <PageSourceLink
            source="trustFunds"
            label="Explore the individual trust fund schedules"
          />
          .
        </>
      ),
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
      credit={
        <>
          Explore fund accounts and project reports on the{" "}
          <PageSourceLink source="mptf" />. Explore humanitarian contributions
          and allocations by project and sector on the{" "}
          <PageSourceLink source="ocha" />.
        </>
      }
      bullets={[
        "The two portfolios overlap. Adding their totals can count the same funds twice.",
        "Deposits, transfers, allocations and expenditure measure different stages of funding.",
      ]}
    />
  );
}
