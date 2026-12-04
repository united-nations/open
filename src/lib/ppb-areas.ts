import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import sister from "@/data/sister-programmes-2027.json";
import {
  otherAreaColor,
  otherAreaName,
  priorityArea,
  priorityAreas,
} from "@/components/look/area";
import {
  mandatesLocationUrl,
  mandatesOfficeUrl,
  resultsEntityUrl,
  resultsSubprogrammeUrl,
} from "@/lib/sister-sites";

/* The programme budget by priority area (the "By priority area" version of
 * /secretariat/programme-budget), built at build time from the same file
 * as the current page: budget-ppb-expenditure-<year>.json. Offices are
 * placed in the main priority area that UN Results gives them; the budget
 * itself does not split expenditure by priority area. Area totals are the
 * sums of the offices placed there, all from this one dataset. */

const FUNDING = ["regular_budget", "other_assessed", "extrabudgetary"] as const;
type Funding = (typeof FUNDING)[number];

type Source = { symbol?: string; url: string };
type PpbNode = {
  id: string;
  parentId: string | null;
  tier: string;
  kind: string;
  code: string | null;
  label: string;
  amount: number;
  values: Partial<Record<Funding, number>>;
  metricSources?: { expenditure?: Partial<Record<Funding, Source[]>> };
  chf?: { amount: number };
  entity?: { name: string; acronym: string | null } | null;
};
type PpbFile = {
  meta: { edition: number; year: number; total: number };
  nodes: PpbNode[];
};

type SisterOffice = {
  code: string | null;
  results?: { entityId: string };
  priority?: string | null;
  mandates?: { count: number; query: string };
  mandatesOffice?: string;
};
type SisterProgramme = {
  results?: { entityId: string; programmeId: string };
  mandates?: { count: number; query: string };
};
const offices = sister.offices as Record<string, SisterOffice>;
const programmes = sister.subprogrammes as Record<string, SisterProgramme>;

export type SisterLinks = {
  mandates?: { count: number; href: string };
  mandatesOffice?: { code: string; href: string };
  results?: string;
};

export type BudgetLine = {
  /** Open budget node id; null for the remainder line (not a node). */
  id: string | null;
  label: string;
  /** Subprogramme number, as printed. */
  number: string | null;
  kind: "subprogramme" | "mission" | "remainder";
  amount: number;
  values: Partial<Record<Funding, number>>;
  chf: boolean;
  sources: { label: string; url: string }[];
  links: SisterLinks;
};

export type BudgetOffice = Omit<BudgetLine, "kind" | "number"> & {
  id: string;
  code: string | null;
  section: { code: string; label: string };
  lines: BudgetLine[];
};

export type BudgetArea = {
  name: string;
  shortName: string;
  color: string;
  amount: number;
  offices: BudgetOffice[];
};

export type ProgrammeBudgetAreas = {
  year: number;
  edition: number;
  total: number;
  areas: BudgetArea[];
  /** The source of the links: the snapshot and its counts. */
  links: { preparedAt: string; summary: typeof sister.summary };
};

const sourcesOf = (node: PpbNode) => {
  const seen = new Map<string, string>();
  for (const key of FUNDING)
    for (const source of node.metricSources?.expenditure?.[key] ?? [])
      if (!seen.has(source.url))
        seen.set(source.url, source.symbol ?? "Source document");
  return [...seen].map(([url, label]) => ({ url, label }));
};

const officeLinks = (id: string): SisterLinks => {
  const office = offices[id];
  if (!office) return {};
  return {
    ...(office.mandates
      ? {
          mandates: {
            count: office.mandates.count,
            href: mandatesLocationUrl(office.mandates.query),
          },
        }
      : {}),
    ...(office.mandatesOffice
      ? {
          mandatesOffice: {
            code: office.mandatesOffice,
            href: mandatesOfficeUrl(office.mandatesOffice),
          },
        }
      : {}),
    ...(office.results
      ? { results: resultsEntityUrl(office.results.entityId) }
      : {}),
  };
};

const programmeLinks = (id: string): SisterLinks => {
  const programme = programmes[id];
  if (!programme) return {};
  return {
    ...(programme.mandates
      ? {
          mandates: {
            count: programme.mandates.count,
            href: mandatesLocationUrl(programme.mandates.query),
          },
        }
      : {}),
    ...(programme.results
      ? {
          results: resultsSubprogrammeUrl(
            programme.results.entityId,
            programme.results.programmeId,
          ),
        }
      : {}),
  };
};

/** "Subprogramme 2. Supply chain management" -> "Supply chain management". */
const plainTitle = (label: string) =>
  label.replace(/^Sub-?programme\s+\d+\s*[.:–—-]?\s*/i, "");

export function programmeBudgetAreas(): ProgrammeBudgetAreas {
  const year = manifest.budgetPpb.default;
  const file = JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "public",
        "data",
        `budget-ppb-expenditure-${year}.json`,
      ),
      "utf8",
    ),
  ) as PpbFile;
  if (file.meta.edition !== sister.edition)
    throw new Error(
      `Budget edition ${file.meta.edition} differs from the link snapshot ${sister.edition}; run scripts/prepare-sister-programmes.mjs`,
    );
  const children = Map.groupBy(file.nodes, (node) => node.parentId);
  const kids = (node: PpbNode) => children.get(node.id) ?? [];

  /** The highest descendants that match. */
  const highest = (node: PpbNode, match: (item: PpbNode) => boolean) =>
    kids(node).flatMap((child): PpbNode[] =>
      match(child) ? [child] : highest(child, match),
    );

  const line = (
    node: PpbNode,
    kind: BudgetLine["kind"],
    links: SisterLinks,
  ): BudgetLine => ({
    id: node.id,
    label: plainTitle(node.label),
    number: kind === "subprogramme" ? node.code : null,
    kind,
    amount: node.amount,
    values: node.values,
    chf: Boolean(node.chf),
    sources: sourcesOf(node),
    links,
  });

  /** Lines of an office, and one remainder line for what the lines do not
   * cover (management, support and other costs). */
  const linesOf = (lines: BudgetLine[], amount: number) => {
    const covered = lines.reduce((sum, item) => sum + item.amount, 0);
    const rest = amount - covered;
    if (rest < -1)
      throw new Error(
        `Budget lines exceed their office by ${-rest} (${lines[0]?.id})`,
      );
    return lines.length && rest > 1
      ? [
          ...lines.sort((a, b) => b.amount - a.amount),
          {
            id: null,
            label: "Management, support and other costs",
            number: null,
            kind: "remainder" as const,
            amount: rest,
            values: {},
            chf: false,
            sources: [],
            links: {},
          },
        ]
      : lines.sort((a, b) => b.amount - a.amount);
  };

  type Placed = BudgetOffice & { area: string | null };
  const placed: Placed[] = [];
  for (const section of file.nodes.filter((node) => node.tier === "section")) {
    const sectionInfo = { code: section.code ?? "", label: section.label };
    const units = kids(section);
    for (const unit of units) {
      if (unit.entity) {
        const lines = highest(
          unit,
          (item) => item.kind === "subprogramme" && !item.entity,
        ).map((item) => line(item, "subprogramme", programmeLinks(item.id)));
        placed.push({
          ...line(unit, "subprogramme", officeLinks(unit.id)),
          id: unit.id,
          label: unit.entity.name,
          code: unit.entity.acronym,
          section: sectionInfo,
          lines: linesOf(lines, unit.amount),
          area: offices[unit.id]?.priority ?? null,
        });
        continue;
      }
      // A unit without one office: special political missions (each
      // mission is a line) or a section-wide allocation.
      const missions = highest(unit, (item) => Boolean(item.entity)).map(
        (item) => line(item, "mission", officeLinks(item.id)),
      );
      const areas = missions
        .map((item) => (item.id ? offices[item.id]?.priority : null))
        .filter(Boolean);
      placed.push({
        ...line(unit, "subprogramme", {}),
        id: unit.id,
        label: units.length > 1 ? unit.label : section.label,
        code: null,
        section: sectionInfo,
        lines: linesOf(missions, unit.amount),
        // Missions: their common area when they share one.
        area: areas.length && new Set(areas).size === 1 ? areas[0]! : null,
      });
    }
  }
  // Offices without an area of their own take the area of the other offices
  // of their section when those share one; else "Other work" (as Results).
  for (const office of placed) {
    if (office.area) continue;
    const peers = new Set(
      placed
        .filter(
          (item) => item.section.code === office.section.code && item.area,
        )
        .map((item) => item.area),
    );
    if (peers.size === 1) office.area = [...peers][0]!;
  }
  // Printed section totals and the sums of their printed units differ by
  // rounding and a few source differences (in 2025: $0.35 million in all,
  // most of it in section 3). Larger gaps mean a unit was lost.
  const total = placed.reduce((sum, office) => sum + office.amount, 0);
  if (Math.abs(total - file.meta.total) > file.meta.total * 1e-4)
    throw new Error(
      `Offices add up to ${total}, the budget total is ${file.meta.total}`,
    );
  const areas: BudgetArea[] = [
    ...priorityAreas.map((area) => ({
      name: area.name,
      shortName: area.shortName,
      color: area.color,
    })),
    { name: otherAreaName, shortName: otherAreaName, color: otherAreaColor },
  ]
    .map((area) => {
      const list = placed
        .filter((office) =>
          area.name === otherAreaName
            ? !priorityArea(office.area)
            : office.area === area.name,
        )
        .map((office): BudgetOffice => {
          const { area, ...rest } = office;
          void area;
          return rest;
        })
        .sort((a, b) => b.amount - a.amount);
      return {
        ...area,
        amount: list.reduce((sum, office) => sum + office.amount, 0),
        offices: list,
      };
    })
    .filter((area) => area.offices.length);
  return {
    year: file.meta.year,
    edition: file.meta.edition,
    total: file.meta.total,
    areas,
    links: { preparedAt: sister.preparedAt, summary: sister.summary },
  };
}
