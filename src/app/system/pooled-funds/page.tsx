import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatPercent } from "@un-eosg/ui/format-budget";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { SectionHeading } from "@/components/ContentHeading";
import { PooledFundsMethodologyLink } from "@/components/Methodology";
import { PooledFundsView } from "@/components/PooledFundsView";
import { CebFundRevenueChart } from "@/components/PooledFundsContextCharts";
import { RelatedDataPages } from "@/components/RelatedDataPages";
import { isRouteEnabled, SYSTEM_POOLED_FUNDS_PATH } from "@/lib/navigation";
import { formatPooledAmount } from "@/lib/pooledFunds";
import type { PooledFundsIndex, PooledFundsOverviewData } from "@/types";
import type { OchaIndex } from "@/types/ocha";

export const metadata: Metadata = {
  title: "UN Pooled Funds",
  description:
    "Compare the Multi-Partner Trust Fund Office portfolio with OCHA's humanitarian pooled funds, and see how UN organizations report revenue from funds.",
};

async function readData<T>(filename: string): Promise<T> {
  return JSON.parse(
    await readFile(path.join(process.cwd(), "public/data", filename), "utf8"),
  ) as T;
}

function formatDate(iso: string) {
  const date = iso.slice(0, 10);
  return {
    date,
    label: new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`)),
  };
}

export default async function PooledFundsPage() {
  if (!isRouteEnabled(SYSTEM_POOLED_FUNDS_PATH)) notFound();
  const [mptf, ocha, overview] = await Promise.all([
    readData<PooledFundsIndex>("pooled-funds.json"),
    readData<OchaIndex>("ocha-funds.json"),
    readData<PooledFundsOverviewData>("pooled-funds-overview.json"),
  ]);
  const cebLatest = overview.ceb.at(-1);
  if (!cebLatest) throw new Error("Pooled funds overview has no CEB years");
  const mptfUpdated = formatDate(mptf.meta.snapshotAt);
  const ochaUpdated = formatDate(ocha.meta.snapshotAt);
  return (
    <>
      <PageHeading
        id="pooled-funds"
        title="How do pooled funds support joint action?"
        description="Pooled funds combine money from many contributors. The fund’s governance then decides which organizations receive it. Compare two major pooled fund portfolios side by side: the Multi-Partner Trust Fund Office (MPTF Office) and OCHA’s humanitarian pooled funds."
        sources={
          <>
            Figures come from the{" "}
            <a
              href="https://mptf.undp.org/"
              className="underline underline-offset-2"
            >
              MPTF Office Gateway
            </a>{" "}
            (updated{" "}
            <time dateTime={mptfUpdated.date}>{mptfUpdated.label}</time>) and
            the{" "}
            <a
              href="https://pfdata.unocha.org/"
              className="underline underline-offset-2"
            >
              OCHA Pooled Funds Data Hub
            </a>{" "}
            (updated{" "}
            <time dateTime={ochaUpdated.date}>{ochaUpdated.label}</time>).
          </>
        }
      />
      <PageBody>
        <PooledFundsView sharedFunds={overview.meta.sharedFunds} />
      </PageBody>
      <PageBody className="space-y-4">
        <SectionHeading id="ceb-fund-revenue" anchor="ceb-fund-revenue">
          How UN organizations report money from funds
        </SectionHeading>
        <p className="max-w-3xl">
          The organizations that receive money from funds report it to the UN
          System Chief Executives Board (CEB). Much of it is earmarked revenue
          in three sub-types. In {cebLatest.year}, revenue from UN inter-agency
          pooled funds was{" "}
          <span className="font-semibold">
            {formatPooledAmount(cebLatest.interAgencyPooled)}
          </span>
          , or{" "}
          {formatPercent(
            (100 * cebLatest.interAgencyPooled) / cebLatest.earmarked,
          )}{" "}
          of all earmarked revenue.
        </p>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <CebFundRevenueChart data={overview} />
          </div>
        </div>
        <p className="max-w-3xl text-sm text-gray-600">
          These figures are revenue of the receiving organizations, not money
          paid into the funds. They include money from the two portfolios above,
          from thematic funds of single UN organizations and from funds outside
          the UN. Transfers between UN organizations are not netted out. Thus
          they do not add up to, and must not be added to, the portfolio
          figures. CEB reports these types from 2018. ITC did not report for
          2025. Read the{" "}
          <Link
            href="/about/#pooled-funds-methodology"
            className="underline underline-offset-2"
          >
            pooled funds methodology
          </Link>
          .
        </p>
      </PageBody>
      <PooledFundsMethodologyLink />
      <RelatedDataPages page={SYSTEM_POOLED_FUNDS_PATH} />
    </>
  );
}
