import { FEATURES } from "@/lib/featureFlags";
import type { Metadata } from "next";
import { HomeCurrent } from "@/components/home/HomeCurrent";
import { HomeHeadline } from "@/components/home/HomeHeadline";
import { HomeMoney } from "@/components/home/HomeMoney";
import { homeData } from "@/components/home/home-data";
import { HomeMap } from "@/components/home/HomeMap";
import { moneyMapSystem } from "@/lib/money-map";
import { ppbZoomData } from "@/lib/ppb-zoom";
import manifest from "../../public/data/manifest.json";
import { readFileSync } from "node:fs";
import path from "node:path";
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
  const rbYear = manifest.regularBudgetContributors.default;
  const memberStates = (
    JSON.parse(
      readFileSync(
        path.join(
          process.cwd(),
          "public",
          "data",
          `regular-budget-contributors-${rbYear}.json`,
        ),
        "utf8",
      ),
    ) as { contributors: { name: string }[] }
  ).contributors
    .map((row) => row.name)
    .sort((a, b) => a.localeCompare(b));
  return (
    <VersionSwitch
      set={homeVersions}
      views={{
        map: (
          <HomeMap
            ppb={ppbZoomData()}
            system={moneyMapSystem()}
            memberStates={memberStates}
          />
        ),
        current: <HomeCurrent />,
        headline: <HomeHeadline data={data} />,
        money: <HomeMoney data={data} />,
      }}
    />
  );
}
