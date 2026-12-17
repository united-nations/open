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
    "Explore UN System expenditure by location" +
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
            ? "Where does expenditure take place, and where are staff based?"
            : "Where does expenditure take place?"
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
