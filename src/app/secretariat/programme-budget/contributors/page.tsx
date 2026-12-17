import { RelatedDataPages } from "@/components/RelatedDataPages";
import { PageSourceLink } from "@/components/PageSources";
import { SHOW_REGULAR_BUDGET_OUTSTANDING } from "@/lib/featureFlags";
import type { Metadata } from "next";
import { SecretariatMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { RegularBudgetContributorsTreemap } from "@/components/RegularBudgetContributorsTreemap";

export const metadata: Metadata = {
  title: "UN Programme Budget — Contributors",
};

export default function ContributorsPage() {
  return (
    <>
      <PageHeading
        sources={
          <>
            Assessments come from <PageSourceLink source="regularAssessments" />
            , payment status and dates from the{" "}
            <PageSourceLink source="honourRoll" />
            {SHOW_REGULAR_BUDGET_OUTSTANDING && (
              <>
                , and outstanding balances from{" "}
                <PageSourceLink source="financialSituation" />
              </>
            )}
            .
          </>
        }
        title="Who funds the regular budget?"
        description={
          SHOW_REGULAR_BUDGET_OUTSTANDING
            ? "Member States pay for the UN regular budget through assessed contributions, based on budgets that the General Assembly approves and a scale of assessments that it sets. Compare the assessments, track payment status and explore outstanding balances over time."
            : "Member States pay for the UN regular budget through assessed contributions, based on budgets that the General Assembly approves and a scale of assessments that it sets. Compare the assessments and track payment status over time."
        }
      />
      <section id="programme-budget-contributors" aria-label="Contributors">
        <PageBody>
          <RegularBudgetContributorsTreemap />
        </PageBody>
      </section>
      <SecretariatMethodologyLink page="programme-budget-contributors" />
      <RelatedDataPages page="/secretariat/programme-budget/contributors" />
    </>
  );
}
