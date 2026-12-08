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
import {
  CebFundRevenueChart,
  PooledFundsOverlapCharts,
} from "@/components/PooledFundsContextCharts";
import { RelatedDataPages } from "@/components/RelatedDataPages";
import { isRouteEnabled, SYSTEM_POOLED_FUNDS_PATH } from "@/lib/navigation";
import {
  CEB_FUND_TYPES,
  formatPooledAmount,
  sumPooledAmounts,
} from "@/lib/pooledFunds";
import { sumOchaAmounts } from "@/lib/ochaFunds";
import type { PooledFundsIndex, PooledFundsOverviewData } from "@/types";
import type { OchaIndex } from "@/types/ocha";

export const metadata: Metadata = {
  title: "UN Pooled Funds",
  description:
    "Compare the Multi-Partner Trust Fund Office portfolio with OCHA's humanitarian pooled funds, see where they overlap, and how UN organizations report revenue from funds.",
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

const CEB_EXAMPLES: Record<(typeof CEB_FUND_TYPES)[number]["key"], string> = {
  interAgencyPooled:
    "Several UN organizations share one fund. A UN office holds the money, and the fund’s governance decides who gets it. Recipients name only two contributors of this type: the MPTF Office and OCHA. Other UN offices also run such funds.",
  singleAgencyThematic:
    "One UN organization collects flexible money for a broad theme and decides itself how to use it, for example UNICEF Humanitarian Action or UNFPA Supplies. Do not confuse these with the Secretariat trust funds.",
  globalVertical:
    "Large funds outside the UN for one issue, such as Gavi (vaccines), the Global Fund (AIDS, tuberculosis and malaria), the Global Environment Facility and the Global Partnership for Education. They pay UN organizations to do projects. UNDP and UNICEF receive the most.",
};

export default async function PooledFundsPage() {
  if (!isRouteEnabled(SYSTEM_POOLED_FUNDS_PATH)) notFound();
  const [mptf, ocha, overview] = await Promise.all([
    readData<PooledFundsIndex>("pooled-funds.json"),
    readData<OchaIndex>("ocha-funds.json"),
    readData<PooledFundsOverviewData>("pooled-funds-overview.json"),
  ]);
  const sharedIds = Object.entries(overview.meta.sharedFunds);
  // Funds without an annual row add nothing; a reported blank stays unknown.
  const overlapRows = [...new Set([...mptf.meta.years, ...ocha.meta.years])]
    .sort((a, b) => a - b)
    .map((year) => {
      const m = mptf.annual.find((row) => row.year === year);
      const o = ocha.annual.find((row) => row.year === year);
      const pairs = sharedIds.map(([mptfId, ochaId]) => ({
        mptf: m?.funds[mptfId] ? m.funds[mptfId].deposits : undefined,
        ocha: o?.funds[ochaId] ? o.funds[ochaId].paid : undefined,
      }));
      const mptfValues = pairs
        .map((pair) => pair.mptf)
        .filter((value) => value !== undefined);
      return {
        year,
        mptfDeposits: m ? m.totals.deposits : null,
        mptfShared: m
          ? mptfValues.length
            ? sumPooledAmounts(mptfValues)
            : 0
          : null,
        ochaPaid: o ? o.totals.paid : null,
        ochaShared: o
          ? (sumOchaAmounts(pairs.map((pair) => pair.ocha)) ?? 0)
          : null,
        // Per fund, the smaller amount is money that both sources report.
        bothShared:
          m && o
            ? pairs.reduce(
                (sum, pair) =>
                  sum + Math.max(Math.min(pair.mptf ?? 0, pair.ocha ?? 0), 0),
                0,
              )
            : null,
      };
    });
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
        <SectionHeading id="overlap" anchor="overlap">
          Where the two portfolios overlap
        </SectionHeading>
        <p className="max-w-3xl">
          Until 2023, the MPTF Office administered six of OCHA’s country-based
          pooled funds: Afghanistan, Central African Republic, Democratic
          Republic of the Congo, Somalia, South Sudan and Sudan. From 2019 to
          2022, both sources report almost the same money paid into these funds.
          In 2023, OCHA took over their administration. After that, the MPTF
          Office reports only a small part of this money. We found no other fund
          in both sources.
        </p>
        <PooledFundsOverlapCharts rows={overlapRows} />
        <p className="max-w-3xl text-sm text-gray-600">
          Each chart shows the amounts of its own source, on one scale. The grey
          part is money that both sources report, so do not add the two bars.
          From 2023, OCHA reports most money for the six funds alone. The MPTF
          Office counts a deposit in the year it arrives; OCHA counts a
          contribution in its fiscal year. OCHA data starts in 2019. Transfers
          and allocations of the six funds do not match year by year.
        </p>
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
        <dl className="grid max-w-5xl gap-4 text-sm md:grid-cols-3">
          {CEB_FUND_TYPES.map((type) => (
            <div
              key={type.key}
              className="border-l-4 pl-3"
              style={{ borderColor: type.color }}
            >
              <dt className="font-semibold text-gray-900">{type.label}</dt>
              <dd className="mt-1 text-gray-700">{CEB_EXAMPLES[type.key]}</dd>
            </div>
          ))}
        </dl>
        <CebFundRevenueChart data={overview} />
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
