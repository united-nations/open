import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/PageHeading";
import { PageBody } from "@/components/PageBody";
import { FundingCompactOverview } from "@/components/FundingCompactOverview";
import { FUNDING_COMPACT_SOURCES } from "@/lib/fundingCompact";
import { isRouteEnabled } from "@/lib/navigation";

export const metadata: Metadata = {
  title: "UN Funding Compact",
  description:
    "Track published Funding Compact indicators, their baselines, trends and targets for the UN development system.",
};

export default function FundingCompactPage() {
  if (!isRouteEnabled("/system/funding-compact")) notFound();
  return (
    <>
      <PageHeading
        title="Funding Compact"
        description="More predictable, flexible funding in exchange for stronger results, collaboration and efficiency. Explore annual financial source data alongside the full set of commitments between Member States and the UN development system."
        sources={
          <>
            Official benchmarks: the{" "}
            <a
              className="underline underline-offset-2"
              href={FUNDING_COMPACT_SOURCES.framework2026}
            >
              26 May 2026 monitoring framework
            </a>
            . Financial records: CEB and the Multi-Partner Trust Fund Office
            (MPTF Office). See{" "}
            <Link
              className="underline underline-offset-2"
              href="/about/#funding-compact-methodology"
            >
              sources and scope
            </Link>
            .
          </>
        }
      />
      <PageBody>
        <FundingCompactOverview />
      </PageBody>
    </>
  );
}
