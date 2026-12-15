import { SystemPageSources } from "@/components/PageSources";
import { FunctionGeographyChart } from "@/components/FunctionGeographyChart";
import type { Metadata } from "next";
import Link from "next/link";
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
            programmes: where the money is spent, not what each country
            contributes. See {SHOW_STAFF ? "where staff are based and " : ""}
            how expenditure is divided among different areas of work.
            Contributions are on the{" "}
            <Link
              href="/system/contributors/"
              className="underline underline-offset-2"
            >
              Contributors
            </Link>{" "}
            page.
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
