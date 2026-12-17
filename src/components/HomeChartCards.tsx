import {
  assessmentsForDisplay,
  assessmentTotals,
  CEB_ASSESSMENT_COLORS,
} from "@/lib/cebAssessments";
import { withPrintedLabels } from "@/lib/budgetLabels";
import { CEB_ASSESSMENT_YEAR_RANGE } from "@/lib/useYearRanges";
import { UN_FUNCTIONS, type FunctionExpenses } from "@/lib/functions";
import {
  TRUST_FUND_CONTRIBUTOR_GROUP_STYLES,
  trustFundReportingData,
  trustFundScheduleGroups,
} from "@/lib/trustFundReporting";
import { FEATURES } from "@/lib/featureFlags";
import { DEFAULT_YEAR } from "@/lib/yearParam";
import { UNCATEGORIZED_SYSTEM_GROUP } from "@/lib/entities";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cache } from "react";
import { YearLink } from "@/components/YearLink";
import { ArrowRight } from "lucide-react";
import { LINK_DESCRIPTIONS } from "@/components/SectionLinkCards";
import { getSystemGroupingStyle } from "@/lib/systemGroupings";
import { SYSTEM_ASSESSMENTS_PATH } from "@/lib/navigation";
import { squarifyDense, type Rect as TreemapBounds } from "@/lib/treemapLayout";
import {
  BIG_CHART_HEIGHT,
  TREEMAP_ROW_BAND_HEIGHT,
} from "@/components/charts/treemapSizing";
import { pooledFundColor } from "@/lib/pooledFunds";
import { OCHA_TYPES } from "@/lib/ochaFunds";
import {
  fixedPooledFundsScale,
  fixedScalePlotHeight,
  POOLED_FUNDS_MAX_PLOT_HEIGHT,
  SHARED_FUND_COLOR,
} from "@/lib/pooledFundsOverlap";
import { HOME_MAP_LAND_PATH, projectHomeMapPoint } from "@/lib/home-map";
import { getFinancingInstrumentColor } from "@/lib/financingInstruments";
import { fundingShade } from "@/lib/budgetGroupings";
import { SDG_COLORS } from "@/lib/sdgs";
import {
  REGULAR_BUDGET_STATUS_ORDER,
  REGULAR_BUDGET_STATUS_STYLES,
} from "@/lib/regularBudgetContributors";
import { PEACEKEEPING_ASSESSMENT_COLOR } from "@/lib/peacekeepingBudget";
import { buildFieldMissionModel } from "@/lib/fieldMissions";
import {
  PALETTE,
  PART_BAND_COLORS,
  budgetPartStyles,
  priorityAreaColor,
  TRUST_FUND_GROUP_COLORS,
  TRUST_FUND_SOURCE_COLORS,
} from "@/lib/secretariatGroupings";
import type {
  BudgetData,
  CebAssessmentsData,
  BudgetFundingSource,
  Entity,
  SecretariatEntitiesData,
  SecretariatGroup,
  SecretariatOverviewData,
  RegularBudgetContributorsData,
  PeacekeepingContributorsData,
  TrustFundContributorsData,
  PooledFundsIndex,
  PooledFundsOverviewData,
} from "@/types";
import type { OchaIndex } from "@/types/ocha";

type Tile = {
  /**
   * The children are subgroups, laid out in the given order (the page's
   * subgroupOrder "input"); their own children are the leaves.
   */
  subgroups?: boolean;
  label: string;
  value: number;
  color?: string;
  borderColor?: string;
  children?: Tile[];
  assessment?: {
    assessed: number;
    current: number;
    unknown: number;
  };
};
type Country = { lat: number; long: number; total: number };
type FundingYear = {
  year: number;
  assessed: number;
  voluntary_unearmarked: number;
  voluntary_earmarked: number;
  other: number;
};
const FUNDING_SERIES = [
  { key: "assessed", label: "Assessed" },
  { key: "voluntary_unearmarked", label: "Voluntary core" },
  { key: "voluntary_earmarked", label: "Voluntary earmarked" },
  { key: "other", label: "Other" },
] as const;
type Trend = {
  /** A null value is not reported: the year is a gap in the thumbnail. */
  years: { year: number; values: (number | null)[] }[];
  series: { label: string; color: string }[];
};
/**
 * How the page's GroupedTreemap arranges its rows (its `layout` prop):
 * - `value`: largest row first; the trailing rows whose tiles would be too
 *   short merge into one "Other" row (the default);
 * - `input`: the given order, every row on its own (no merging);
 * - `ordered-bands`: the given order; neighbours too small for their own
 *   strip share one strip side by side (`orderedBands`, `minBandHeight`).
 */
type RowArrangement = "value" | "input" | "ordered-bands";
/** One treemap with row label bands: a row is a tile, its leaves its children. */
type RowPanel = {
  rows: Tile[];
  arrangement: RowArrangement;
  /** Plot height in page pixels (pages with a fixed scale); default the full height. */
  plotHeight?: number;
  /** The page's `rowGap` in pixels; without one, GroupedTreemap uses 0.4% of the plot height. */
  rowGap?: number;
};
type Preview = {
  tiles?: Tile[];
  /** Treemaps with row bands; two panels sit side by side, as on the page. */
  panels?: RowPanel[];
  /** Page pixels that the thumbnail height shows; default BIG_CHART_HEIGHT. */
  frameHeight?: number;
  countries?: Country[];
  goals?: boolean;
  trend?: Trend;
  /** Dense treemaps without row labels (`showRowLabels={false}` pages). */
  bands?: "entities";
};
type Rect = Tile & TreemapBounds & { key?: string };
type Band = TreemapBounds & { key: string; color?: string };

// Read the existing exports on the server so these navigation thumbnails add
// neither chart-library JavaScript nor multi-megabyte data fetches to the page.
// A static export freezes the previews alongside the rest of the site.
async function readData<T>(filename: string): Promise<T> {
  return JSON.parse(
    await readFile(path.join(process.cwd(), "public/data", filename), "utf8"),
  ) as T;
}

const loadPreviews = cache(async (): Promise<Record<string, Preview>> => {
  const manifest =
    await readData<Record<string, { default: number; years?: number[] }>>(
      "manifest.json",
    );
  const year = (key: string) => manifest[key].default;
  // Pages that follow the global year open on DEFAULT_YEAR.
  const pageYear = (key: string) =>
    manifest[key].years?.includes(DEFAULT_YEAR) ? DEFAULT_YEAR : year(key);
  const [
    entities,
    spending,
    contributorTrends,
    countries,
    overview,
    programme,
    peacekeeping,
    funds,
    missionMetadata,
    functions,
    assessments,
    regularContributors,
    peacekeepingContributors,
    trustFundContributors,
    pooledFunds,
    ochaFunds,
    pooledOverview,
  ] = await Promise.all([
    readData<Entity[]>("entities.json"),
    readData<{ entity: string; amount: number }[]>(
      `entity-spending-${year("entitySpending")}.json`,
    ),
    readData<{ aggregates: { all: FundingYear[] } }>("contributor-trends.json"),
    readData<Country[]>(`country-expenses-${year("countryExpenses")}.json`),
    readData<SecretariatOverviewData>(
      `secretariat-overview-${year("secretariatOverview")}.json`,
    ),
    FEATURES.programmeBudget
      ? readData<BudgetData>(
          `budget-ppb-expenditure-${year("budgetPpb")}.json`,
        ).then(withPrintedLabels)
      : null,
    FEATURES.peacekeepingBudget
      ? readData<BudgetData>(`budget-pko-expenditure-${year("budgetPko")}.json`)
      : null,
    FEATURES.trustFunds
      ? readData<BudgetData>(
          `budget-trust-funds-${year("budgetTrustFunds")}.json`,
        ).then((data) => trustFundReportingData(data))
      : null,
    FEATURES.peacekeepingBudget
      ? readData<SecretariatEntitiesData>("secretariat-entities.json")
      : null,
    readData<FunctionExpenses>("function-expenses.json"),
    readData<CebAssessmentsData>(
      `ceb-assessments-${CEB_ASSESSMENT_YEAR_RANGE.default}.json`,
    ).then(assessmentsForDisplay),
    FEATURES.programmeBudget
      ? readData<RegularBudgetContributorsData>(
          `regular-budget-contributors-${pageYear("regularBudgetContributors")}.json`,
        )
      : null,
    FEATURES.peacekeepingBudget
      ? readData<PeacekeepingContributorsData>(
          `peacekeeping-contributors-${year("peacekeepingContributors")}.json`,
        )
      : null,
    FEATURES.trustFunds
      ? readData<TrustFundContributorsData>(
          `trust-fund-contributors-${year("trustFundContributors")}.json`,
        )
      : null,
    FEATURES.pooledFunds
      ? readData<PooledFundsIndex>("pooled-funds.json")
      : null,
    FEATURES.pooledFunds ? readData<OchaIndex>("ocha-funds.json") : null,
    FEATURES.pooledFunds
      ? readData<PooledFundsOverviewData>("pooled-funds-overview.json")
      : null,
  ]);
  const entityGroups = new Map(
    entities.map((entity) => [entity.entity, entity.system_grouping]),
  );
  const missionLocations = new Map(
    (missionMetadata?.locations ?? []).map((location) => [
      location.code,
      location,
    ]),
  );
  const peacekeepingPoints = (peacekeeping?.nodes ?? [])
    .filter((node) => node.tier === "mission")
    .flatMap((node): Country[] => {
      const code = node.code ?? node.id;
      const location = missionLocations.get(
        missionMetadata?.aliases[code] ?? code,
      );
      return location
        ? [{ lat: location.lat, long: location.long, total: node.amount }]
        : [];
    });
  const trustFundFlows = (trustFundContributors?.contributors ?? []).flatMap(
    (contributor) =>
      (contributor.flows ?? []).map((flow) => ({
        label: contributor.name,
        value: flow.amount_usd,
        group: flow.group,
      })),
  );
  return {
    "/system/organizations": {
      panels: [
        {
          arrangement: "ordered-bands",
          rowGap: ROW_GAP,
          rows: organizationRows(spending, entityGroups),
        },
      ],
    },
    "/system/contributors": {
      trend: {
        years: [...contributorTrends.aggregates.all]
          .sort((a, b) => a.year - b.year)
          .map((row) => ({
            year: row.year,
            values: FUNDING_SERIES.map((series) => row[series.key]),
          })),
        series: FUNDING_SERIES.map((series) => ({
          label: series.label,
          color: getFinancingInstrumentColor(series.label),
        })),
      },
    },
    [SYSTEM_ASSESSMENTS_PATH]: {
      bands: "entities",
      tiles: assessmentPreviewTiles(assessments),
    },
    "/system/locations": { countries },
    "/system/functions": { trend: functionsTrend(functions) },
    "/system/goals": {
      goals: true,
    },
    "/system/pooled-funds":
      pooledFunds && ochaFunds && pooledOverview
        ? pooledFundPanels(
            pooledFunds,
            ochaFunds,
            pooledOverview.meta.sharedFunds,
            pageYear("pooledFunds"),
          )
        : {},
    "/secretariat": {
      panels: [
        {
          arrangement: "ordered-bands",
          rowGap: ROW_GAP,
          rows: overviewRows(overview),
        },
      ],
    },
    "/secretariat/programme-budget": {
      panels: programme
        ? [
            {
              arrangement: "ordered-bands",
              rowGap: ROW_GAP,
              rows: programmeRows(programme),
            },
          ]
        : [],
    },
    "/secretariat/programme-budget/contributors": {
      panels: [
        {
          arrangement: "input",
          rows: REGULAR_BUDGET_STATUS_ORDER.map((status) =>
            contributorBand(
              REGULAR_BUDGET_STATUS_STYLES[status],
              (regularContributors?.contributors ?? [])
                .filter((contributor) => contributor.payment_status === status)
                .map((contributor) => ({
                  label: contributor.name,
                  value: contributor.assessment_amount,
                })),
            ),
          ),
        },
      ],
    },
    "/secretariat/peacekeeping-budget": {
      countries: peacekeepingPoints,
    },
    "/secretariat/peacekeeping-budget/contributors": {
      bands: "entities",
      tiles: (peacekeepingContributors?.contributors ?? [])
        .map((contributor) => ({
          label: contributor.name,
          value: contributor.net_assessment,
          color: PEACEKEEPING_ASSESSMENT_COLOR,
        }))
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)),
    },
    "/secretariat/peacekeeping-budget/peace-operations": {
      countries: missionMetadata
        ? buildFieldMissionModel(overview, missionMetadata, [
            "pko",
            "spm",
          ]).locatedMissions.map(({ location, amount }) => ({
            lat: location.lat,
            long: location.long,
            total: amount,
          }))
        : [],
    },
    "/secretariat/trust-funds": {
      panels: funds
        ? [
            {
              arrangement: "value",
              rowGap: ROW_GAP,
              rows: trustFundRows(funds),
            },
          ]
        : [],
    },
    "/secretariat/trust-funds/contributors": {
      panels: [
        {
          arrangement: "value",
          rows: Object.entries(TRUST_FUND_CONTRIBUTOR_GROUP_STYLES).map(
            ([group, style]) =>
              contributorBand(
                style,
                trustFundFlows.filter((flow) => flow.group === group),
              ),
          ),
        },
      ],
    },
  };
});

/**
 * The current CEB classification only. The legacy Other function ends before
 * it, so it is not a series here: a series without values would make every
 * year a gap and leave the thumbnail empty.
 */
function functionsTrend(functions: FunctionExpenses): Trend {
  const years = functions.data
    .filter((row) => row.year >= functions.meta.classificationStartYear)
    .sort((a, b) => a.year - b.year);
  const shown = UN_FUNCTIONS.filter((item) =>
    years.some((row) => row.functions[item.key] != null),
  );
  return {
    years: years.map((row) => ({
      year: row.year,
      values: shown.map((item) => row.functions[item.key] ?? null),
    })),
    series: shown.map((item) => ({ label: item.label, color: item.color })),
  };
}

function contributorBand(
  style: { label: string; color: string; borderColor?: string },
  tiles: Pick<Tile, "label" | "value">[],
): Tile {
  const children = tiles
    .filter((tile) => Number.isFinite(tile.value) && tile.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .map(({ label, value }) => ({
      label,
      value,
      color: style.color,
      borderColor: style.borderColor,
    }));
  return {
    label: style.label,
    value: children.reduce((sum, tile) => sum + tile.value, 0),
    color: style.color,
    children,
  };
}

function assessmentPreviewTiles(data: CebAssessmentsData): Tile[] {
  const tiles = data.contributors
    .map((contributor): Tile => {
      const totals = assessmentTotals([contributor]);
      const assessed = Math.max(0, totals.assessed.value ?? 0);
      const unknown = Math.min(assessed, totals.unknownCurrent);
      const current = Math.min(assessed - unknown, totals.paidWithinAssessment);
      return {
        label: contributor.name,
        value: assessed,
        color: "white",
        assessment: { assessed, current, unknown },
      };
    })
    .filter((tile) => tile.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = tiles.reduce((sum, tile) => sum + tile.value, 0);
  const minimumIndividualValue = total * 0.001;
  const large = tiles.filter((tile) => tile.value >= minimumIndividualValue);
  const small = tiles.filter((tile) => tile.value < minimumIndividualValue);
  if (!small.length) return large;

  // Keep the combined tail last so the thumbnail's corner stays simple.
  const assessment = small.reduce(
    (sum, tile) => ({
      assessed: sum.assessed + tile.assessment!.assessed,
      current: sum.current + tile.assessment!.current,
      unknown: sum.unknown + tile.assessment!.unknown,
    }),
    { assessed: 0, current: 0, unknown: 0 },
  );
  return [
    ...large,
    {
      label: "Other contributors",
      value: assessment.assessed,
      color: "white",
      assessment,
    },
  ];
}

/** Organizations page: system groupings, largest first, in ordered bands. */
function organizationRows(
  spending: { entity: string; amount: number }[],
  entityGroups: Map<string, string>,
): Tile[] {
  const groups = new Map<string, Tile[]>();
  for (const row of spending) {
    if (!Number.isFinite(row.amount) || row.amount <= 0) continue;
    const group = entityGroups.get(row.entity) || UNCATEGORIZED_SYSTEM_GROUP;
    groups.set(group, [
      ...(groups.get(group) ?? []),
      { label: row.entity, value: row.amount },
    ]);
  }
  const order = (row: Tile) => getSystemGroupingStyle(row.label).order;
  return [...groups]
    .map(([group, leaves]) => ({
      label: group,
      value: leaves.reduce((sum, leaf) => sum + leaf.value, 0),
      color: getSystemGroupingStyle(group).hexColor,
      children: leaves,
    }))
    .sort((a, b) => b.value - a.value || order(a) - order(b));
}

/**
 * Secretariat overview: priority areas in the source order; an entity split
 * across areas has one tile in each, as on the page.
 */
function overviewRows(overview: SecretariatOverviewData): Tile[] {
  const groupOrder = (
    Object.keys(overview.meta.groups) as SecretariatGroup[]
  ).sort(
    (a, b) => overview.meta.groups[a].order - overview.meta.groups[b].order,
  );
  return overview.meta.priorities.map((priority) => {
    const tiles = overview.entities
      .flatMap((entity) => {
        const cells = entity.split_across_priorities
          ? entity.cells.filter((cell) => cell.priority_area === priority)
          : entity.primary_priority === priority
            ? entity.cells
            : [];
        const value = cells.reduce((sum, cell) => sum + cell.amount, 0);
        return value > 0
          ? [{ label: entity.code, value, group: entity.group }]
          : [];
      })
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
    const row = {
      label: priority,
      value: 0,
      color: priorityAreaColor(priority),
    };
    // With entity categories (full profile), the page groups each row by
    // category, in the categories' order.
    return FEATURES.secretariatEntityCategories
      ? {
          ...row,
          subgroups: true,
          children: groupOrder.flatMap((group) => {
            const children = tiles.filter((tile) => tile.group === group);
            return children.length
              ? [
                  {
                    label: group,
                    value: children.reduce((sum, tile) => sum + tile.value, 0),
                    children,
                  },
                ]
              : [];
          }),
        }
      : { ...row, children: tiles };
  });
}

/**
 * Programme budget: parts in their budget order, each with its entities (the
 * page's default grouping). The page opens on the regular budget.
 */
function programmeRows(data: BudgetData): Tile[] {
  const source: BudgetFundingSource = "regular_budget";
  const amount = (node: BudgetData["nodes"][number]) =>
    node.values?.[source] ?? 0;
  const children = budgetChildren(data);
  return data.nodes
    .filter((node) => node.tier === "part")
    .sort(
      (a, b) =>
        (budgetPartStyles[a.code ?? ""]?.order ?? 999) -
        (budgetPartStyles[b.code ?? ""]?.order ?? 999),
    )
    .map((part, index) => ({
      label: part.code ?? part.label,
      value: amount(part),
      color:
        PART_BAND_COLORS[part.code ?? ""]?.bg ??
        `var(--color-${PALETTE[index % PALETTE.length].bgColor.slice(3)})`,
      // Each section is a subgroup with its entities inside, as on the page.
      // A section's tiles fill its own area: units that add up to less leave
      // a residual tile; units that add up to more share the section's area.
      subgroups: true,
      children: (children.get(part.id) ?? [])
        .filter((section) => section.tier === "section" && amount(section) > 0)
        .map((section): Tile => {
          const units = (children.get(section.id) ?? []).filter(
            (unit) => unit.tier === "budget_unit" && amount(unit) > 0,
          );
          const unitTotal = units.reduce((sum, unit) => sum + amount(unit), 0);
          const owned =
            section.entity?.relationship === "section_owner" || !units.length;
          return {
            label: section.id,
            value: amount(section),
            children: owned
              ? undefined
              : [
                  ...units.map((unit) => ({
                    label: unit.id,
                    value: amount(unit),
                  })),
                  ...(unitTotal < amount(section)
                    ? [
                        {
                          label: `${section.id}::residual`,
                          value: amount(section) - unitTotal,
                        },
                      ]
                    : []),
                ],
          };
        }),
    }));
}

/** Trust funds: the schedule groups (the page's default grouping) with their funds. */
function trustFundRows(data: BudgetData): Tile[] {
  const scheduleRows = trustFundScheduleGroups(data).map((group) => {
    const color = fundingShade(
      TRUST_FUND_GROUP_COLORS[group.code] ?? "#495057",
      "extrabudgetary",
    );
    return {
      label: `schedule:${group.code}`,
      value: group.amount,
      color,
      children: group.funds.map((fund) => ({
        label: fund.id,
        value: fund.amount,
      })),
    };
  });
  // The separately reported entities (full profile) are one more row, with
  // each entity as a subgroup of its funds.
  const separate = data.meta.sourceGroups?.find(
    (group) => group.id === "separate_entities",
  );
  if (!FEATURES.additionalTrustFunds || !separate) return scheduleRows;
  const color = fundingShade(
    TRUST_FUND_SOURCE_COLORS.separate_entities,
    "extrabudgetary",
  );
  const children = budgetChildren(data);
  return [
    ...scheduleRows,
    {
      label: "separate_entities",
      value: separate.amount ?? 0,
      color,
      subgroups: true,
      children: data.nodes
        .filter(
          (node) =>
            node.tier === "budget_unit" &&
            node.sourceGroup === "separate_entities" &&
            node.amount > 0,
        )
        .map((entity) => {
          const funds = (children.get(entity.id) ?? [])
            .filter((fund) => fund.tier === "detail" && fund.amount > 0)
            .sort((a, b) => b.amount - a.amount);
          return {
            label: entity.id,
            value: entity.amount,
            children: funds.length
              ? funds.map((fund) => ({ label: fund.id, value: fund.amount }))
              : undefined,
          };
        })
        .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label)),
    },
  ];
}

/**
 * Pooled funds: the two portfolios side by side, each on the page's default
 * measure, at the page's one fixed scale, so their sizes compare.
 */
function pooledFundPanels(
  mptf: PooledFundsIndex,
  ocha: OchaIndex,
  sharedFunds: Record<string, string>,
  year: number,
): Preview {
  const mptfAnnual = mptf.annual.find((row) => row.year === year);
  const ochaAnnual = ocha.annual.find((row) => row.year === year);
  if (!mptfAnnual || !ochaAnnual)
    throw new Error(`Pooled fund data has no ${year} summary for the preview`);
  const shared = Object.entries(sharedFunds).filter(
    ([mptfId, ochaId]) =>
      (mptfAnnual.funds[mptfId]?.deposits ?? 0) > 0 &&
      (ochaAnnual.funds[ochaId]?.paid ?? 0) > 0,
  );
  const sharedMptf = new Set(shared.map(([mptfId]) => mptfId));
  const sharedOcha = new Set(shared.map(([, ochaId]) => ochaId));
  const mptfFunds = Object.entries(mptfAnnual.funds).filter(
    ([, fund]) => (fund.deposits ?? 0) > 0,
  );
  const ochaFunds = Object.entries(ochaAnnual.funds).filter(
    ([, fund]) => (fund.paid ?? 0) > 0,
  );
  const mptfRows = [
    ...new Set(mptfFunds.map(([, fund]) => fund.category ?? "Not specified")),
  ].map((category) => ({
    label: category,
    value: 0,
    color: pooledFundColor(category),
    children: mptfFunds
      .filter(([, fund]) => (fund.category ?? "Not specified") === category)
      .map(([id, fund]) => ({
        label: id,
        value: fund.deposits!,
        borderColor: sharedMptf.has(id) ? SHARED_FUND_COLOR : undefined,
      })),
  }));
  const ochaRows = (["CERF", "CBPF"] as const).map((type) => ({
    label: type,
    value: 0,
    color: OCHA_TYPES[type].color,
    children: ochaFunds
      .filter(([id]) => ocha.funds[id].type === type)
      .map(([id, fund]) => ({
        label: id,
        value: fund.paid!,
        borderColor: sharedOcha.has(id) ? SHARED_FUND_COLOR : undefined,
      })),
  }));
  const scale = fixedPooledFundsScale(mptf, ocha);
  const panel = (rows: Tile[]): RowPanel => {
    const drawn = rows.filter((row) => row.children?.length);
    return {
      arrangement: "value",
      rows: drawn,
      plotHeight: fixedScalePlotHeight(
        drawn
          .flatMap((row) => row.children ?? [])
          .reduce((sum, leaf) => sum + leaf.value, 0),
        drawn.length,
        {
          maxTotal: scale.maxTotal,
          maxRows: scale.maxRows,
          maxHeight: POOLED_FUNDS_MAX_PLOT_HEIGHT,
          band: TREEMAP_ROW_BAND_HEIGHT,
        },
      ),
    };
  };
  return {
    frameHeight: POOLED_FUNDS_MAX_PLOT_HEIGHT,
    panels: [panel(mptfRows), panel(ochaRows)],
  };
}

function budgetChildren(data: BudgetData) {
  const children = new Map<string, BudgetData["nodes"]>();
  for (const node of data.nodes) {
    if (node.parentId) {
      const siblings = children.get(node.parentId) ?? [];
      siblings.push(node);
      children.set(node.parentId, siblings);
    }
  }
  return children;
}

function layoutDensePreview(
  tiles: Tile[],
  { x, y, width, height }: TreemapBounds,
): Rect[] {
  if (width <= 0 || height <= 0) return [];
  return squarifyDense(
    tiles.map((tile) => ({ value: tile.value, data: tile })),
    x,
    y,
    width,
    height,
  ).map((rect) => ({
    ...rect.data,
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  }));
}

const VIEW_WIDTH = 320;
const VIEW_HEIGHT = 168;
/** Gap between the two side-by-side panels, in page pixels (`gap-x-10`). */
const PANEL_GAP = 40;
/** The pages' `minBandHeight` and `minRowContentHeight`, in page pixels. */
const MIN_ROW_CONTENT = 28;
/** The `rowGap` that most data pages set, in page pixels. */
const ROW_GAP = 3;

type LayoutRow = { tile: Tile; leaves: Tile[]; value: number };

/**
 * A thumbnail of GroupedTreemap's banded layout: a label band above each
 * strip, and tile areas in proportion to their values in the rest. It works
 * in page pixels (`unit` is thumbnail units per pixel) so that the band
 * height and the merge thresholds are the page's; leaves use the same
 * balanced split as the page.
 */
function layoutRowPanel(
  { rows, arrangement, rowGap: pageRowGap }: RowPanel,
  bounds: TreemapBounds,
  unit: number,
): { bands: Band[]; tiles: Rect[] } {
  const positive = (tiles: Tile[]) =>
    tiles.filter((tile) => Number.isFinite(tile.value) && tile.value > 0);
  let items: LayoutRow[] = rows
    .map((tile) => {
      const leaves = tile.subgroups
        ? positive(tile.children ?? [])
        : positive(tile.children ?? [tile]).sort(
            (a, b) => b.value - a.value || a.label.localeCompare(b.label),
          );
      return {
        tile,
        leaves,
        value: leaves.reduce((sum, leaf) => sum + leaf.value, 0),
      };
    })
    .filter((item) => item.value > 0);
  if (arrangement === "value")
    items.sort(
      (a, b) => b.value - a.value || a.tile.label.localeCompare(b.tile.label),
    );
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0 || bounds.width <= 0 || bounds.height <= 0)
    return { bands: [], tiles: [] };
  const band = TREEMAP_ROW_BAND_HEIGHT * unit;
  const minContent = MIN_ROW_CONTENT * unit;
  const rowGap =
    pageRowGap === undefined ? bounds.height * 0.004 : pageRowGap * unit;

  let strips: LayoutRow[][];
  if (arrangement === "value") {
    const kept = separateRowCount(
      items.map((item) => item.value),
      bounds.height,
      band,
      rowGap,
      minContent,
    );
    if (kept < items.length) {
      const merged = items.slice(kept);
      // The other row keeps each merged row as a block of its own colour.
      items = [
        ...items.slice(0, kept),
        {
          tile: {
            label: "Other",
            value: 0,
            color: "var(--color-shuttle-gray)",
          },
          leaves: merged.map((item) => ({
            ...item.tile,
            value: item.value,
            children: item.leaves,
          })),
          value: merged.reduce((sum, item) => sum + item.value, 0),
        },
      ];
    }
    strips = items.map((item) => [item]);
  } else if (arrangement === "ordered-bands") {
    // Neighbours too small for their own strip share one, side by side.
    const net = Math.max(1, bounds.height - items.length * (band + rowGap));
    const minimum = ((minContent + rowGap) / net) * total;
    strips = [];
    for (let start = 0; start < items.length; ) {
      let end = start;
      let value = 0;
      do value += items[end++].value;
      while (end < items.length && value < minimum);
      const strip = items.slice(start, end);
      if (value < minimum && strips.length)
        strips[strips.length - 1].push(...strip);
      else strips.push(strip);
      start = end;
    }
  } else {
    strips = items.map((item) => [item]);
  }

  const gap = Math.min(
    rowGap,
    strips.length > 1 ? bounds.height / (strips.length * 4) : 0,
  );
  const net = Math.max(
    0,
    bounds.height - strips.length * band - (strips.length - 1) * gap,
  );
  const bands: Band[] = [];
  const tiles: Rect[] = [];
  let y = bounds.y;
  strips.forEach((strip, stripIndex) => {
    const stripValue = strip.reduce((sum, item) => sum + item.value, 0);
    const contentHeight =
      stripIndex === strips.length - 1
        ? Math.max(0, bounds.y + bounds.height - y - band)
        : (stripValue / total) * net;
    const gapX =
      strip.length > 1 ? Math.min(gap, bounds.width / (strip.length * 4)) : 0;
    const available = bounds.width - (strip.length - 1) * gapX;
    let x = bounds.x;
    strip.forEach((item, index) => {
      const width =
        index === strip.length - 1
          ? Math.max(0, bounds.x + bounds.width - x)
          : (item.value / stripValue) * available;
      bands.push({
        key: item.tile.label,
        x,
        y,
        width,
        height: band,
        color: item.tile.color,
      });
      tiles.push(
        ...layoutDensePreview(
          item.leaves.map((leaf) => ({
            ...leaf,
            color: leaf.color ?? item.tile.color,
          })),
          { x, y: y + band, width, height: contentHeight },
        ).map((tile) => ({ ...tile, key: `${item.tile.label}:${tile.label}` })),
      );
      x += width + gapX;
    });
    y += band + contentHeight + gap;
  });
  return { bands, tiles };
}

/**
 * How many rows (largest first) keep their own strip; the rest merge into
 * one other row. The rule of GroupedTreemap's `chooseSeparateRowCount`: the
 * shortest separate row's tiles must reach `minContent`; a single short row
 * is never merged.
 */
function separateRowCount(
  values: number[],
  height: number,
  band: number,
  rowGap: number,
  minContent: number,
): number {
  const count = values.length;
  const total = values.reduce((sum, value) => sum + value, 0);
  if (count === 0 || total <= 0) return count;
  for (let kept = count; kept > 1; kept -= 1) {
    if (count - kept === 1) continue;
    const strips = kept === count ? count : kept + 1;
    const net = height - strips * band - (strips - 1) * rowGap;
    const shortest = kept === count ? count - 2 : kept - 1;
    if (shortest < 0 || (values[shortest] / total) * net >= minContent)
      return kept;
  }
  return Math.min(1, count);
}

function MiniTreemap({ preview }: { preview: Preview }) {
  const bands: Band[] = [];
  const rects: Rect[] = [];
  if (preview.panels) {
    // The thumbnail height shows `frameHeight` page pixels; panels sit side
    // by side at the top, as the page's columns do.
    const unit = VIEW_HEIGHT / (preview.frameHeight ?? BIG_CHART_HEIGHT);
    const count = preview.panels.length;
    const gap = count > 1 ? PANEL_GAP * unit : 0;
    const width = (VIEW_WIDTH - (count - 1) * gap) / count;
    preview.panels.forEach((panel, index) => {
      const layout = layoutRowPanel(
        panel,
        {
          x: index * (width + gap),
          y: 0,
          width,
          height: Math.min(
            VIEW_HEIGHT,
            (panel.plotHeight ?? BIG_CHART_HEIGHT) * unit,
          ),
        },
        unit,
      );
      bands.push(...layout.bands);
      rects.push(...layout.tiles);
    });
  } else {
    // Dense pages without row labels keep their largest-first order.
    const tiles = (preview.tiles ?? []).filter(
      (tile) => Number.isFinite(tile.value) && tile.value > 0,
    );
    rects.push(
      ...layoutDensePreview(
        preview.bands === "entities"
          ? tiles
          : tiles.sort((a, b) => b.value - a.value),
        { x: 0, y: 0, width: VIEW_WIDTH, height: VIEW_HEIGHT },
      ),
    );
  }
  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {/* The row label band: the page's colour bar, without its text. */}
      {bands.map((band) => (
        <rect
          key={`band:${band.key}`}
          x={band.x + 1}
          y={band.y + band.height * 0.25}
          width={Math.min(1.5, band.width)}
          height={band.height * 0.5}
          rx="0.75"
          fill={band.color}
        />
      ))}
      {rects.map((tile) => (
        <g key={tile.key ?? tile.label}>
          <rect
            x={tile.x + 0.5}
            y={tile.y + 0.5}
            width={Math.max(0, tile.width - 1)}
            height={Math.max(0, tile.height - 1)}
            rx="1"
            fill={tile.color}
            stroke={tile.borderColor}
            strokeWidth={tile.borderColor ? 1.5 : undefined}
          />
          {tile.assessment &&
            (() => {
              // Leave room for the thicker outline on every edge at thumbnail scale.
              const width = Math.max(0, tile.width - 4);
              const height = Math.max(0, tile.height - 4);
              const assessment = tile.assessment;
              let top = tile.y + 2;
              return (
                <>
                  {(["current", "unknown"] as const).map((key) => {
                    const segmentHeight =
                      (height * assessment[key]) / tile.value;
                    const y = top;
                    top += segmentHeight;
                    return (
                      <rect
                        key={key}
                        x={tile.x + 2}
                        y={y}
                        width={width}
                        height={segmentHeight}
                        fill={CEB_ASSESSMENT_COLORS[key]}
                      />
                    );
                  })}
                  <rect
                    x={tile.x + 2}
                    y={tile.y + 2}
                    width={width}
                    height={(height * assessment.assessed) / tile.value}
                    fill="none"
                    stroke={CEB_ASSESSMENT_COLORS.current}
                    strokeWidth="3"
                  />
                </>
              );
            })()}
          {tile.children &&
            squarifyDense(
              tile.children
                .filter((child) => child.value > 0)
                .map((child) => ({ value: child.value, data: child })),
              tile.x + 0.5,
              tile.y + 0.5,
              Math.max(0, tile.width - 1),
              Math.max(0, tile.height - 1),
            ).map((child) => (
              <rect
                key={child.data.label}
                x={child.x}
                y={child.y}
                width={child.width}
                height={child.height}
                fill="none"
                stroke="white"
                strokeWidth="0.75"
                strokeOpacity="0.5"
              />
            ))}
        </g>
      ))}
    </svg>
  );
}

function MiniMap({ countries }: { countries: Country[] }) {
  const points = countries.flatMap((country) => {
    const position = projectHomeMapPoint(country.long, country.lat);
    return position && Number.isFinite(country.total) && country.total > 0
      ? [{ ...country, position }]
      : [];
  });
  const max = Math.max(...points.map((country) => country.total));
  return (
    <svg
      viewBox="0 0 320 184"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      <path d={HOME_MAP_LAND_PATH} fill="#cbd9df" />
      {points
        .sort((a, b) => b.total - a.total)
        .map((country, index) => (
          <circle
            key={index}
            cx={country.position[0]}
            cy={country.position[1]}
            r={Math.max(1.4, Math.sqrt(country.total / max) * 10)}
            fill="#009edb"
            fillOpacity="0.35"
            stroke="#009edb"
            strokeWidth="0.7"
          />
        ))}
    </svg>
  );
}

/** Consecutive years in which every series has a value; a null is a gap. */
function reportedRuns(years: Trend["years"]) {
  const runs: { year: number; values: number[] }[][] = [];
  let run: { year: number; values: number[] }[] = [];
  for (const row of years) {
    const values = row.values;
    if (values.every((value): value is number => value !== null)) {
      run.push({ year: row.year, values });
    } else {
      if (run.length) runs.push(run);
      run = [];
    }
  }
  if (run.length) runs.push(run);
  return runs;
}

function MiniTrend({ years, series }: Trend) {
  if (years.length < 2) return null;
  const runs = reportedRuns(years).filter((run) => run.length > 1);
  if (!runs.length) return null;
  const totals = runs
    .flat()
    .map((row) => row.values.reduce((sum, value) => sum + value, 0));
  const max = Math.max(...totals);
  if (max <= 0) return null;
  const firstYear = years[0].year;
  const span = years[years.length - 1].year - firstYear;
  // Share the treemap's viewport and one-unit inset so its bottom edge and
  // this baseline stay aligned even when SVGs letterbox at different widths.
  const x = (year: number) => 1 + ((year - firstYear) / span) * 318;
  const y = (amount: number) => 167 - (amount / max) * 166;
  const paths = runs.flatMap((run, runIndex) => {
    const baseline = run.map(() => 0);
    return series.map((item, seriesIndex) => {
      const lower = baseline.map((amount, index) => [
        x(run[index].year),
        y(amount),
      ]);
      run.forEach((row, index) => {
        baseline[index] += row.values[seriesIndex];
      });
      const upper = baseline.map((amount, index) => [
        x(run[index].year),
        y(amount),
      ]);
      const points = [...upper, ...lower.reverse()];
      return {
        key: `${runIndex}-${item.label}`,
        label: item.label,
        color: item.color,
        d: `M${points.map((point) => point.map((value) => value.toFixed(2)).join(",")).join("L")}Z`,
      };
    });
  });
  return (
    <svg
      viewBox="0 0 320 168"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {[41, 83, 125, 167].map((height) => (
        <path
          key={height}
          d={`M1 ${height}H319`}
          stroke="#dbe9ee"
          strokeWidth="0.5"
        />
      ))}
      {paths.map((series) => (
        <path
          key={series.key}
          d={series.d}
          fill={series.color}
          stroke="white"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

function MiniGoals() {
  return (
    <svg
      viewBox="0 0 320 168"
      className="h-full w-full"
      aria-hidden="true"
      focusable="false"
    >
      {Object.entries(SDG_COLORS).map(([goal, color], index) => {
        const x = 13 + (index % 6) * 50;
        const y = 11 + Math.floor(index / 6) * 50;
        return (
          <g key={goal}>
            <rect x={x} y={y} width="44" height="44" rx="2" fill={color} />
          </g>
        );
      })}
    </svg>
  );
}

export async function HomeChartCards({
  links,
  layout = "home",
  listClassName,
}: {
  links: readonly { href: string; label: string; scope?: string }[];
  layout?: "home" | "related";
  /** Replaces the grid classes of the card list. */
  listClassName?: string;
}) {
  const previews = await loadPreviews();
  const compact = layout === "related";
  return (
    <ul
      className={
        listClassName ??
        (compact
          ? "grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3"
          : "grid grid-cols-1 gap-3 md:row-span-[var(--card-rows)] md:grid-rows-subgrid")
      }
    >
      {links.map((link) => {
        const preview = previews[link.href];
        return (
          <li key={link.href} className="flex min-w-0 flex-col">
            <YearLink
              href={link.href}
              className="group flex flex-1 flex-row overflow-hidden rounded-md border border-gray-200 bg-white shadow-xs transition-[border-color,box-shadow] hover:border-un-blue hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-un-blue"
            >
              {preview && (
                <div
                  className={`relative ${compact ? "w-20" : "w-1/3"} shrink-0 overflow-hidden border-r border-gray-100 bg-[#f6fafb] p-2 max-[379px]:hidden [&>svg]:opacity-60 [&>svg]:saturate-50 [&>svg]:transition-[opacity,filter] [&>svg]:duration-200 group-hover:[&>svg]:opacity-100 group-hover:[&>svg]:saturate-100 group-focus-visible:[&>svg]:opacity-100 group-focus-visible:[&>svg]:saturate-100`}
                  aria-hidden="true"
                >
                  {preview.trend ? (
                    <MiniTrend {...preview.trend} />
                  ) : preview.goals ? (
                    <MiniGoals />
                  ) : preview.countries ? (
                    <MiniMap countries={preview.countries} />
                  ) : (
                    <MiniTreemap preview={preview} />
                  )}
                </div>
              )}
              <div
                className={`flex min-w-0 flex-1 items-start gap-2 ${compact ? "p-2" : "p-3"}`}
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  {link.scope && (
                    <span className="mb-1 text-xs font-medium text-gray-500">
                      {link.scope}
                    </span>
                  )}
                  <span
                    className={`${compact ? "text-base leading-5" : "text-lg max-[379px]:text-base"} font-semibold text-gray-900 group-hover:text-un-blue-dark group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4`}
                  >
                    {link.label}
                  </span>
                  <span
                    className={`mt-1 ${compact ? "text-xs" : "text-sm leading-5"} text-gray-600`}
                  >
                    {LINK_DESCRIPTIONS[link.href]}
                  </span>
                </div>
                {/* Always at the top right corner, above the scope line when
                    there is one. */}
                <span
                  className={`flex ${compact ? "size-6" : "size-7"} shrink-0 items-center justify-center rounded-full bg-un-blue/10 text-un-blue-dark transition-colors group-hover:bg-un-blue-dark group-hover:text-white`}
                  aria-hidden="true"
                >
                  <ArrowRight className="size-4" />
                </span>
              </div>
            </YearLink>
          </li>
        );
      })}
    </ul>
  );
}
