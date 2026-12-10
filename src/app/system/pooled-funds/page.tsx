import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/PageBody";
import { PageHeading } from "@/components/PageHeading";
import { PooledFundsMethodologyLink } from "@/components/Methodology";
import { PooledFundsView } from "@/components/PooledFundsView";
import { RelatedDataPages } from "@/components/RelatedDataPages";
import { isRouteEnabled, SYSTEM_POOLED_FUNDS_PATH } from "@/lib/navigation";
import type { PooledFundsIndex, PooledFundsOverviewData } from "@/types";
import type { OchaIndex } from "@/types/ocha";

export const metadata: Metadata = {
  title: "UN Pooled Funds",
  description:
    "Compare two major UN pooled fund portfolios: the funds of the Multi-Partner Trust Fund Office and OCHA's humanitarian pooled funds.",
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
  const mptfUpdated = formatDate(mptf.meta.snapshotAt);
  const ochaUpdated = formatDate(ocha.meta.snapshotAt);
  return (
    <>
      <PageHeading
        id="pooled-funds"
        title="How do pooled funds support joint action?"
        description="Pooled funds combine money from many contributors. The fund’s governance then decides which organizations receive it. This page compares two major UN pooled fund portfolios: the funds that the Multi-Partner Trust Fund Office (MPTF Office) administers, and OCHA’s humanitarian pooled funds. They are not all pooled funding. Some UN organizations administer their own pooled funds, and global funds such as Gavi are outside the UN."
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
      <PooledFundsMethodologyLink />
      <RelatedDataPages page={SYSTEM_POOLED_FUNDS_PATH} />
    </>
  );
}
