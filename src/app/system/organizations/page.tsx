import { RelatedDataPages } from "@/components/RelatedDataPages";
import { SystemPageSources } from "@/components/PageSources";
import type { Metadata } from "next";
import { OrganizationsOverview } from "@/components/OrganizationsOverview";
import { SystemFlows } from "@/components/SystemFlows";
import { WideScreenOnly } from "@/components/WideScreenOnly";
import { EntityTrendsChart } from "@/components/EntityTrendsChart";
import { PersonnelWorkforceTrendsChart } from "@/components/PersonnelWorkforceTrendsChart";
import { CebMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { SHOW_STAFF } from "@/lib/featureFlags";

export const metadata: Metadata = {
  title: "UN System Organizations",
  description:
    "Explore UN System organizations’ revenue and expenditure, including revenue sources" +
    (SHOW_STAFF
      ? ", expenditure breakdowns, and staffing."
      : " and expenditure breakdowns."),
};

export default function SystemOrganizationsPage() {
  return (
    <>
      <PageHeading
        sources={<SystemPageSources personnel />}
        id="entities"
        title={
          SHOW_STAFF
            ? "How are UN organizations funded and staffed?"
            : "How are UN organizations funded?"
        }
        description={`The UN System brings together agencies, funds, programmes and the Secretariat. Compare their revenue, expenditure${SHOW_STAFF ? " and staff" : ""}, and see how these change over time.`}
      />
      <PageBody>
        <OrganizationsOverview>
          <p>
            The groups in the chart are based on the official{" "}
            <a href="https://sdgs.un.org/sites/default/files/2025-05/un_system_chart.pdf">
              UN System Chart
            </a>
            . Organizations that the UN System Chart does not show, or shows
            only as subsidiary bodies, are placed in one of these groups.
          </p>
          <p>
            The World Bank Group and the International Monetary Fund (IMF) are
            specialized agencies of the UN system. CEB Financial Statistics do
            not include them, so they are not in this chart. See the{" "}
            <a href="https://www.worldbank.org/en/about/annual-report/financial-summary">
              World Bank Group’s financial summary
            </a>{" "}
            and the{" "}
            <a href="https://www.imf.org/en/data/imf-finances">
              IMF’s financial reports
            </a>
            .
          </p>
        </OrganizationsOverview>
        <div className="mt-12">
          <EntityTrendsChart />
        </div>
        {SHOW_STAFF && (
          <div className="mt-12 grid gap-8 lg:grid-cols-2 lg:gap-6">
            <PersonnelWorkforceTrendsChart />
          </div>
        )}
        <WideScreenOnly note="The financial flow diagram needs a wider screen. Open this page on a tablet or computer to see it.">
          <SystemFlows />
        </WideScreenOnly>
      </PageBody>
      <CebMethodologyLink tab="organizations" />
      <RelatedDataPages page="/system/organizations" />
    </>
  );
}
