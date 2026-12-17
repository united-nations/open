"use client";
import { SecretariatViewLinks } from "@/components/SecretariatViewLinks";
import { InfoHint } from "@/components/InfoHint";
import { RowDetailsAmount } from "@/components/RowDetails";
import { navigateToSidebar, PANEL_LINK_ATTRIBUTE } from "@/hooks/useDeepLink";
import { panelHash } from "@/lib/panelHistory";
import { ExpandHint } from "@/components/ExpandHint";
import { SourceReferenceLinks } from "@/components/SourceReferenceLinks";
import { SourceCalculation } from "@/components/SourceCalculation";
import {
  budgetFundingAggregate,
  budgetNodeAggregate,
} from "@/lib/sources/budgetSrc";
import { partsAttrs, partsId } from "@/lib/sources/parts";
import { BudgetChfConversionDetails } from "@/components/BudgetChfConversionDetails";
import { sourcePageUrl, sourcePages } from "@/lib/sourceReferences";
import { Tooltip } from "@un-eosg/ui/components/tooltip";
import { fundingSources } from "@un-eosg/ui/funding-sources";
import { FundingSourceLabel } from "@un-eosg/ui/components/funding-source-label";

import { ChevronRight } from "lucide-react";
import { FinancialBreakdownRow } from "@un-eosg/ui/components/financial-breakdown-row";
import {
  FinancialPanelHeading,
  FinancialPanelBreakdownRow,
} from "@un-eosg/ui/components/financial-panel-parts";
import { useId, useMemo, useState } from "react";
import type {
  BudgetFundingSource,
  BudgetData,
  BudgetMetricKey,
  BudgetMeta,
  BudgetNode,
} from "@/types";
import {
  budgetFundingEntries,
  formatBudgetNode,
  formatBudgetFunding,
} from "@/lib/budgetFunding";
import {
  collectBudgetNodeSources,
  collectBudgetHierarchySources,
  uniqueBudgetSources,
} from "@/lib/budgetSourceCollection";
import { SourceReferenceList } from "@/components/SourceReferenceList";
import { DetailDrawer } from "@/components/DetailDrawer";
import { PanelTitleRow } from "@/components/PanelTitleRow";
import { SidebarControls } from "@/components/SidebarControls";
import { PanelYearSelector } from "@/components/PanelYearSelector";
import { useYearFiles } from "@/hooks/useYearFiles";
import { YearNotice } from "@/components/YearNotice";
import type { YearKind } from "@/lib/pageYears";

import { BUDGET_FUNDING_SOURCES, FUNDING_SOURCES } from "@/lib/budgetGroupings";
import { TrustFundSidebar } from "@/components/TrustFundSidebar";
import { ProgrammeBudgetNodeTrend } from "@/components/ProgrammeBudgetNodeTrend";
import { budgetMeasureLabel } from "@/lib/budgetMeasure";
import { notFinalReference } from "@/lib/provisionalExpenditure";
import {
  budgetNodeDisclosures,
  formatPrintedUsd,
  type BudgetDisclosure,
} from "@/lib/budgetDisclosures";

interface BudgetSidebarProps {
  /** The node id from the panel hash; the same in every year. */
  id: string;
  /**
   * The node in the page data of the global year (and stage). Null while
   * that data loads, when the page has no data for the year, or when the
   * data has no such node.
   */
  node: BudgetNode | null;
  parent: BudgetNode | null;
  childrenByParent: Record<string, BudgetNode[]>;
  /** Meta of the page data; null while it loads or without data for the year. */
  meta: BudgetMeta | null;
  /**
   * The page has no data for the year or stage: a YearNotice or StageNotice
   * that the panel shows in its body.
   */
  unavailable?: React.ReactNode;
  hashPrefix: string;
  dataset: string;
  view?: "entity" | "section";
  /** File years of the dataset. */
  years: number[];
  /** Kind of the panel's year control. */
  kind?: YearKind;
  /** Calendar year of a file year (default: the same year). */
  toCalendarYear?: (fileYear: number) => number;
  /** Calendar year of the page (the global year). */
  calendarYear: number;
  resolveYearNodes?: (data: BudgetData) => BudgetNode[];
  onClose: () => void;
}

const KIND_NAMES: Partial<Record<BudgetNode["kind"], string>> = {
  whole: "Total",
  part: "Budget part",
  entity: "Entity",
  programme: "Programme",
  component: "Component",
  subprogramme: "Subprogramme",
  allocation: "Allocation",
  section: "Section",
  mission: "Mission",
  class: "Cost class",
  item: "Cost item",
};

const FUNDING_TREEMAP_COLORS: Record<BudgetFundingSource, string> = {
  regular_budget: fundingSources.regular_budget.color,
  other_assessed: fundingSources.other_assessed.color,
  extrabudgetary: fundingSources.extrabudgetary.color,
};

function positiveFundingValues(
  node?: BudgetNode,
): [BudgetFundingSource, number][] {
  if (!node) return [];
  return BUDGET_FUNDING_SOURCES.map(
    (source) =>
      [source, node.values?.[source] ?? 0] as [BudgetFundingSource, number],
  ).filter(([, amount]) => amount > 0);
}

function maximumHierarchyAmount(
  nodes: BudgetNode[],
  childrenByParent: Record<string, BudgetNode[]>,
): number {
  return nodes.reduce(
    (maximum, child) =>
      Math.max(
        maximum,
        child.amount,
        maximumHierarchyAmount(
          childrenByParent[child.id] ?? [],
          childrenByParent,
        ),
      ),
    0,
  );
}

/**
 * The parts of a breakdown row that it can open. A single part that only
 * repeats its row (same amount, no parts of its own) adds nothing to open.
 */
function budgetPartsOf(
  node: BudgetNode,
  childrenByParent: Record<string, BudgetNode[]>,
): BudgetNode[] {
  const parts = childrenByParent[node.id] ?? [];
  const repeatsRow =
    parts.length === 1 &&
    Math.abs(parts[0].amount - node.amount) < 0.5 &&
    (childrenByParent[parts[0].id] ?? []).length === 0;
  return repeatsRow ? [] : parts;
}

/** Plural names of row kinds, for the line above an opened list of parts. */
const KIND_PLURALS: Record<string, string> = {
  programme: "programmes",
  component: "components",
  subprogramme: "subprogrammes",
  allocation: "allocations",
  section: "sections",
  mission: "missions",
  class: "cost classes",
  item: "cost items",
};

/** "9 subprogrammes", or "9 parts" when the parts are of different kinds. */
function partsCountLabel(parts: BudgetNode[]): string {
  const kinds = new Set(parts.map((part) => part.kind));
  const [kind] = kinds;
  const plural = kinds.size === 1 ? KIND_PLURALS[kind] : undefined;
  if (parts.length === 1)
    return `1 ${(kinds.size === 1 && KIND_NAMES[kind]?.toLowerCase()) || "part"}`;
  return `${parts.length} ${plural ?? "parts"}`;
}

/**
 * The rows that the reader opened in a breakdown, per panel item, for the
 * session: a step back to the panel shows the same rows again, so focus can
 * return to the row that the reader followed.
 */
const openedRows = new Map<string, Set<string>>();

/** Before a step up to `panelId`: open the rows that lead to the row left. */
function revealRows(panelId: string, ids: string[]) {
  openedRows.set(
    panelId,
    new Set([...(openedRows.get(panelId) ?? []), ...ids]),
  );
}

/**
 * The parts of a budget item. Each row has one meaning for each control:
 * the chevron (only on rows with parts) opens the parts in place, so the
 * levels stay comparable on one scale; the row itself is a link to the
 * item's own panel, with its funding split, trend and sources.
 */
function BudgetHierarchy({
  metric = "expenditure",
  panelId,
  nodes,
  childrenByParent,
  hashPrefix,
}: {
  metric?: BudgetMetricKey;
  /** The id of the panel item, to remember the opened rows. */
  panelId: string;
  nodes: BudgetNode[];
  childrenByParent: Record<string, BudgetNode[]>;
  hashPrefix: string;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(openedRows.get(panelId)),
  );
  const idPrefix = useId();
  const toggle = (id: string) =>
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      openedRows.set(panelId, next);
      return next;
    });
  // One quantitative scale for the entire expanded subtree, so bar lengths
  // remain directly comparable across hierarchy levels.
  const commonMaximum = maximumHierarchyAmount(nodes, childrenByParent);
  const scaledWidth = (amount: number) =>
    commonMaximum > 0
      ? Math.min(100, Math.max(0, (amount / commonMaximum) * 100))
      : 0;

  const anyTopParts = nodes.some(
    (node) => budgetPartsOf(node, childrenByParent).length > 0,
  );
  const rows = (list: BudgetNode[], depth: number, parentAmount?: number) =>
    list.map((child) => {
      const descendants = budgetPartsOf(child, childrenByParent);
      const hasDescendants = descendants.length > 0;
      const isExpanded = hasDescendants && expandedIds.has(child.id);
      // aria-controls splits at spaces, and some node ids contain them.
      const childListId = `${idPrefix}-${child.id.replace(/\s+/g, "_")}-parts`;
      const fullName = child.entity?.name ?? child.label;
      const hash = panelHash(hashPrefix, child.id);
      const fundingValues = positiveFundingValues(child);
      const fundingTotal = fundingValues.reduce(
        (sum, [, amount]) => sum + amount,
        0,
      );
      const bar = (
        <span aria-hidden="true" className="block w-full">
          <span className="relative block h-1.5 w-full overflow-hidden rounded-sm">
            {depth > 0 && parentAmount !== undefined && (
              <span
                className="absolute inset-y-0 start-0 rounded-sm bg-gray-200"
                style={{ width: `${scaledWidth(parentAmount)}%` }}
              />
            )}
            <span
              className="absolute inset-y-0 start-0 flex overflow-hidden rounded-sm bg-un-blue"
              style={{ width: `${scaledWidth(child.amount)}%` }}
            >
              {fundingValues.map(([source, amount]) => (
                <span
                  key={source}
                  className="h-full"
                  style={{
                    width: `${(amount / fundingTotal) * 100}%`,
                    backgroundColor: FUNDING_TREEMAP_COLORS[source],
                  }}
                />
              ))}
            </span>
          </span>
        </span>
      );
      return (
        <FinancialBreakdownRow
          key={child.id}
          label={fullName}
          value={
            <span
              {...partsAttrs(
                partsId("budget-node", metric, child.id, child.amount),
                () =>
                  budgetNodeAggregate(
                    child,
                    metric,
                    childrenByParent[child.id],
                  ),
              )}
            >
              {formatBudgetNode(child)}
            </span>
          }
          bar={bar}
          tooltip={fullName}
          depth={depth}
          // Printed groups (UNEP) open only in place: they have no panel.
          href={child.detailGrouping ? null : hash}
          onOpen={(event) => {
            if (
              event.button !== 0 ||
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            event.preventDefault();
            navigateToSidebar(hashPrefix, child.id, "down");
          }}
          openLabel="open its funding and sources"
          // A list without any parts needs no chevron column.
          reserveToggle={depth > 0 || anyTopParts}
          linkProps={{ [PANEL_LINK_ATTRIBUTE]: hash }}
          {...(hasDescendants && {
            expanded: isExpanded,
            onToggle: () => toggle(child.id),
            controls: childListId,
          })}
        >
          {isExpanded && (
            <div
              id={childListId}
              className="relative"
              style={{ "--depth": depth } as React.CSSProperties}
            >
              {/* A guide line from the centre of the open chevron down along
                its parts. The chevron column is 2.5rem wide, 2rem from sm. */}
              <span
                aria-hidden="true"
                className="absolute start-[calc(var(--depth)*0.75rem_+_1.25rem)] top-0 bottom-1 w-px bg-gray-200 sm:start-[calc(var(--depth)*0.75rem_+_1rem)]"
              />
              {/* In line with the labels of the parts. */}
              <p className="ps-[calc(var(--depth)*0.75rem_+_3.625rem)] pt-0.5 text-xs text-gray-500 sm:ps-[calc(var(--depth)*0.75rem_+_3.125rem)]">
                {partsCountLabel(descendants)}
              </p>
              <ul className="mt-0.5 space-y-0.5">
                {rows(descendants, depth + 1, child.amount)}
              </ul>
            </div>
          )}
        </FinancialBreakdownRow>
      );
    });

  return <ul className="space-y-0.5">{rows(nodes, 0)}</ul>;
}

const sameYear = (year: number) => year;

export function BudgetSidebar(props: BudgetSidebarProps) {
  if (props.dataset === "budget-trust-funds")
    return (
      <TrustFundSidebar
        key={props.id}
        id={props.id}
        node={props.node}
        meta={props.meta}
        unavailable={props.unavailable}
        years={props.years}
        childrenByParent={props.childrenByParent}
        hashPrefix={props.hashPrefix}
        onClose={props.onClose}
      />
    );
  return <BudgetYearSidebar key={props.id} {...props} />;
}

function BudgetYearSidebar(props: BudgetSidebarProps) {
  const toCalendarYear = props.toCalendarYear ?? sameYear;
  const { dataset, id, resolveYearNodes } = props;
  const files = useYearFiles<BudgetData>(dataset, props.years);
  const itemYears = useMemo(
    () =>
      files.files
        ?.filter(({ data }) =>
          (resolveYearNodes?.(data) ?? data.nodes).some(
            (node) => node.id === id,
          ),
        )
        .map(({ key }) => toCalendarYear(key)),
    [files.files, id, resolveYearNodes, toCalendarYear],
  );
  const yearControl = (
    <PanelYearSelector
      years={itemYears ?? props.years.map(toCalendarYear)}
      kind={props.kind}
    />
  );
  if (props.node && props.meta && !props.unavailable)
    return (
      <BudgetDetailSidebar
        {...props}
        node={props.node}
        meta={props.meta}
        yearControl={yearControl}
      />
    );
  // A label from any year names the panel; it is not a figure.
  const anyNode = files.files
    ?.flatMap(({ data }) => resolveYearNodes?.(data) ?? data.nodes)
    .find((node) => node.id === id);
  const waitingForPage = !props.unavailable && !props.meta;
  return (
    <BudgetPanelShell
      title={anyNode?.entity?.name ?? anyNode?.label ?? id}
      hashPrefix={props.hashPrefix}
      id={id}
      yearControl={yearControl}
      busy={waitingForPage || (!props.unavailable && !itemYears)}
      onClose={props.onClose}
    >
      {props.unavailable ??
        (files.error ? (
          <p role="alert" className="text-sm text-red-700">
            {files.error}
          </p>
        ) : waitingForPage || !itemYears ? (
          <p role="status" className="text-sm text-gray-600">
            Loading budget details…
          </p>
        ) : itemYears.length === 0 ? (
          <p role="status" className="text-sm text-gray-600">
            No budget details are published for this item in any year.
          </p>
        ) : (
          <YearNotice
            year={props.calendarYear}
            years={itemYears}
            kind={props.kind}
            what={`Budget data for ${anyNode?.label ?? "this item"}`}
          />
        ))}
    </BudgetPanelShell>
  );
}

/** The panel frame when it has no figures for the selected year or stage. */
export function BudgetPanelShell({
  title,
  hashPrefix,
  id,
  yearControl,
  busy,
  onClose,
  children,
}: {
  title: string;
  hashPrefix: string;
  id: string;
  yearControl: React.ReactNode;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = "budget-sidebar-title";
  return (
    <DetailDrawer
      titleId={titleId}
      onClose={onClose}
      swipeToClose
      aria-busy={busy || undefined}
      className="overflow-y-auto sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      <div className="sticky top-0 z-10 border-b border-gray-300 bg-white px-6 pt-4 pb-2 sm:px-8 sm:pt-6 sm:pb-3">
        <PanelTitleRow
          titleId={titleId}
          title={title}
          className="text-xl leading-tight font-semibold tracking-tight text-gray-900"
          controls={
            <>
              {yearControl}
              <SidebarControls
                shareHash={`${hashPrefix}=${encodeURIComponent(id)}`}
                onClose={onClose}
                closeLabel="Close sidebar"
              />
            </>
          }
        />
      </div>
      <div className="px-6 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-8">{children}</div>
    </DetailDrawer>
  );
}

/** One export disclosure on the figure: what it includes or how it differs from print. */
function BudgetDisclosureItem({ item }: { item: BudgetDisclosure }) {
  switch (item.kind) {
    case "note":
      return <p>{item.text}</p>;
    case "basis":
      return (
        <div>
          <p>{item.text}</p>
          <SourceReferenceLinks references={[item.reference]} />
        </div>
      );
    case "control":
      return (
        <div className="space-y-1 text-xs">
          <RowDetailsAmount
            label={`Printed in ${item.control}`}
            value={formatPrintedUsd(item.printedAmount)}
          />
          <RowDetailsAmount
            label="Regular budget shown here"
            value={formatPrintedUsd(item.shownAmount)}
          />
          <RowDetailsAmount
            label="Difference"
            value={formatPrintedUsd(item.difference)}
          />
        </div>
      );
    default: {
      const unknown: never = item;
      throw new Error(`Unknown budget disclosure ${JSON.stringify(unknown)}`);
    }
  }
}

/** Tiers of the rows below a budget unit or mission, which get a path line. */
const PART_TIERS = new Set(["detail", "class", "item"]);

/**
 * The items that hold `node`, from the budget unit or mission down to its
 * parent, for the path line of its panel. Printed groups (no panel of their
 * own) and wrappers that only repeat their parent are left out, as in the
 * breakdown.
 */
function budgetPath(
  node: BudgetNode,
  childrenByParent: Record<string, BudgetNode[]>,
): BudgetNode[] {
  if (!PART_TIERS.has(node.tier)) return [];
  const byId = new Map<string, BudgetNode>();
  for (const list of Object.values(childrenByParent))
    for (const item of list) byId.set(item.id, item);
  const path: BudgetNode[] = [];
  const seen = new Set<string>([node.id]);
  let current = node.parentId ? byId.get(node.parentId) : undefined;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    const holder = current.parentId ? byId.get(current.parentId) : undefined;
    const onlyChild =
      PART_TIERS.has(current.tier) &&
      holder !== undefined &&
      (childrenByParent[holder.id] ?? []).length === 1 &&
      Math.abs(holder.amount - current.amount) < 0.5;
    if (!current.detailGrouping && !onlyChild) path.unshift(current);
    if (!PART_TIERS.has(current.tier)) break;
    current = holder;
  }
  return path;
}

function BudgetDetailSidebar({
  node,
  parent,
  childrenByParent,
  meta,
  hashPrefix,
  dataset,
  view,
  years,
  calendarYear,
  yearControl,
  onClose,
}: BudgetSidebarProps & {
  node: BudgetNode;
  meta: BudgetMeta;
  yearControl: React.ReactNode;
}) {
  // Programme budget approved and proposed files hold the regular budget
  // only; the proposed label names the recosting basis (meta.basis).
  const metricLabel =
    meta.stream === "ppb" &&
    (meta.measure === "approved" || meta.measure === "proposed")
      ? budgetMeasureLabel(meta)
      : meta.measure === "approved"
        ? "Approved budget"
        : meta.measure === "proposed"
          ? "Proposed budget"
          : (meta.metrics?.[meta.measure as BudgetMetricKey]?.label ??
            "Expenditure");

  const childNodes = childrenByParent[node.id] ?? [];
  const path = useMemo(
    () => budgetPath(node, childrenByParent),
    [node, childrenByParent],
  );
  let breakdownNodes = childNodes;
  const visitedWrappers = new Set<string>();
  while (breakdownNodes.length === 1) {
    const wrapper = breakdownNodes[0];
    const sameEntity =
      node.entity &&
      wrapper.entity &&
      (wrapper.entity.id ?? wrapper.entity.name) ===
        (node.entity.id ?? node.entity.name);
    const descendants = childrenByParent[wrapper.id] ?? [];
    const repeatsTotal = Math.abs(wrapper.amount - node.amount) < 0.5;
    if (
      (!sameEntity && !repeatsTotal) ||
      descendants.length === 0 ||
      visitedWrappers.has(wrapper.id)
    )
      break;
    visitedWrappers.add(wrapper.id);
    breakdownNodes = descendants;
  }
  const hasBreakdown =
    breakdownNodes.length > 0 &&
    !(
      breakdownNodes.length === 1 &&
      Math.abs(breakdownNodes[0].amount - node.amount) < 0.5 &&
      (childrenByParent[breakdownNodes[0].id] ?? []).length === 0
    );
  const fundingEntries = budgetFundingEntries(node);
  const disclosures = budgetNodeDisclosures(node);
  const childSum = childNodes.reduce((sum, child) => sum + child.amount, 0);
  const childGap = node.amount - childSum;
  const sourceMetric =
    meta.measure === "approved" || meta.measure === "proposed"
      ? meta.measure
      : "expenditure";
  // Match the hierarchy rendered below: hidden duplicate children and skipped
  // wrappers do not need their own rows in the citation table.
  const sourceReferences = uniqueBudgetSources([
    ...collectBudgetNodeSources(node, sourceMetric),
    ...(hasBreakdown
      ? breakdownNodes.flatMap((child) =>
          collectBudgetHierarchySources(child, childrenByParent, sourceMetric),
        )
      : []),
  ]);
  const titleId = "budget-sidebar-title";

  // What the row is, and where it sits. The rows below a budget unit keep the
  // name of their kind, because "component" and "subprogramme" are not the same
  // thing and the reader should not have to guess which one a row is.
  const subtitle = () => {
    if (node.tier === "section") return `Budget section ${node.code}`;
    if (node.tier === "part") return `Budget part ${node.code}`;
    if (node.tier === "mission")
      return meta.missionNames?.[node.code ?? ""] ?? "Peacekeeping mission";
    if (node.tier === "class")
      return meta.missionNames?.[node.mission ?? ""] ?? node.mission ?? "";
    if (node.tier === "item") return parent?.label ?? "";
    // One budget unit of a section — the level the treemap draws as tiles.
    if (node.tier === "budget_unit" && meta.stream === "trust_funds")
      return "Secretariat entity";
    if (node.entity?.relationship === "entity_aggregate")
      return parent?.tier === "part"
        ? `Entity in budget part ${parent.code}`
        : "Entity";
    if (node.tier === "budget_unit" && node.entity && meta.stream === "ppb")
      return parent?.tier === "section"
        ? `Budget section ${parent.code}: ${parent.label}`
        : "Secretariat entity";
    if (node.tier === "budget_unit")
      return parent ? `Budget unit of ${parent.label}` : "Budget unit";
    const kindName = KIND_NAMES[node.kind];
    if (kindName) return parent ? `${kindName} of ${parent.label}` : kindName;
    return meta.scopeLabel;
  };

  const heading =
    view === "entity" && node.entity
      ? node.entity.name
      : node.tier === "section"
        ? node.label
        : (node.entity?.name ?? node.label);
  const breakdownHeading = "Breakdown";

  return (
    <DetailDrawer
      titleId={titleId}
      onClose={onClose}
      swipeToClose
      className="overflow-y-auto sm:w-2/3 sm:min-w-[400px] md:w-1/2 lg:w-1/3 lg:min-w-[500px]"
    >
      {/* Header */}
      <div className="sticky top-0 z-10 border-b border-gray-300 bg-white px-6 pt-4 pb-2 sm:px-8 sm:pt-6 sm:pb-3">
        <PanelTitleRow
          titleId={titleId}
          title={node.tier === "mission" ? (node.code ?? node.label) : heading}
          className="text-xl leading-tight font-semibold tracking-tight text-gray-900"
          controls={
            <>
              {yearControl}
              <SidebarControls
                shareHash={`${hashPrefix}=${encodeURIComponent(node.id)}`}
                onClose={onClose}
                closeLabel="Close sidebar"
              />
            </>
          }
        />
        {path.length > 0 ? (
          <nav
            aria-label="Place in the budget"
            className="mt-1 text-sm text-gray-600"
          >
            <span>{KIND_NAMES[node.kind] ?? meta.scopeLabel} in </span>
            <ol className="inline">
              {path.map((item, index) => (
                <li key={item.id} className="inline">
                  {index > 0 && (
                    <ChevronRight
                      aria-hidden="true"
                      className="mx-0.5 inline size-3.5 align-[-0.15em] text-gray-400"
                    />
                  )}
                  <a
                    href={panelHash(hashPrefix, item.id)}
                    onClick={(event) => {
                      if (
                        event.button !== 0 ||
                        event.metaKey ||
                        event.ctrlKey ||
                        event.shiftKey ||
                        event.altKey
                      )
                        return;
                      event.preventDefault();
                      revealRows(
                        item.id,
                        path.slice(index + 1).map((step) => step.id),
                      );
                      navigateToSidebar(hashPrefix, item.id, "up");
                    }}
                    className="text-un-blue underline decoration-un-blue/40 underline-offset-2 hover:decoration-un-blue"
                  >
                    {item.entity?.name ?? item.label}
                  </a>
                </li>
              ))}
            </ol>
            <span> · {meta.fiscalYear}</span>
          </nav>
        ) : (
          <p className="mt-1 text-sm text-gray-600">
            {node.entity?.acronym ? `${node.entity.acronym} · ` : ""}
            {subtitle()} · {meta.fiscalYear}
          </p>
        )}
      </div>

      {/* Content */}
      <div className="space-y-6 px-6 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-8">
        <>
          {/* The sidebar always shows the full published funding-source view,
            independently of the filters applied to the main treemap. */}
          {(fundingEntries.length > 0 ||
            (meta.stream === "ppb" &&
              dataset?.startsWith("budget-ppb-") &&
              (years?.length ?? 0) > 0)) && (
            <div>
              <FinancialPanelHeading subheading className="mb-2">
                {metricLabel} by funding source
              </FinancialPanelHeading>
              <div className="space-y-2">
                {fundingEntries.map(([key, amount]) => {
                  const style = FUNDING_SOURCES[key];
                  const label =
                    meta.fundingLabels?.[key] ?? style?.label ?? key;
                  const references =
                    node.metricSources?.[sourceMetric]?.[key] ??
                    (sourceMetric === "expenditure" && node.sources?.[key]
                      ? [node.sources[key]!]
                      : []);
                  const provisionalSource =
                    meta.stream === "ppb" && sourceMetric === "expenditure"
                      ? notFinalReference(meta.year, references)
                      : undefined;
                  const chf = key === "extrabudgetary" ? node.chf : undefined;
                  return (
                    <FinancialPanelBreakdownRow
                      key={key}
                      label={
                        <FundingSourceLabel
                          source={key}
                          variant="inline"
                          label={label}
                          showMarker={false}
                        />
                      }
                      value={
                        <div className="text-end">
                          <Tooltip
                            interactive
                            content={
                              chf ? (
                                <>
                                  <SourceCalculation
                                    references={references.filter(
                                      (source) =>
                                        source.operand?.currency !== "CHF",
                                    )}
                                    amount={amount - chf.usdEquivalent}
                                  />
                                  <BudgetChfConversionDetails chf={chf} />
                                </>
                              ) : (
                                <SourceCalculation
                                  references={references}
                                  amount={amount}
                                />
                              )
                            }
                          >
                            <InfoHint
                              className="text-gray-900"
                              {...partsAttrs(
                                partsId(
                                  "budget-calculation",
                                  sourceMetric,
                                  node.id,
                                  key,
                                  amount,
                                ),
                                () =>
                                  budgetFundingAggregate(
                                    node,
                                    key,
                                    references,
                                    amount,
                                  ),
                              )}
                            >
                              {formatBudgetFunding(node, key)}
                            </InfoHint>
                          </Tooltip>
                          {provisionalSource && (
                            <a
                              href={sourcePageUrl(
                                provisionalSource.url,
                                sourcePages(provisionalSource)[0] ?? 1,
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 block text-xs font-normal text-gray-600 underline"
                            >
                              The source section says that this expenditure is
                              not final
                            </a>
                          )}
                        </div>
                      }
                      color={style?.color}
                      percent={
                        (Math.max(0, amount) /
                          Math.max(
                            1,
                            ...fundingEntries.map(([, value]) =>
                              Math.max(0, value),
                            ),
                          )) *
                        100
                      }
                    />
                  );
                })}
              </div>
              {BUDGET_FUNDING_SOURCES.some(
                (source) =>
                  meta.fundingSources?.includes(source) &&
                  node.values?.[source] === undefined,
              ) && (
                <p className="mt-2 text-xs text-gray-500">
                  Some funding-source amounts are unavailable for this item;
                  missing amounts are not zero.
                </p>
              )}
              {node.chf && (
                <p className="mt-2 text-xs text-gray-500">
                  ITC expenditure is printed in CHF. Totals that add it to other
                  amounts use its USD equivalent at CHF {node.chf.chfPerUsd} per
                  USD,{" "}
                  {node.chf.rateRule === "budget_document_expenditure_year" ? (
                    <>
                      the{" "}
                      <a
                        className="text-un-blue underline"
                        href={node.chf.rateSource.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        rate that {node.chf.rateSource.symbol} applies
                      </a>{" "}
                      to {node.chf.year} expenditure.
                    </>
                  ) : (
                    <>
                      the {node.chf.rateYear}{" "}
                      <a
                        className="text-un-blue underline"
                        href={node.chf.rateSource.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        UN budget rate
                      </a>
                      .
                    </>
                  )}
                </p>
              )}
              <div className="mt-4">
                {meta.stream === "ppb" &&
                  dataset?.startsWith("budget-ppb-") &&
                  years &&
                  years.length > 0 && (
                    <ProgrammeBudgetNodeTrend
                      node={node}
                      dataset={dataset}
                      years={years}
                    />
                  )}
              </div>
            </div>
          )}

          {disclosures.length > 0 && (
            <div>
              <FinancialPanelHeading subheading className="mb-2">
                Notes on this figure
              </FinancialPanelHeading>
              <div className="space-y-3 text-sm text-gray-700">
                {disclosures.map((item) => (
                  <BudgetDisclosureItem key={item.kind} item={item} />
                ))}
              </div>
            </div>
          )}

          {/* Published hierarchy and funding-source details */}
          {hasBreakdown && (
            <div>
              <FinancialPanelHeading subheading className="mb-3">
                {breakdownHeading}
              </FinancialPanelHeading>
              <ExpandHint
                detail={
                  breakdownNodes.some(
                    (row) => budgetPartsOf(row, childrenByParent).length > 0,
                  )
                    ? "its parts"
                    : null
                }
                openDetail="its funding and sources"
              />
              {childNodes.length > 0 && (
                <>
                  <div className="mt-4">
                    <BudgetHierarchy
                      metric={
                        meta.measure === "approved" ||
                        meta.measure === "proposed"
                          ? meta.measure
                          : "expenditure"
                      }
                      panelId={node.id}
                      nodes={breakdownNodes}
                      childrenByParent={childrenByParent}
                      hashPrefix={hashPrefix}
                    />
                  </div>
                  {Math.abs(childGap) > Math.abs(node.amount) * 0.001 && (
                    <p className="mt-3 border-l-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                      {dataset?.startsWith("budget-ppb")
                        ? "Tile areas use the available breakdown. The amounts shown come from the budget document."
                        : "The tile uses the published total. The individual amounts are listed above."}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Keep only references that take the reader to a concrete source. */}
          {(sourceReferences.length > 0 || meta.documentUrl) && (
            <details key={node.id} className="group/sources">
              <summary className="flex w-fit cursor-pointer list-none items-center gap-1 [&::-webkit-details-marker]:hidden">
                <FinancialPanelHeading subheading>
                  Source references
                </FinancialPanelHeading>
                <ChevronRight
                  aria-hidden="true"
                  className="size-3 transition-transform group-open/sources:rotate-90"
                />
              </summary>
              <div className="mt-3 space-y-3">
                {sourceReferences.length > 0 && (
                  <>
                    <p className="text-sm text-gray-600">
                      {hasBreakdown
                        ? "References support this total and its breakdown."
                        : "References support the funding-source figures above."}{" "}
                      A calculated figure may combine several published rows;
                      repeated citations are shown once per budget item.
                    </p>
                    <SourceReferenceList references={sourceReferences} />
                  </>
                )}
                {sourceReferences.length === 0 && meta.documentUrl && (
                  <SourceReferenceList
                    references={[
                      {
                        symbol: meta.documentSymbol ?? "Source document",
                        url: meta.documentUrl,
                        budgetItem: node.label,
                        label: metricLabel,
                        rowLabel: "",
                        columnHeader: meta.fiscalYear,
                      },
                    ]}
                  />
                )}
              </div>
            </details>
          )}
          {dataset.startsWith("budget-ppb") && (
            <SecretariatViewLinks
              from={{ page: "programme-budget", unitId: node.id }}
              year={calendarYear}
            />
          )}
          {dataset.startsWith("budget-pko") && node.code && (
            <SecretariatViewLinks
              from={{ page: "peacekeeping-budget", code: node.code }}
              year={calendarYear}
            />
          )}
        </>
      </div>
    </DetailDrawer>
  );
}
