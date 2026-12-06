import { FEATURES } from "@/lib/featureFlags";
import { PublicTeaser } from "@/components/PublicTeaser";
import {
  Building2,
  FileText,
  Globe,
  Landmark,
  Network,
  Target,
} from "lucide-react";
import type { Metadata } from "next";
import { PageBody } from "@/components/PageBody";
import { ResourceLink } from "@/components/ResourceLink";
import { HomeCurrent } from "@/components/home/HomeCurrent";
import { HomeEditorial } from "@/components/home/HomeEditorial";
import { homeData } from "@/components/home/home-data";
import { VersionSwitch } from "@/components/versions/VersionSwitch";
import { homeVersions, SHOW_VERSIONS } from "@/components/versions/registry";

export const metadata: Metadata = {
  description: FEATURES.portal
    ? "Access financial information from across the UN System and the UN Secretariat. Explore contributions, organizations, locations, goals, and Secretariat budgets."
    : "A new UN Transparency Portal launches in December 2026. Download datasets from the previous portal while we prepare the new experience.",
};

/** Two versions in the portal profiles (round-1 decision D13): A, the
 * current layout with search and three figures, is the default; D, the
 * editorial home, is `?view=editorial`. */
function PortalHome() {
  const data = homeData();
  if (!SHOW_VERSIONS) return <HomeCurrent data={data} />;
  return (
    <VersionSwitch
      set={homeVersions}
      views={{
        current: <HomeCurrent data={data} />,
        editorial: <HomeEditorial data={data} />,
      }}
    />
  );
}

export default function HomePage() {
  return (
    <>
      {FEATURES.portal ? <PortalHome /> : <PublicTeaser />}
      <PageBody className="pt-0 md:pb-16">
        <h2 className="mb-8 text-2xl font-bold text-gray-900">
          Further Resources
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ResourceLink
            title="CEB Financial Statistics"
            description="Financial data from the UN Chief Executives Board for Coordination"
            href="https://unsceb.org"
            icon={Building2}
          />
          <ResourceLink
            title="UN Info"
            description="UN country-level planning and reporting platform"
            href="https://uninfo.org"
            icon={FileText}
          />
          <ResourceLink
            title="UN Financing Reports"
            description="Reports and analysis on financing the UN Development System"
            href="https://financingun.report"
            icon={Globe}
          />
          <ResourceLink
            title="UN Mandates"
            description="Database of UN mandates and resolutions"
            href="https://mandates.un.org"
            icon={Landmark}
          />
          <ResourceLink
            title="UN Results"
            description="Results and achievements of the United Nations"
            href="https://results.un.org"
            icon={Target}
          />
          <ResourceLink
            title="UN System Chart"
            description="Interactive organizational chart of the United Nations System"
            href="https://systemchart.un.org/"
            icon={Network}
          />
        </div>
      </PageBody>
    </>
  );
}
