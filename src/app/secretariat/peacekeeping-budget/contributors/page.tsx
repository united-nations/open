import { RelatedDataPages } from "@/components/RelatedDataPages";
import { PageSourceLink } from "@/components/PageSources";
import type { Metadata } from "next";
import { SecretariatMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { PeacekeepingContributorsTreemap } from "@/components/PeacekeepingContributorsTreemap";

export const metadata: Metadata = {
  title: "UN Peacekeeping Budget — Contributors",
};

export default function ContributorsPage() {
  return (
    <>
      <PageHeading
        sources={
          <>
            Assessments come from{" "}
            <PageSourceLink source="peacekeepingAssessments" />.
          </>
        }
        title="Who funds UN peacekeeping?"
        description="Member States pay for UN peacekeeping missions through assessed contributions, based on budgets that the General Assembly approves and a scale of assessments that it sets. Explore the assessments by Member State and mission."
      />
      <section id="peacekeeping-contributors" aria-label="Contributors">
        <PageBody>
          <PeacekeepingContributorsTreemap />
        </PageBody>
      </section>
      <SecretariatMethodologyLink page="peacekeeping-contributors" />
      <RelatedDataPages page="/secretariat/peacekeeping-budget/contributors" />
    </>
  );
}
