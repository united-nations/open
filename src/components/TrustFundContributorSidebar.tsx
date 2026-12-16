"use client";
import { InfoHint } from "@/components/InfoHint";
import { TrustFundFlowBreakdown } from "@/components/TrustFundFlowBreakdown";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { SourceCalculation } from "@/components/SourceCalculation";
import { RowDetails, RowDetailsAmount } from "@/components/RowDetails";
import { ExpandHint } from "@/components/ExpandHint";
import { formatBudget as sharedFormatBudget } from "@un-eosg/ui/format-budget";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { SidebarControls } from "@/components/SidebarControls";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useYearFiles } from "@/hooks/useYearFiles";
import { YearNotice } from "@/components/YearNotice";
import { useCarriedQuery, useGlobalYear } from "@/lib/globalYear";
import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelSection,
  FinancialPanelHeading,
  FinancialPanelBar,
} from "@un-eosg/ui/components/financial-panel-parts";
import { FinancialBreakdownRow } from "@un-eosg/ui/components/financial-breakdown-row";
import type {
  BudgetNodeSource,
  TrustFundContributor,
  TrustFundContributorsData,
} from "@/types";

import {
  FinancingInstrumentChart,
  type FinancingInstrumentDataPoint,
} from "@/components/charts/FinancingInstrumentChart";
import { useYearRanges } from "@/lib/useYearRanges";

const currency = sharedFormatBudget;

export function TrustFundContributorSidebar({
  name,
  data,
  error,
  onClose,
}: {
  name: string;
  /** Page data of the global year; null while it loads or when it has none. */
  data: TrustFundContributorsData | null;
  error?: string | null;
  onClose: () => void;
}) {
  const year = useGlobalYear();
  const yearRanges = useYearRanges();
  const years = yearRanges.trustFundContributors.years;
  const hasYear = years.includes(year);
  const files = useYearFiles<TrustFundContributorsData>(
    "trust-fund-contributors",
    years,
  );
  const matches = files.files?.map(({ key, data: file }) => ({
    year: key,
    match: file.contributors.find((item) => item.name === name),
  }));
  const itemYears = matches
    ?.filter((item) => item.match)
    .map((item) => item.year);
  const contributor = data?.contributors.find((item) => item.name === name);
  const controls = (
    <>
      <PanelYearSelector years={itemYears ?? years} />
      <SidebarControls
        shareHash={`trust-fund-contributor=${encodeURIComponent(name)}`}
        onClose={onClose}
        closeLabel="Close sidebar"
      />
    </>
  );
  if (hasYear && !error && data && contributor)
    return (
      <TrustFundContributorDetails
        contributor={contributor}
        meta={data.meta}
        canLinkToFunds={yearRanges.budgetTrustFunds.years.includes(year)}
        trend={
          files.error
            ? { error: files.error }
            : matches
              ? {
                  points: matches.map(({ year: key, match }) => ({
                    year: String(key),
                    ...(match ? { contributions: match.amount_usd } : {}),
                  })),
                  sources: Object.fromEntries(
                    matches.map(({ year: key, match }) => [
                      String(key),
                      match?.destinations.flatMap(
                        (fund) => fund.supportingSources ?? [],
                      ) ?? [],
                    ]),
                  ),
                }
              : null
        }
        controls={controls}
        onClose={onClose}
      />
    );
  const loading = hasYear && !error && !files.error && (!data || !itemYears);
  return (
    <DetailDrawer
      titleId="trust-fund-contributor-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{name}</DrawerTitle>}
        titleId="trust-fund-contributor-title"
        subtitle={`Contributions and transfers · ${year}`}
        busy={loading}
        controls={controls}
        notice={
          !hasYear
            ? undefined
            : error || files.error
              ? { tone: "error", description: error ?? files.error }
              : loading
                ? { tone: "empty", description: "Loading contributor details…" }
                : itemYears?.length === 0
                  ? {
                      tone: "empty",
                      description:
                        "No contributions or transfers are published for this contributor in any year.",
                    }
                  : undefined
        }
        className="bg-white sm:w-full"
      >
        {!hasYear && (
          <YearNotice
            year={year}
            years={years}
            what="Trust fund contributor data"
          />
        )}
        {hasYear && !loading && !error && itemYears && itemYears.length > 0 && (
          <YearNotice
            year={year}
            years={itemYears}
            what={`Contributions and transfers of ${name}`}
          />
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}

function TrustFundContributorDetails({
  contributor,
  meta,
  canLinkToFunds,
  trend: trendState,
  controls,
  onClose,
}: {
  contributor: TrustFundContributor;
  meta: TrustFundContributorsData["meta"];
  /** The trust-fund page has the same year, so its fund panels can open. */
  canLinkToFunds: boolean;
  /** All years of this contributor; null while they load. */
  trend:
    | {
        points: FinancingInstrumentDataPoint[];
        sources: Record<string, BudgetNodeSource[]>;
      }
    | { error: string }
    | null;
  controls: React.ReactNode;
  onClose: () => void;
}) {
  const carriedQuery = useCarriedQuery();
  const contributorSources = contributor.destinations.flatMap(
    (fund) => fund.supportingSources ?? [],
  );
  const isUnitemized = contributor.counterparty_group === "Unspecified";
  const amountLabel = isUnitemized
    ? "Voluntary contributions"
    : "Net contributions and transfers";
  const trend = trendState && "points" in trendState ? trendState.points : null;
  const trendSources =
    trendState && "sources" in trendState ? trendState.sources : {};
  const trendError =
    trendState && "error" in trendState ? trendState.error : null;
  const trendIncomplete =
    trend?.some((point) => !("contributions" in point)) ?? false;
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const groups = useMemo(() => {
    const grouped = new Map<
      string,
      {
        entity_id: string | null;
        entity_name: string;
        amount: number;
        funds: TrustFundContributor["destinations"];
      }
    >();
    for (const destination of contributor.destinations) {
      const key = destination.entity_id ?? "unresolved";
      const current = grouped.get(key) ?? {
        entity_id: destination.entity_id,
        entity_name: destination.entity_name ?? "Unmapped Trust Funds",
        amount: 0,
        funds: [],
      };
      current.amount += destination.amount_usd;
      current.funds.push(destination);
      grouped.set(key, current);
    }
    return [...grouped.values()].sort((a, b) => b.amount - a.amount);
  }, [contributor]);

  return (
    <DetailDrawer
      titleId="trust-fund-contributor-title"
      onClose={onClose}
      className="sm:w-[32rem]"
    >
      <FinancialDetailPanel
        title={<DrawerTitle>{contributor.name}</DrawerTitle>}
        titleId="trust-fund-contributor-title"
        subtitle={`${isUnitemized ? "Contributors unspecified" : "Contributions and transfers · All contributor categories"} · ${meta.year}`}
        controls={controls}
        total={{
          label: amountLabel,
          value: (
            <Tooltip
              interactive
              width={380}
              content={
                <SourceCalculation
                  references={
                    isUnitemized
                      ? (contributor.flows?.flatMap(
                          (flow) => flow.supportingSources ?? [],
                        ) ?? contributorSources)
                      : contributorSources
                  }
                  amount={contributor.amount_usd}
                />
              }
            >
              <InfoHint>{currency(contributor.amount_usd)}</InfoHint>
            </Tooltip>
          ),
        }}
        className="bg-white sm:w-full"
      >
        <>
          {isUnitemized && (
            <p className="text-sm text-gray-600">
              Schedule 8.1 reports voluntary contributions by recipient fund
              without listing contributors.
            </p>
          )}
          {contributor.note && (
            <p className="text-sm text-gray-600">{contributor.note}</p>
          )}
          {contributor.negative_amount_usd < 0 && (
            <dl className="mt-2 space-y-1 text-xs text-gray-600">
              {[
                {
                  label: "Positive rows",
                  amount: contributor.positive_amount_usd,
                },
                {
                  label: "Negative rows",
                  amount: contributor.negative_amount_usd,
                },
              ].map(({ label, amount }) => {
                const inputs = contributorSources.filter(
                  (source) =>
                    source.operand &&
                    (source.operand.rowSign ??
                      Math.sign(source.operand.amount)) === Math.sign(amount),
                );
                return (
                  <div key={label} className="flex justify-between">
                    <dt>{label}</dt>
                    <dd>
                      {inputs.length ? (
                        <Tooltip
                          interactive
                          width={380}
                          content={
                            <SourceCalculation
                              amount={amount}
                              references={inputs}
                            />
                          }
                        >
                          <InfoHint>{currency(amount)}</InfoHint>
                        </Tooltip>
                      ) : (
                        currency(amount)
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          <TrustFundFlowBreakdown flows={contributor.flows ?? []} />
          <FinancialPanelSection heading="Contributions and transfers over time">
            {trendError ? (
              <p role="alert" className="text-sm text-red-700">
                {trendError}
              </p>
            ) : trend === null ? (
              <p role="status" className="text-sm text-gray-500">
                Loading trend…
              </p>
            ) : (
              <FinancingInstrumentChart
                tooltipSources={(year, visibleKeys) =>
                  visibleKeys.includes("contributions")
                    ? (trendSources[year] ?? [])
                    : []
                }
                variant="bar"
                compact
                showLegend={false}
                allowNegative
                data={trend}
                series={[
                  {
                    key: "contributions",
                    label: amountLabel,
                    color: "var(--color-un-blue)",
                  },
                ]}
              />
            )}
            {trendIncomplete && (
              <p className="mt-2 text-sm text-gray-500">
                Years without a reported contributor amount appear as gaps.
              </p>
            )}
          </FinancialPanelSection>
          <FinancialPanelSection heading="Offices and trust funds">
            <ExpandHint detail="its funds and sources" />
            <ul className="space-y-1">
              {groups.map((group) => {
                const key = group.entity_id ?? "unresolved";
                const maximum = Math.max(
                  0,
                  ...groups.flatMap((item) => [
                    item.amount,
                    ...item.funds.map((fund) => fund.amount_usd),
                  ]),
                );
                const bar = (amount: number) => (
                  <FinancialPanelBar
                    percent={
                      maximum > 0 ? (Math.max(0, amount) / maximum) * 100 : 0
                    }
                    color="var(--color-un-blue)"
                  />
                );
                return (
                  <FinancialBreakdownRow
                    key={key}
                    label={group.entity_name}
                    value={currency(group.amount)}
                    bar={bar(group.amount)}
                    tooltip={group.entity_name}
                    expanded={expanded.has(key)}
                    onToggle={() => toggle(key)}
                  >
                    <RowDetails>
                      <p className="font-medium text-gray-900">
                        {group.entity_name}
                      </p>
                      <RowDetailsAmount
                        label="Contributions and transfers"
                        value={currency(group.amount)}
                      />
                      <SourceReferenceLinks
                        references={group.funds.flatMap(
                          (fund) => fund.supportingSources ?? [],
                        )}
                      />
                    </RowDetails>
                    <ul className="mt-1 space-y-1">
                      {[...group.funds]
                        .sort((a, b) => b.amount_usd - a.amount_usd)
                        .map((fund) => {
                          const label = fund.fund_code
                            ? `${fund.fund_code} · ${fund.fund_name}`
                            : fund.fund_name;
                          const fundKey = `${key}/${fund.fund_id ?? fund.fund_code}`;
                          return (
                            <FinancialBreakdownRow
                              key={fund.fund_id ?? fund.fund_code}
                              label={label}
                              value={currency(fund.amount_usd)}
                              bar={bar(fund.amount_usd)}
                              depth={1}
                              tooltip={label}
                              expanded={expanded.has(fundKey)}
                              onToggle={() => toggle(fundKey)}
                            >
                              <RowDetails depth={1}>
                                <p className="font-medium text-gray-900">
                                  {label}
                                </p>
                                <RowDetailsAmount
                                  label="Contributions and transfers"
                                  value={currency(fund.amount_usd)}
                                />
                                <SourceReferenceLinks
                                  references={fund.supportingSources ?? []}
                                />
                                {fund.fund_id && canLinkToFunds && (
                                  <Link
                                    className="text-un-blue hover:underline"
                                    href={`/secretariat/trust-funds/${carriedQuery}#trust-fund=${encodeURIComponent(fund.fund_id)}`}
                                  >
                                    Open fund details
                                  </Link>
                                )}
                              </RowDetails>
                            </FinancialBreakdownRow>
                          );
                        })}
                      {group.entity_id && (!isUnitemized || canLinkToFunds) && (
                        <li className="ps-3 pt-1">
                          <Link
                            className="text-sm text-un-blue hover:underline"
                            href={`/secretariat/trust-funds/${carriedQuery}#trust-fund=${encodeURIComponent(group.entity_id)}`}
                          >
                            {isUnitemized
                              ? "Open expenditure details"
                              : "Open office details"}
                          </Link>
                        </li>
                      )}
                    </ul>
                  </FinancialBreakdownRow>
                );
              })}
            </ul>
          </FinancialPanelSection>
          <details
            key={`${contributor.name}-${meta.year}`}
            className="group/sources mt-4"
          >
            <summary className="mb-3 flex w-fit cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
              <FinancialPanelHeading subheading>
                Source references
              </FinancialPanelHeading>
              <ChevronRight
                aria-hidden="true"
                className="size-3 group-open/sources:rotate-90"
              />
            </summary>
            <p className="text-sm leading-relaxed text-gray-700">
              {meta.method_note} {meta.mapping_note}
            </p>
            <SourceReferenceList
              references={
                contributor.destinations.flatMap(
                  (destination) => destination.supportingSources ?? [],
                ).length
                  ? contributor.destinations.flatMap(
                      (destination) => destination.supportingSources ?? [],
                    )
                  : [
                      {
                        ...meta.source,
                        rowLabel: "Contributions and transfers",
                        columnHeader: String(meta.year),
                      },
                    ]
              }
            />
          </details>
        </>
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
