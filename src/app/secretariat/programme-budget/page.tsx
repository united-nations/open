import { RelatedDataPages } from "@/components/RelatedDataPages";
import { PageSourceLink } from "@/components/PageSources";
import type { Metadata } from "next";
import { SecretariatMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { ProgrammeBudgetTrends } from "@/components/ProgrammeBudgetTrends";
import { programmeBudgetTrendRows } from "@/lib/staticTrendData";
import { RegularBudgetView } from "@/components/RegularBudgetView";
import { ProgrammeBudgetByArea } from "@/components/ppb-areas/ProgrammeBudgetByArea";
import { VersionSwitch } from "@/components/prototype/VersionSwitch";
import { programmeBudgetVersions } from "@/components/prototype/registry";
import { programmeBudgetAreas } from "@/lib/ppb-areas";
import { ProgrammeBudgetZoom } from "@/components/zoom-treemap/ProgrammeBudgetZoom";
import { ppbZoomData } from "@/lib/ppb-zoom";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "UN Programme Budget",
  description:
    "Compare programme-budget expenditure, approved and proposed budgets, and explore Member State assessments and payment status.",
};

export default async function ProgrammeBudgetPage() {
  const trends = await programmeBudgetTrendRows();
  const current = (
    <>
      <PageHeading
        sources={
          <>
            Figures come from the <PageSourceLink source="programmeBudget" />.
          </>
        }
        id="regular-budget-spending"
        title="How is the programme budget allocated?"
        description="Compare expenditure with approved and proposed budgets, by budget part, section and entity."
      />
      <PageBody>
        <RegularBudgetView />
        <ProgrammeBudgetTrends datasets={trends} />
      </PageBody>
      <SecretariatMethodologyLink page="programme-budget" />
      <RelatedDataPages page="/secretariat/programme-budget" />
    </>
  );
  return (
    <VersionSwitch
      set={programmeBudgetVersions}
      views={{
        current,
        "by-area": <ProgrammeBudgetByArea page={programmeBudgetAreas()} />,
        zoom: (
          <Suspense>
            <ProgrammeBudgetZoom data={ppbZoomData()} />
          </Suspense>
        ),
      }}
    />
  );
}
