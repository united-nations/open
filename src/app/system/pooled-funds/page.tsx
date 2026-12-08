import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/PageBody";
import { PooledFundsLandingMethodologyLink } from "@/components/Methodology";
import { PageHeading } from "@/components/PageHeading";
import { PooledFundsLandingCharts } from "@/components/PooledFundsLandingCharts";
import { RelatedDataPages } from "@/components/RelatedDataPages";
import { SectionLinkCards } from "@/components/SectionLinkCards";
import {
  isRouteEnabled,
  SYSTEM_MPTF_PATH,
  SYSTEM_OCHA_FUNDS_PATH,
  SYSTEM_POOLED_FUNDS_PATH,
} from "@/lib/navigation";
import { formatPooledAmount } from "@/lib/pooledFunds";
import { formatPercent } from "@un-eosg/ui/format-budget";
import type { PooledFundsIndex, PooledFundsOverviewData } from "@/types";
import type { OchaIndex } from "@/types/ocha";

export const metadata: Metadata = {
  title: "UN Pooled Funds",
  description:
    "Explore UN pooled funds through the Multi-Partner Trust Fund Office portfolio and OCHA's humanitarian pooled funds.",
};

async function readIndex<T>(filename: string): Promise<T> {
  return JSON.parse(
    await readFile(path.join(process.cwd(), "public/data", filename), "utf8"),
  ) as T;
}

export default async function PooledFundsLandingPage() {
  if (!isRouteEnabled(SYSTEM_POOLED_FUNDS_PATH)) notFound();
  const [mptf, ocha, overview] = await Promise.all([
    readIndex<PooledFundsIndex>("pooled-funds.json"),
    readIndex<OchaIndex>("ocha-funds.json"),
    readIndex<PooledFundsOverviewData>("pooled-funds-overview.json"),
  ]);
  const cebLatest = overview.ceb.at(-1);
  const mptfLatest = mptf.annual.at(-1);
  const ochaLatest = ocha.annual.at(-1);
  if (!mptfLatest || !ochaLatest || !cebLatest)
    throw new Error("Pooled fund indexes contain no annual totals");
  const links = [
    {
      href: SYSTEM_MPTF_PATH,
      label: "Multi-Partner Trust Fund Office",
      detail: (
        <>
          <span className="font-semibold">
            {formatPooledAmount(mptfLatest.totals.deposits)}
          </span>{" "}
          deposits in {mptfLatest.year}
        </>
      ),
    },
    {
      href: SYSTEM_OCHA_FUNDS_PATH,
      label: "OCHA humanitarian funds",
      detail: (
        <>
          <span className="font-semibold">
            {formatPooledAmount(ochaLatest.totals.paid)}
          </span>{" "}
          paid contributions in {ochaLatest.year}
        </>
      ),
    },
  ];
  return (
    <>
      <PageHeading
        id="pooled-funds"
        title="How do pooled funds support joint action?"
        description="Pooled funds combine resources from many contributors. A common governance body then allocates them to several UN organizations and partners. Explore two large portfolios of UN pooled funds and how they relate to the revenue of UN organizations."
        sources={
          <>
            Figures come from the{" "}
            <a
              href="https://mptf.undp.org/"
              className="underline underline-offset-2"
            >
              MPTF Office Gateway
            </a>{" "}
            and the{" "}
            <a
              href="https://pfdata.unocha.org/"
              className="underline underline-offset-2"
            >
              OCHA Pooled Funds Data Hub
            </a>
            .
          </>
        }
      />
      <PageBody>
        <SectionLinkCards links={links} columns={2} />
        <p className="mt-8 max-w-3xl">
          In {cebLatest.year}, UN organizations reported{" "}
          <span className="font-semibold">
            {formatPooledAmount(cebLatest.interAgencyPooled)}
          </span>{" "}
          in revenue from UN inter-agency pooled funds:{" "}
          {formatPercent(
            (100 * cebLatest.interAgencyPooled) / cebLatest.earmarked,
          )}{" "}
          of their earmarked revenue and{" "}
          {formatPercent((100 * cebLatest.interAgencyPooled) / cebLatest.total)}{" "}
          of their total revenue. Funds that other UN organizations administer
          are not part of the two portfolios below.
        </p>
        <PooledFundsLandingCharts data={overview} />
        <div className="mt-6 max-w-3xl space-y-2 text-sm text-gray-600">
          <p>
            The two portfolios overlap: until 2023 the Multi-Partner Trust Fund
            Office administered six of OCHA’s country-based pooled funds
            (Afghanistan, Central African Republic, Democratic Republic of the
            Congo, Somalia, South Sudan and Sudan). Both sources report deposits
            to these funds. Their portfolio totals must not be added together.
          </p>
          <p>
            CEB figures show revenue as the receiving organizations report it,
            including transfers from both portfolios and from funds that other
            UN organizations administer. They are not contributions, and
            transfers between UN organizations are not netted out. CEB reports
            these fund types from 2018. ITC did not report for 2025. Read the{" "}
            <Link
              href="/about/#pooled-funds-methodology"
              className="underline underline-offset-2"
            >
              pooled funds methodology
            </Link>
            .
          </p>
        </div>
      </PageBody>
      <PooledFundsLandingMethodologyLink />
      <RelatedDataPages page={SYSTEM_POOLED_FUNDS_PATH} />
    </>
  );
}
