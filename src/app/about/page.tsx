import type { Metadata } from "next";
import Link from "next/link";
import {
  CebMethodology,
  SecretariatMethodology,
  SecretariatPageMethodologyContent,
  SECRETARIAT_METHODOLOGY_PAGES,
  UninfoMethodology,
} from "@/components/Methodology";
import { SectionHeading } from "@/components/ContentHeading";
import { ExpandableCard } from "@/components/ExpandableCard";
import { StaffExpandableCard } from "@/components/StaffOnly";
import { PageBody } from "@/components/PageBody";
import { PageTitle } from "@/components/PageHeading";
import { PageSourceLink } from "@/components/PageSources";
import { CEB_ASSESSMENTS_SECTION } from "@/lib/cebAssessments";
import {
  SHOW_PEACE_OPERATIONS,
  SHOW_POOLED_FUNDS,
  SHOW_STAFF,
  SHOW_UNINFO,
} from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";

export const metadata: Metadata = {
  title: "Sources and methodology",
  description:
    "Sources and preparation of each dataset on Open UN, and the data disclaimer.",
};

export default function AboutPage() {
  return (
    <PageBody className="pt-8 md:pt-10">
      <div className="max-w-prose">
        <PageTitle className="mb-2">Sources and methodology</PageTitle>
        <p className="mb-12 max-w-3xl leading-relaxed text-gray-700">
          Open UN brings together financial{SHOW_STAFF && " and staffing"}{" "}
          information about the UN System and the UN Secretariat. Below are the
          sources and preparation of each dataset, and the disclaimer. Short
          answers to common questions are on{" "}
          <Link href="/about/faq/" className="underline underline-offset-2">
            Questions and answers
          </Link>
          .
        </p>
        <section
          id="ceb-methodology"
          className="scroll-mt-20 space-y-3 text-sm leading-relaxed text-gray-600"
          aria-labelledby="ceb-methodology-title"
        >
          <SectionHeading id="ceb-methodology-title">UN System</SectionHeading>
          <div className="space-y-2">
            <CebMethodology />
            <ExpandableCard
              id={CEB_ASSESSMENTS_SECTION}
              title="Assessments and payments"
            >
              <div className="space-y-3">
                <p>
                  The <PageSourceLink source="cebAssessments" /> report
                  assessments and receipts in nominal US dollars for the
                  organizations and contributors covered. The portal keeps these
                  figures separate from assessed revenue in CEB Financial
                  Statistics. The portal shows 2024 and 2025 and sums the
                  reported amounts for each measure, including payments on rows
                  with blank assessment amounts. Blank values are unknown. A
                  total is marked partial if some observations are missing. The
                  Committee on Contributions publishes regular-budget payment
                  dates in its{" "}
                  <a
                    href="https://www.un.org/en/ga/contributions/previous_honourrolls.shtml"
                    className="underline underline-offset-2"
                  >
                    honour rolls
                  </a>
                  .
                </p>
                <p>
                  The organization and contributor views use the same assessment
                  observations, grouped by organization or by contributor.
                  Unknown payment amounts are calculated for each contributor
                  and organization before aggregation. The treemap uses assessed
                  amounts to size tiles and can expand them to show positive
                  earlier-year payments. The list and totals include reported
                  amounts that have no tile area.
                </p>
                <p>
                  After the exclusions below, the assessment and payment views
                  cover 28 organizations in each year. PAHO and UN Women appear
                  only in 2025. ITC, UNITAID and UNOPS appear only in 2024.
                  UNITAR appears in the 2020–2025 source series and is absent in
                  both years shown. Several organizations report partial
                  figures. Changes over time can reflect differences in
                  reporting coverage.
                </p>
                <p>
                  The portal excludes IRMCT in both years and ICAO in 2024 from
                  assessments, payments and outstanding-balance displays,
                  including totals, trends and assessment details, because of
                  unavailable payment data. IRMCT’s payment fields are blank in
                  2024 and recorded as zeros in 2025 despite unavailable
                  collection data. ICAO has blank same-year payment fields for
                  36 contributors in 2024 and is included in 2025. The original
                  observations remain in the data downloads.
                </p>
                <p>
                  Totals sum the organizations’ reported figures. ITC and UN
                  Women include allocations from assessments already reported
                  under the UN Secretariat, so totals can include overlapping
                  amounts.
                </p>
                <p>
                  The reported trend shows receipts in the year CEB records
                  them, with payments toward that year and earlier years shown
                  separately. Grey shows assessed amounts with blank
                  current-year receipts. CEB groups earlier-year receipts
                  together by year received.
                </p>
                <p>
                  Reported outstanding assessments come from Table 7 of CEB’s
                  reports on the budgetary and financial situation of the UN
                  system. They include current and prior assessment years. The
                  portal preserves CEB’s reported amounts and displays the
                  original table footnotes for the selected year below the
                  charts for 2024 and 2025. A separate organization-filtered
                  trend shows reported balances for 2020–2025, with reporting
                  dates and source citations in tooltips. IRMCT is excluded
                  throughout this trend and ICAO is excluded in 2024. Missing
                  balances remain gaps, and separate reported balances are shown
                  as separate points without connecting them across reports.
                </p>
                <p>
                  Outstanding-balance sources:{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/media/reports/report-3755-A77507-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-5-Oct-2022.pdf#page=140"
                  >
                    A/77/507 (2020–2021)
                  </a>
                  ,{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/media/reports/report-3825-A79494-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2024.pdf#page=29"
                  >
                    A/79/494 (2022–2023)
                  </a>
                  , and{" "}
                  <a
                    className="underline"
                    href="https://www.unsceb.org/assets/media/reports/report-3983-A81408-Budgetary-and-financial-situation-of-the-organizations-of-the-UN-system-2026.pdf#page=28"
                  >
                    A/81/408 (2024–2025)
                  </a>
                  .
                </p>
              </div>
            </ExpandableCard>
            <StaffExpandableCard id="personnel-methodology" title="Personnel">
              <div className="space-y-3">
                <p>
                  <PageSourceLink source="personnel" /> counts staff who, on 31
                  December, held a contract of at least one year or had been
                  employed for at least one year. Temporary appointments are
                  included after one year of employment. Consultants, individual
                  contractors and other non-staff personnel are excluded. These
                  figures therefore do not describe every person working with
                  the UN System.
                </p>
                <p>
                  The personnel exports use five{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/data-download/"
                  >
                    CEB HR downloads
                  </a>
                  :{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/data/HR/organization.csv"
                  >
                    organizations
                  </a>
                  ,{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/data/HR/composition.csv"
                  >
                    grade and gender
                  </a>
                  ,{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/data/HR/duty_station.csv"
                  >
                    duty stations
                  </a>
                  ,{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/data/HR/nationality.csv"
                  >
                    nationality
                  </a>
                  , and{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/data/HR/others.csv"
                  >
                    age and length of service
                  </a>
                  . Definitions follow the{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/assets/data/HR/ceb_hr_codebook_v1.0.md?v=1.0"
                  >
                    CEB personnel data codebook
                  </a>
                  . Current source files supply every available historical year.
                  Organizations remain responsible for the accuracy and
                  completeness of their submissions.
                </p>
                <p>
                  HR reporting boundaries differ from financial reporting. UN
                  Secretariat staff include its reported departments, offices
                  and missions, including UNEP, UNODC and UN-Habitat. The CEB
                  secretariat, JIU, ICSC and UNJSPF remain separately reported
                  as in the downloads. CEB’s published personnel reports can
                  group these differently. Organization and country names follow
                  the current source labels across years. Changes in
                  participation and reporting coverage can affect trends.
                </p>
                <p>
                  The Staff treemap on Organizations shows the reported UN
                  entities directly within the Secretariat, without additional
                  mission or department groupings. Their headcounts are counted
                  once within UN. The HR entry DPO is the Department of Peace
                  Operations, not the financial UN-DPO aggregate. Entity-level
                  grade, gender, duty station and nationality are not inferred
                  from Secretariat-wide breakdowns.
                </p>
                <p>
                  Locations groups staff by country of duty station. Age and
                  length of service are available only for the whole system.
                  Length of service means completed years in the reporting
                  organization.
                </p>
                <p>
                  Relative stacked-area trends show each gender, age band or
                  length-of-service band as a share of all recorded staff in
                  that year, including unknown categories. Gender trends follow
                  the selected organization; an unavailable organization-year
                  stays a gap. Age and length-of-service trends cover the whole
                  system.
                </p>
                <p>
                  Missing source values remain unknown. Under CEB’s codebook, an
                  absent combination records no staff for that combination; an
                  unavailable dataset or year is not a zero. Unmapped staff
                  remain in the data and can be found in the Locations list.
                  Country markers show illustrative country coordinates, rather
                  than precise staff locations. Counts from different HR
                  dimensions are alternative breakdowns of staff and are never
                  added together. Additional report-only HR tables are available
                  in the{" "}
                  <a
                    className="underline"
                    href="https://unsceb.org/statistics/human-resources-statistics/"
                  >
                    annual CEB personnel reports
                  </a>
                  .
                </p>
              </div>
            </StaffExpandableCard>
            {SHOW_POOLED_FUNDS && (
              <ExpandableCard
                id="pooled-funds-methodology"
                title="Pooled funds — MPTF Office"
              >
                <div className="space-y-3">
                  <p>
                    The{" "}
                    <a className="underline" href="https://mptf.undp.org/">
                      MPTF Office Gateway
                    </a>{" "}
                    supplies annual financial observations for funds and joint
                    programmes administered by the UN Multi-Partner Trust Fund
                    Office. This portfolio includes several source-defined fund
                    typologies; it is not a complete inventory of UN
                    inter-agency pooled funding. OCHA’s{" "}
                    <a className="underline" href="https://pfdata.unocha.org/">
                      Pooled Funds Data Hub
                    </a>{" "}
                    reports CERF and Country-based Pooled Funds separately.
                  </p>
                  <p>
                    Calendar-year amounts are nominal US dollars.{" "}
                    <a
                      className="underline"
                      href="https://mptf.undp.org/analyze-all-contributions"
                    >
                      Contributor deposits
                    </a>{" "}
                    are cash received during the selected year, before
                    separately reported refunds. The main deposits measure
                    excludes rows explicitly classified by MPTF as feeder-fund
                    contributions. These transfers between funds remain visible
                    in fund sidebars. Commitments, recognized contribution
                    revenue and cash deposits are different measures.
                  </p>
                  <p>
                    <a
                      className="underline"
                      href="https://mptf.undp.org/analyze-all-projects"
                    >
                      Recipient observations
                    </a>{" "}
                    provide net transfers, after refunds from participating
                    organizations, and reported expenditure. Transfers and
                    expenditure are unconsolidated: fund recipients can
                    themselves be pooled funds, so the same resources can appear
                    at several reporting levels. Participating organizations use
                    their own accounting bases. Interim expenditure reporting is
                    voluntary; consult the fund’s latest financial report for
                    certified figures.
                  </p>
                  <p>
                    Every annual import checks complete pagination and
                    reconciles fund, contributor and recipient rows to the
                    Gateway’s controls. Source classifications and source agency
                    identities are retained. Missing observations remain
                    unavailable, reported zeros stay zero, and signed
                    adjustments are preserved. Annual flows do not establish
                    closing balances or comparable delivery rates. Metadata
                    absent in a year is shown as not specified.
                  </p>
                  <p>
                    Contributor and organization links use exact canonical
                    identities available in the corresponding year’s CEB data.
                    These relationships do not attribute a donor’s pooled
                    deposit to a particular recipient, project, country or SDG.
                    MPTF amounts are separate from CEB and Secretariat figures
                    and must not be added to them. No account-level
                    reconciliation with Secretariat trust-fund schedules is
                    applied.
                  </p>
                  <p>
                    The{" "}
                    <Link className="underline" href="/system/pooled-funds/">
                      pooled funds overview
                    </Link>{" "}
                    shows the two portfolios side by side. Until 2023, the MPTF
                    Office administered six OCHA country-based pooled funds:
                    Afghanistan, Central African Republic, Democratic Republic
                    of the Congo, Somalia, South Sudan and Sudan. A reviewed
                    list identifies these funds; their MPTF deposits matched
                    OCHA paid contributions within US$111,000 per fund and year
                    in 2019–2022. The MPTF chart marks these deposits. The two
                    portfolios share one scale but are not added together. The
                    overview also shows CEB revenue sub-types for UN
                    inter-agency pooled funds, single-agency thematic funds and
                    global vertical funds, as defined by the{" "}
                    <a
                      className="underline"
                      href="https://www.unsceb.org/data-standards-united-nations-system-wide-reporting-financial-data/"
                    >
                      UN Data Standards
                    </a>
                    . The receiving organizations report this revenue. It
                    includes transfers from both portfolios and from funds that
                    other organizations administer, so it does not measure
                    contributions to pooled funds. CEB reports these sub-types
                    from 2018.
                  </p>
                  <p>
                    <Link
                      className="underline"
                      href="/system/pooled-funds/mptf/"
                    >
                      Explore pooled funds
                    </Link>{" "}
                    or read the{" "}
                    <a
                      className="underline"
                      href="https://mptf.undp.org/page/un-pooled-funding-key-concepts-and-terms"
                    >
                      MPTF definitions
                    </a>
                    .
                  </p>
                </div>
              </ExpandableCard>
            )}
            {SHOW_POOLED_FUNDS && (
              <ExpandableCard
                id="ocha-pooled-funds-methodology"
                title="Pooled funds — OCHA humanitarian funds"
              >
                <div className="space-y-3">
                  <p>
                    The{" "}
                    <a className="underline" href="https://pfdata.unocha.org/">
                      OCHA Pooled Funds Data Hub
                    </a>{" "}
                    supplies official downloadable contribution, sector
                    allocation and project datasets for the Central Emergency
                    Response Fund (CERF) and country-based and regional pooled
                    funds (CBPFs). These include allocations to UN agencies,
                    international and national NGOs, and other partners.
                  </p>
                  <p>
                    Coverage is 2019–2025, the closed years for which both
                    portfolios are checked against the Data Hub’s financial
                    totals. Current and future years are excluded. Earlier years
                    are not offered in this combined view. Amounts are nominal
                    US dollars. Paid contributions and outstanding pledges use
                    the source fiscal year; allocations use the source
                    allocation year. Allocations are not expenditure or proof of
                    cash transfer. Contributions and allocations in a year need
                    not match.
                  </p>
                  <p>
                    Sector allocation amounts determine all allocation totals,
                    including recipient and project breakdowns. Project
                    descriptions and recipient identities enrich these amounts;
                    missing details remain visible as unspecified. Separately
                    reported project budgets can differ from sector allocations
                    and do not replace them. The Data Hub’s contribution charts
                    truncate amounts to whole dollars; the contribution
                    downloads retain cents. Signed adjustments, including
                    negative pledges, are preserved.
                  </p>
                  <p>
                    CERF is one global fund: country names in its allocation
                    data are destinations, not separate funds. Regional
                    contribution envelopes remain separate from their country
                    allocation envelopes; their contributions are not
                    apportioned to countries. Explicit equivalents reconcile
                    fund labels across OCHA downloads, while older country funds
                    remain separate from newer regional envelopes. Missing
                    fund-year measures remain unavailable.
                  </p>
                  <p>
                    Contributor and organization links use established portal
                    identities with matching CEB coverage in the same year.
                    Source contributor and recipient categories are retained;
                    NGO and generic recipient buckets are not recast as UN
                    organizations. Contributions do not establish
                    donor-to-project funding flows.
                  </p>
                  <p>
                    Several humanitarian funds also appear in the Multi-Partner
                    Trust Fund Office portfolio. OCHA allocations, MPTF Office
                    deposits and transfers, and CEB recognized revenue describe
                    different stages of potentially overlapping financing. These
                    totals must not be added together or added to Secretariat
                    figures. No trust-fund account reconciliation is applied.
                  </p>
                  <p>
                    <Link
                      className="underline"
                      href="/system/pooled-funds/ocha/"
                    >
                      Explore OCHA humanitarian funds
                    </Link>{" "}
                    or use the Data Hub’s CSV downloads for the original
                    observations. Source URLs, retrieval dates, hashes and
                    annual financial checks are retained with each import.
                  </p>
                </div>
              </ExpandableCard>
            )}
            {SHOW_UNINFO && (
              <section aria-labelledby="uninfo-methodology">
                <ExpandableCard
                  id="uninfo-methodology"
                  title="Cooperation Frameworks — UNINFO"
                >
                  <UninfoMethodology />
                </ExpandableCard>
              </section>
            )}
          </div>
        </section>
        <section
          id="secretariat-methodology"
          className="mt-8 scroll-mt-20 space-y-3 border-t border-gray-200 pt-4"
          aria-labelledby="secretariat-methodology-title"
        >
          <SectionHeading id="secretariat-methodology-title">
            UN Secretariat Financials
          </SectionHeading>
          <div className="space-y-2 text-sm leading-relaxed text-gray-600">
            <SecretariatMethodology />
            {SECRETARIAT_METHODOLOGY_PAGES.filter(
              (page) => page.id !== "peace-operations" || SHOW_PEACE_OPERATIONS,
            ).map((page) => (
              <section
                key={page.id}
                aria-labelledby={`secretariat-${page.id}`}
                className="space-y-4"
              >
                <ExpandableCard
                  id={`secretariat-${page.id}`}
                  title={page.title}
                >
                  {isRouteEnabled(page.href) && (
                    <p className="mb-4">
                      <span aria-hidden="true">→</span>{" "}
                      <Link
                        href={page.href}
                        className="underline underline-offset-2"
                      >
                        View the {page.title} data page
                      </Link>
                    </p>
                  )}
                  <SecretariatPageMethodologyContent page={page.id} />
                </ExpandableCard>
              </section>
            ))}
          </div>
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
              Data on this website and in its downloads is not authoritative. As
              described in the methodology notes above, the portal compiles
              existing datasets and automatically extracts figures from source
              documents. Consult the original datasets and documents for
              authoritative figures, definitions, methodology and limitations.
            </p>
            <p>
              The portal provides data and visualizations as is, without
              guarantees of accuracy, completeness or timeliness. Source data
              may be revised, and reporting coverage and methods may vary by
              source and year.
            </p>
            <p>
              When reusing data, cite the original source and follow its terms
              of use. Acknowledge Open UN when reusing its charts or
              calculations.
            </p>
            <p>
              Geographic names, designations and boundaries are shown for
              reference, without implying a United Nations position on legal
              status or boundaries, or any official endorsement or acceptance.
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
