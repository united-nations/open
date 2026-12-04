import { FEATURES } from "@/lib/featureFlags";
import type { Metadata } from "next";
import { HomeCurrent } from "@/components/home/HomeCurrent";
import { HomeHeadline } from "@/components/home/HomeHeadline";
import { HomeMoney } from "@/components/home/HomeMoney";
import { homeData } from "@/components/home/home-data";
import { VersionSwitch } from "@/components/prototype/VersionSwitch";
import { homeVersions } from "@/components/prototype/registry";

export const metadata: Metadata = {
  description: FEATURES.portal
    ? "Access financial information from across the UN System and the UN Secretariat. Explore contributions, organizations, locations, goals, and Secretariat budgets."
    : "A new UN Transparency Portal launches in December 2026. Download datasets from the previous portal while we prepare the new experience.",
};

export default function HomePage() {
  // The public profile shows the teaser; versions exist only with the portal.
  if (!FEATURES.portal) return <HomeCurrent />;
  const data = homeData();
  return (
    <VersionSwitch
      set={homeVersions}
      views={{
        current: <HomeCurrent />,
        headline: <HomeHeadline data={data} />,
        money: <HomeMoney data={data} />,
      }}
    />
  );
}
