"use client";

import { DetailDrawer, DrawerTitle } from "@/components/DetailDrawer";
import { SidebarControls } from "@/components/SidebarControls";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import {
  MissionAssessments,
  peacekeepingItemYears,
  usePeacekeepingStageFiles,
} from "@/components/PeacekeepingMissionSidebar";
import { StageNotice } from "@/components/StageNotice";
import { YearNotice } from "@/components/YearNotice";
import { collectBudgetNodeSources } from "@/lib/budgetSourceCollection";
import { COST_CLASS_LABELS } from "@/lib/budgetGroupings";
import { formatBudget } from "@/lib/entities";
import { peacekeepingAccountItems } from "@/lib/peacekeepingBudgetRows";
import {
  PEACEKEEPING_METRICS,
  PEACEKEEPING_SIDEBAR_HASH,
  type PeacekeepingMetric,
} from "@/lib/peacekeepingBudget";
import type { BudgetData, BudgetNode } from "@/types";
import { FinancialDetailPanel } from "@un-eosg/ui/components/financial-detail-panel";
import {
  FinancialPanelBar,
  FinancialPanelBreakdownRow,
  FinancialPanelRankedRow,
  FinancialPanelSection,
} from "@un-eosg/ui/components/financial-panel-parts";

export function PeacekeepingAccountSidebar({
  code,
  metric,
  calendarYear,
  stageYears,
  data,
  error,
  onClose,
}: {
  code: string;
  metric: PeacekeepingMetric;
  /** Calendar year in which the selected July–June cycle ends. */
  calendarYear: number;
  /** Calendar years with figures, per stage (for the stage notice). */
  stageYears: Record<PeacekeepingMetric, readonly number[]>;
  /** Page data of the selected stage and cycle; null while it loads. */
  data: BudgetData | null;
  /** The page data failed to load. */
  error?: string | null;
  onClose: () => void;
}) {
  const hasStage = stageYears[metric].includes(calendarYear);
  const stageFiles = usePeacekeepingStageFiles(metric);
  const itemYears = stageFiles.files
    ? peacekeepingItemYears(stageFiles.files, code)
    : null;
  const loading = hasStage && !data && !error;
  // The title of the account in any year: the label is not a figure.
  const anyAccount = [
    data,
    ...(stageFiles.files ?? []).map((file) => file.data),
  ].flatMap(
    (file) =>
      file?.peacekeepingSupplement?.accounts.filter(
        (row) => row.code === code,
      ) ?? [],
  )[0];
  const account = data?.peacekeepingSupplement?.accounts.find(
    (row) => row.code === code,
  );
  const missionNodes =
    data?.nodes.filter((node) => node.mission === code) ?? [];
  const mission = missionNodes.find(
    (node) => node.tier === "mission" && node.costClass === "total",
  );
  const amount = account?.amount ?? mission?.amount;
  const breakdown =
    account?.breakdown ??
    missionNodes.flatMap((node) =>
      node.tier === "class" && node.costClass
        ? [
            {
              label: COST_CLASS_LABELS[node.costClass] ?? node.label,
              amount: node.amount,
            },
          ]
        : [],
    );
  // Line items of the mission nodes with the same code, under their class.
  const accountItems: Map<string, BudgetNode[]> =
    data && account
      ? peacekeepingAccountItems(data, account, COST_CLASS_LABELS)
      : new Map();
  const references = account
    ? [
        account.source,
        ...account.breakdown.map((row) => row.source),
        ...[...accountItems.values()]
          .flat()
          .flatMap((node) => collectBudgetNodeSources(node)),
      ]
    : missionNodes.flatMap((node) => collectBudgetNodeSources(node));
  const titleId = "peacekeeping-account-title";

  return (
    <DetailDrawer onClose={onClose} titleId={titleId} className="sm:w-[32rem]">
      <FinancialDetailPanel
        title={
          <DrawerTitle>
            {account?.label ??
              mission?.label ??
              anyAccount?.label ??
              "Peacekeeping support account"}
          </DrawerTitle>
        }
        titleId={titleId}
        subtitle={account?.note}
        controls={
          <>
            <PanelYearSelector
              years={itemYears ?? stageYears[metric]}
              kind="peacekeeping"
            />
            <SidebarControls
              shareHash={`${PEACEKEEPING_SIDEBAR_HASH}=${encodeURIComponent(code)}`}
              onClose={onClose}
              closeLabel="Close account details"
            />
          </>
        }
        total={
          !hasStage || amount === undefined
            ? undefined
            : {
                label: PEACEKEEPING_METRICS[metric],
                value: formatBudget(amount),
              }
        }
        busy={loading}
        statusMessage={loading ? "Loading account details…" : undefined}
        notice={
          !hasStage || (amount !== undefined && !error)
            ? undefined
            : error || stageFiles.error
              ? { tone: "error", description: error ?? stageFiles.error }
              : loading || !itemYears
                ? { tone: "empty", description: "Loading account details…" }
                : itemYears.length === 0
                  ? {
                      tone: "empty",
                      description: `No ${PEACEKEEPING_METRICS[metric].toLowerCase()} is published for this account in any year.`,
                    }
                  : undefined
        }
      >
        {!hasStage && (
          <StageNotice
            year={calendarYear}
            stage={metric}
            stages={stageYears}
            kind="peacekeeping"
          />
        )}
        {hasStage &&
          !error &&
          data &&
          amount === undefined &&
          itemYears &&
          itemYears.length > 0 && (
            <YearNotice
              year={calendarYear}
              years={itemYears}
              kind="peacekeeping"
              what={`${PEACEKEEPING_METRICS[metric]} of this account`}
            />
          )}
        {hasStage && breakdown.length > 0 && (
          <FinancialPanelSection heading="Cost breakdown">
            <div className="space-y-2">
              {breakdown.map((row) => (
                <div key={row.label}>
                  <FinancialPanelRankedRow
                    label={row.label}
                    value={formatBudget(row.amount)}
                  >
                    <FinancialPanelBar
                      percent={amount ? (row.amount / amount) * 100 : 0}
                      color="var(--color-un-blue)"
                    />
                  </FinancialPanelRankedRow>
                  {accountItems.has(row.label) && (
                    <div className="mt-1 space-y-1 ps-4">
                      {(accountItems.get(row.label) ?? []).map((node) => (
                        <FinancialPanelBreakdownRow
                          key={node.id}
                          label={node.label}
                          value={formatBudget(node.amount)}
                          color="var(--color-un-blue)"
                          percent={
                            row.amount
                              ? (Math.max(0, node.amount) / row.amount) * 100
                              : 0
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </FinancialPanelSection>
        )}
        {hasStage && !error && amount !== undefined && (
          <MissionAssessments code={code} calendarYear={calendarYear} />
        )}
        {hasStage && references.length > 0 && (
          <SourceReferenceList references={references} />
        )}
      </FinancialDetailPanel>
    </DetailDrawer>
  );
}
