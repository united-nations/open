import { RelatedDataPages } from "@/components/RelatedDataPages";
import { PageSourceLink } from "@/components/PageSources";
import type { Metadata } from "next";
import { SecretariatMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { PeacekeepingContributorsTreemap } from "@/components/PeacekeepingContributorsTreemap";

export const metadata: Metadata = {
  title: "UN Peacekeeping Budget — Assessed Contributions",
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
        description="Member States pay for UN peacekeeping missions through assessed contributions: amounts that the General Assembly sets for each Member State with an agreed scale. Explore the assessments by Member State and mission."
      />
      <section id="peacekeeping-contributors" aria-label="Assessed contributions">
        <PageBody>
          <PeacekeepingContributorsTreemap />
        </PageBody>
      </section>
      <SecretariatMethodologyLink page="peacekeeping-contributors" />
      <RelatedDataPages page="/secretariat/peacekeeping-budget/contributors" />
    </>
  );
}
