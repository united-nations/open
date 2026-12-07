import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/PageHeading";
import { PageBody } from "@/components/PageBody";
import { OchaFundsOverview } from "@/components/OchaFundsOverview";
import { RelatedDataPages } from "@/components/RelatedDataPages";
import { isRouteEnabled } from "@/lib/navigation";
import type { OchaIndex } from "@/types/ocha";

export const metadata: Metadata = {
  title: "OCHA Humanitarian Pooled Funds",
  description:
    "Explore contributions and allocations through CERF and OCHA country-based and regional humanitarian pooled funds.",
};

export default async function OchaFundsPage() {
  if (!isRouteEnabled("/system/pooled-funds/ocha")) notFound();
  const { meta } = JSON.parse(
    await readFile(
      path.join(process.cwd(), "public/data/ocha-funds.json"),
      "utf8",
    ),
  ) as OchaIndex;
  const updatedDate = meta.snapshotAt.slice(0, 10);
  const updatedLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${updatedDate}T00:00:00Z`));
  return (
    <>
      <PageHeading
        id="ocha-pooled-funds"
        title="How do pooled funds support humanitarian action?"
        description="Explore the Central Emergency Response Fund (CERF) and OCHA’s country-based and regional pooled funds: who contributes, which partners receive allocations, and which sectors and countries they support."
        sources={
          <>
            Figures come from the{" "}
            <a
              className="underline underline-offset-2"
              href="https://pfdata.unocha.org/"
            >
              OCHA Pooled Funds Data Hub
            </a>
            . Last updated: <time dateTime={updatedDate}>{updatedLabel}</time>.
          </>
        }
      />
      <PageBody>
        <OchaFundsOverview />
      </PageBody>
      <PageBody className="pt-0">
        <p className="text-sm text-gray-600">
          Annual coverage: {meta.years[0]}–{meta.years.at(-1)}. Read the{" "}
          <Link
            className="underline underline-offset-2"
            href="/about/#ocha-pooled-funds-methodology"
          >
            OCHA pooled funds methodology
          </Link>{" "}
          or explore further detail in the{" "}
          <a className="underline" href="https://pfdata.unocha.org/">
            OCHA Data Hub
          </a>
          .
        </p>
      </PageBody>
      <RelatedDataPages page="/system/pooled-funds" />
    </>
  );
}
