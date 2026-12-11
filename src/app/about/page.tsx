import type { Metadata } from "next";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { PageTitle } from "@/components/PageHeading";
import { PageSourceLink } from "@/components/PageSources";
import { CEB_ASSESSMENTS_SECTION } from "@/lib/cebAssessments";
import {
  SHOW_ADDITIONAL_TRUST_FUNDS,
  SHOW_PEACE_OPERATIONS,
  SHOW_POOLED_FUNDS,
  SHOW_REGULAR_BUDGET_OUTSTANDING,
  SHOW_STAFF,
  SHOW_UNINFO,
} from "@/lib/featureFlags";
import cebMethodology from "../../../data/ceb-methodology.json";
import cebSource from "../../../public/data/ceb-source.json";
import manifest from "../../../public/data/manifest.json";

type ManifestKey = {
  [K in keyof typeof manifest]: (typeof manifest)[K] extends {
    min: number;
    max: number;
  }
    ? K
    : never;
}[keyof typeof manifest];

/** "2011–2025" from the years in the manifest. */
function years(key: ManifestKey): string {
  const { min, max } = manifest[key];
  return min === max ? String(min) : `${min}–${max}`;
}

/** July–June cycles: files use the start year. "2022/23–2026/27". */
function cycles(...keys: ManifestKey[]): string {
  const label = (start: number) => `${start}/${String(start + 1).slice(2)}`;
  const min = Math.min(...keys.map((key) => manifest[key].min));
  const max = Math.max(...keys.map((key) => manifest[key].max));
  return `${label(min)}–${label(max)}`;
}

function longDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const metadata: Metadata = {
  title: "Sources and methodology",
  description: "Data sources, reporting notes and disclaimer for Open UN.",
};

export default function AboutPage() {
  return (
    <PageBody className="pt-8 md:pt-10">
      <div className="max-w-prose">
        <PageTitle className="mb-2">Sources and methodology</PageTitle>
        <p className="mb-8 leading-relaxed text-gray-700">
          Open UN brings together figures from UN organizations. Follow the
          source links to explore their data and reports.
        </p>
        <section
          className="space-y-3 text-sm leading-relaxed text-gray-600"
          aria-labelledby="system-sources"
        >
          <SectionHeading id="system-sources">UN System sources</SectionHeading>
          <p id="ceb-methodology" className="scroll-mt-20">
            The UN System Chief Executives Board for Coordination (CEB)
            publishes <PageSourceLink source="ceb" />.{" "}
            {cebMethodology.introduction} Open UN shows organization expenditure
            and revenue for {years("entitySpending")}, contributors for{" "}
            {years("donors")}, locations and functions for{" "}
            {years("geographicExpenses")}, and goals for {years("sdgExpenses")}.
            The data was retrieved on {longDate(cebSource.retrievedAt)}.
          </p>
          <p id={CEB_ASSESSMENTS_SECTION} className="scroll-mt-20">
            CEB publishes{" "}
            <PageSourceLink
              source="cebAssessments"
              label="assessments and receipts"
            />{" "}
            for {years("cebAssessments")} and reports outstanding balances in
            its <PageSourceLink source="financialSituationTable" />.
          </p>
          {SHOW_STAFF && (
            <p id="personnel-methodology" className="scroll-mt-20">
              <PageSourceLink source="personnel" /> gives year-end staff counts
              by organization and duty station for {years("personnel")}.
            </p>
          )}
          {SHOW_UNINFO && (
            <p id="uninfo-methodology" className="scroll-mt-20">
              UN country teams report resources and activities under their
              Cooperation Frameworks in <PageSourceLink source="uninfo" />. Open
              UN shows {years("uninfoCountries")} for programme countries.
            </p>
          )}
          {SHOW_POOLED_FUNDS && (
            <>
              <p id="pooled-funds-methodology" className="scroll-mt-20">
                The <PageSourceLink source="mptf" /> publishes contributions,
                transfers and expenditure by fund. Open UN shows{" "}
                {years("pooledFunds")}.
              </p>
              <p id="ocha-pooled-funds-methodology" className="scroll-mt-20">
                The <PageSourceLink source="ocha" /> publishes contributions and
                allocations for humanitarian pooled funds. Open UN shows{" "}
                {years("ochaFunds")}. The two portfolios overlap.
              </p>
            </>
          )}
        </section>
        <section
          className="mt-8 space-y-3 border-t border-gray-200 pt-4 text-sm leading-relaxed text-gray-600"
          aria-labelledby="secretariat-methodology"
        >
          <SectionHeading id="secretariat-methodology">
            UN Secretariat sources
          </SectionHeading>
          <p id="secretariat-overview" className="scroll-mt-20">
            The Secretariat compiles figures by entity and priority for the{" "}
            <PageSourceLink
              source="annualReport"
              label="Secretary-General’s annual report"
            />{" "}
            for {years("secretariatOverview")}.
            {SHOW_PEACE_OPERATIONS &&
              " The Peace Operations page uses its mission figures."}
          </p>
          <p id="secretariat-programme-budget" className="scroll-mt-20">
            The Fifth Committee lists the{" "}
            <PageSourceLink source="programmeBudget" /> by budget section. Open
            UN shows expenditure for {years("budgetPpb")}, approved budgets for{" "}
            {years("budgetPpbApproved")} and proposals for{" "}
            {years("budgetPpbProposed")}.
          </p>
          <p id="secretariat-peacekeeping-budget" className="scroll-mt-20">
            Explore peacekeeping budgets and performance reports through the{" "}
            <PageSourceLink source="peacekeepingSession" />. Open UN shows the
            budget cycles{" "}
            {cycles("budgetPko", "budgetPkoApproved", "budgetPkoProposed")}.
            Each cycle runs from 1 July to 30 June.
          </p>
          <p
            id="secretariat-programme-budget-contributors"
            className="scroll-mt-20"
          >
            The Committee on Contributions publishes{" "}
            <PageSourceLink
              source="regularAssessments"
              label="regular-budget"
            />{" "}
            and{" "}
            <PageSourceLink
              source="peacekeepingAssessments"
              label="peacekeeping assessment circulars"
            />
            , the <PageSourceLink source="honourRoll" />
            {SHOW_REGULAR_BUDGET_OUTSTANDING && (
              <>
                {" "}
                and{" "}
                <PageSourceLink
                  source="financialSituation"
                  label="financial situation presentations"
                />
              </>
            )}
            . Open UN shows regular-budget assessments for{" "}
            {years("regularBudgetContributors")} and peacekeeping assessments
            for {years("peacekeepingContributors")}.
          </p>
          <p id="secretariat-trust-funds" className="scroll-mt-20">
            The Secretariat publishes{" "}
            <PageSourceLink
              source="trustFunds"
              label="individual trust fund schedules"
            />{" "}
            with its Volume I financial statements. Open UN shows{" "}
            {years("budgetTrustFunds")}.
            {SHOW_ADDITIONAL_TRUST_FUNDS &&
              " The Extrabudgetary pages also cite separate entity reports."}
          </p>
        </section>
        <section
          aria-labelledby="reading-the-data"
          className="mt-8 space-y-3 border-t border-gray-200 pt-4 text-sm leading-relaxed text-gray-600"
        >
          <SectionHeading id="reading-the-data">
            How Open UN uses the data
          </SectionHeading>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              Open UN shows the figures as the source publishes them. It does
              not correct or estimate them.
            </li>
            <li>
              Totals are sums of the source figures. Where the parts and the
              reported total differ, the difference is a labelled balance, such
              as “Other”, “Unattributed” or “Not specified”.
            </li>
            <li>
              Open UN extracts some figures from source documents automatically.
              The detail panels link to the document for each figure.
            </li>
            <li>
              Amounts are in nominal US dollars. A figure that the source prints
              in another currency keeps that currency. Sums with US dollar
              amounts use the UN budget rate.
            </li>
            <li>A gap means that the source has no figure.</li>
            <li>
              CEB totals are gross and can count transfers between organizations
              twice.
            </li>
            <li>
              The sources measure different things, for example accounting
              expenses, budget expenditure or contributions. Do not add figures
              from different pages.
            </li>
          </ul>
        </section>
        <section
          id="disclaimer"
          className="mt-8 scroll-mt-20 space-y-3 border-t border-gray-200 pt-4"
          aria-labelledby="disclaimer-title"
        >
          <SectionHeading id="disclaimer-title" anchor="disclaimer">
            Disclaimer
          </SectionHeading>
          <div className="space-y-3 text-sm leading-relaxed text-gray-600">
            <p>
              Data on this website and in its downloads is not authoritative.
              The portal compiles existing datasets and automatically extracts
              figures from source documents. Consult the original datasets and
              documents for authoritative figures, definitions, methodology and
              limitations.
            </p>
            <p>
              The portal provides data and visualizations as is, without
              guarantees of accuracy, completeness or timeliness. Source data
              may be revised, and reporting coverage and methods may vary by
              source and year.
            </p>
            <p>
              Cite the original source and add ‘via Open UN’ with the date you
              accessed it. Follow the source’s terms of use.
            </p>
            <p>
              See the{" "}
              <a
                className="underline underline-offset-2"
                href="https://www.un.org/en/about-us/terms-of-use"
              >
                United Nations Terms of Use
              </a>
              .
            </p>
          </div>
        </section>
      </div>
    </PageBody>
  );
}
