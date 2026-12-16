import { SystemPageSources } from "@/components/PageSources";
import { FunctionGeographyChart } from "@/components/FunctionGeographyChart";
import type { Metadata } from "next";
import { LocationsMap } from "@/components/LocationsMap";
import { CebMethodologyLink } from "@/components/Methodology";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { SHOW_STAFF } from "@/lib/featureFlags";

export const metadata: Metadata = {
  title: "UN System Locations",
  description:
    "Explore where UN System funds are spent geographically" +
    (SHOW_STAFF
      ? ", and where staff are based by country of duty station."
      : "."),
};

export default function SystemLocationsPage() {
  return (
    <>
      <PageHeading
        sources={<SystemPageSources personnel uninfo />}
        id="countries"
        title={
          SHOW_STAFF
            ? "Where are funds spent and staff based?"
            : "Where are funds spent?"
        }
        description={
          <>
            Explore UN System expenditure in countries, regions and global
            programmes. See {SHOW_STAFF ? "where staff are based and " : ""}
            how expenditure is divided among different areas of work.
          </>
        }
      />
      <PageBody>
        <LocationsMap />
        <FunctionGeographyChart />
      </PageBody>
      <CebMethodologyLink tab="locations" />
    </>
  );
}
