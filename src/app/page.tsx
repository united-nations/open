import { FEATURES } from "@/lib/featureFlags";
import { PublicTeaser } from "@/components/PublicTeaser";
import type { Metadata } from "next";
import { PageBody } from "@/components/PageBody";
import { ResourceLink } from "@/components/ResourceLink";
import { SectionHeading } from "@/components/ContentHeading";
import { PortalHome } from "@/components/home/PortalHome";
import { LegacyDownloads } from "@/components/LegacyDownloads";

export const metadata: Metadata = {
  description: FEATURES.portal
    ? "Access financial information from across the UN System and the UN Secretariat. Explore contributions, organizations, locations, goals, and Secretariat budgets."
    : "Open UN launches in December 2026. Download datasets from the previous portal while we prepare the new experience.",
};

export default function HomePage() {
  return (
    <>
      {FEATURES.portal ? <PortalHome /> : <PublicTeaser />}
      <PageBody className="pt-0 md:pb-16">
        {FEATURES.portal && (
          <LegacyDownloads
            className="mb-12"
            title="Datasets from the previous portal"
            sectionHeading
          />
        )}
        <section aria-labelledby="further-resources">
          <SectionHeading id="further-resources">
            More UN resources
          </SectionHeading>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <ResourceLink
              title="CEB Financial Statistics"
              description="Financial data from the UN Chief Executives Board for Coordination"
              href="https://unsceb.org"
            />
            <ResourceLink
              title="UN Info"
              description="UN country-level planning and reporting platform"
              href="https://uninfo.org"
            />
            <ResourceLink
              title="UN Financing Reports"
              description="Reports and analysis on financing the UN Development System"
              href="https://financingun.report"
            />
            <ResourceLink
              title="UN Mandates"
              description="Database of UN mandates and resolutions"
              href="https://mandates.un.org"
            />
            <ResourceLink
              title="UN Results"
              description="Results and achievements of the United Nations"
              href="https://results.un.org"
            />
            <ResourceLink
              title="UN System Chart"
              description="Interactive organizational chart of the United Nations System"
              href="https://systemchart.un.org/"
            />
          </div>
        </section>
      </PageBody>
    </>
  );
}
