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
 * /secretariat/programme-budget), from the same files as the current page:
 * budget-ppb-expenditure-<year>.json. Pure: the server builds the default
 * year, the browser builds other years from the fetched file. Offices are
 * placed in the main priority area that UN Results gives them; the budget
 * itself does not split expenditure by priority area. Area totals are the
 * sums of the offices placed there, all from this one dataset. */

export const FUNDING = [
  "regular_budget",
  "other_assessed",
  "extrabudgetary",
] as const;
export type Funding = (typeof FUNDING)[number];

type Source = { symbol?: string; url: string; pdfPage?: number };
export type PpbNode = {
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
export type PpbFile = {
  meta: {
    edition: number;
    year: number;
    total: number;
    documentSymbol?: string;
    documentUrl?: string;
  };
  nodes: PpbNode[];
};

/** Links of one office, by Open budget node id (link snapshot). */
export type SisterOffice = {
  code: string | null;
  results?: { entityId: string };
  priority?: string | null;
  mandates?: { count: number; query: string };
  mandatesOffice?: string;
};
export type SisterProgramme = {
  results?: { entityId: string; programmeId: string };
  mandates?: { count: number; query: string };
};
/** One office of the snapshot, found by its acronym or name: used for the
 * years that the node-id snapshot does not cover. Only office-level facts
 * (area, Results office, Mandate Registry office); no location counts. */
export type SisterOfficeByKey = {
  results?: { entityId: string };
  priority?: string | null;
  mandatesOffice?: string;
};

export type SisterIndex = {
  /** Budget edition of the node-id snapshot. */
  edition: number;
  /** Mandate Registry budget version of the snapshot ("ppb2027"). */
  mandatesVersion: string;
  offices: Record<string, SisterOffice>;
  subprogrammes: Record<string, SisterProgramme>;
  byKey: Record<string, SisterOfficeByKey>;
  /** Years outside the snapshot: the priority area of a budget section when
   * all its offices share one area in the snapshot year. Used only for
   * offices that the keys above do not find. */
  areaBySection?: Record<string, string>;
};

export type SisterLinks = {
  mandates?: { count: number; href: string };
  mandatesOffice?: { code: string; href: string };
  results?: string;
};

export type BudgetLine = {
  /** Open budget node id; null for the remainder line (not a node). */
  id: string | null;
  /** Other node ids shown in this line (the second row of a subprogramme
   * that the source prints twice, once per funding source). */
  aliases: string[];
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
  /** Humanitarian area: the part of UNHCR and UNRWA, which report their
   * voluntary funds in the programme budget. */
  refugeeAgencies?: {
    amount: number;
    /** Of which voluntary (extrabudgetary). */
    extrabudgetary: number;
    codes: string[];
  };
};

export type ProgrammeBudgetAreas = {
  year: number;
  edition: number;
  total: number;
  /** The whole budget by funding source (the source's "whole" node). */
  funding: Partial<Record<Funding, number>>;
  document: { symbol: string; url: string | null };
  /** Offices add up to the total minus this (source differences between
   * printed section totals and their units), with the sections concerned. */
  gap: { amount: number; sections: string[] } | null;
  /** True when the links come from the node-id snapshot of this edition. */
  fullLinks: boolean;
  areas: BudgetArea[];
};

/** Normalized key of an office for `SisterIndex.byKey`. */
export const officeKey = (value: string | null | undefined) =>
  String(value ?? "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Offices whose voluntary funds make most of the humanitarian area. */
const REFUGEE_AGENCIES = ["UNHCR", "UNRWA"];

const sourcesOf = (node: PpbNode) => {
  const seen = new Map<string, string>();
  for (const key of FUNDING)
    for (const source of node.metricSources?.expenditure?.[key] ?? [])
      if (!seen.has(source.url))
        seen.set(
          source.url,
          `${source.symbol ?? "Source document"}${source.pdfPage ? `, p. ${source.pdfPage}` : ""}`,
        );
  return [...seen].map(([url, label]) => ({ url, label }));
};

/** "Subprogramme 2. Supply chain management" -> "Supply chain management". */
const plainTitle = (label: string) =>
  label.replace(/^Sub-?programme\s+\d+\s*[.:–—-]?\s*/i, "");

export function buildProgrammeBudgetAreas(
  file: PpbFile,
  sister: SisterIndex,
): ProgrammeBudgetAreas {
  const fullLinks = file.meta.edition === sister.edition;
  const children = Map.groupBy(file.nodes, (node) => node.parentId);
  const kids = (node: PpbNode) => children.get(node.id) ?? [];

  /** The highest descendants that match. */
  const highest = (node: PpbNode, match: (item: PpbNode) => boolean) =>
    kids(node).flatMap((child): PpbNode[] =>
      match(child) ? [child] : highest(child, match),
    );

  const officeFacts = (node: PpbNode): SisterOffice | undefined => {
    if (fullLinks) return sister.offices[node.id];
    const entity = node.entity;
    if (!entity) return undefined;
    const found =
      sister.byKey[officeKey(entity.acronym)] ??
      sister.byKey[officeKey(entity.name)];
    return found ? { code: entity.acronym, ...found } : undefined;
  };

  const officeLinks = (node: PpbNode): SisterLinks => {
    const office = officeFacts(node);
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
              href: mandatesOfficeUrl(
                office.mandatesOffice,
                sister.mandatesVersion,
              ),
            },
          }
        : {}),
      ...(office.results
        ? { results: resultsEntityUrl(office.results.entityId) }
        : {}),
    };
  };

  const programmeLinks = (id: string): SisterLinks => {
    const programme = fullLinks ? sister.subprogrammes[id] : undefined;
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

  const line = (
    node: PpbNode,
    kind: BudgetLine["kind"],
    links: SisterLinks,
  ): BudgetLine => ({
    id: node.id,
    aliases: [],
    label: plainTitle(node.label),
    number: kind === "subprogramme" ? node.code : null,
    kind,
    amount: node.amount,
    values: node.values,
    chf: Boolean(node.chf),
    sources: sourcesOf(node),
    links,
  });

  /** One line per subprogramme. Some offices (OCHA, ODA) print each
   * subprogramme twice: once in the regular-budget table and once in the
   * extrabudgetary table, one of them with a footnote letter at the end of
   * the title ("…responsea"). Two lines are one subprogramme when they have
   * the same number, the same title (a trailing letter is dropped only when
   * the other title proves it is a footnote) and no funding source in
   * common; their amounts are then added. */
  const mergeTwins = (lines: BudgetLine[]) => {
    const out: BudgetLine[] = [];
    for (const item of lines) {
      const twin = out.find((other) => {
        if (item.kind !== "subprogramme" || other.kind !== "subprogramme")
          return false;
        if (!item.number || item.number !== other.number) return false;
        const [short, long] =
          item.label.length <= other.label.length
            ? [item.label, other.label]
            : [other.label, item.label];
        const sameTitle =
          short === long ||
          (long.length === short.length + 1 &&
            long.startsWith(short) &&
            /[a-z]$/.test(long));
        const shared = FUNDING.some(
          (key) =>
            typeof item.values[key] === "number" &&
            typeof other.values[key] === "number",
        );
        return sameTitle && !shared;
      });
      if (!twin) {
        out.push(item);
        continue;
      }
      const label =
        twin.label.length <= item.label.length ? twin.label : item.label;
      const values: Partial<Record<Funding, number>> = { ...twin.values };
      for (const key of FUNDING)
        if (typeof item.values[key] === "number") values[key] = item.values[key];
      out[out.indexOf(twin)] = {
        ...twin,
        aliases: [...twin.aliases, item.id!, ...item.aliases],
        label,
        amount: twin.amount + item.amount,
        values,
        chf: twin.chf || item.chf,
        sources: [
          ...twin.sources,
          ...item.sources.filter(
            (source) => !twin.sources.some((seen) => seen.url === source.url),
          ),
        ],
        links: {
          mandates: twin.links.mandates ?? item.links.mandates,
          results: twin.links.results ?? item.links.results,
        },
      };
    }
    return out;
  };

  /** Lines of an office, and one remainder line for what the lines do not
   * cover (management, support and other costs). */
  const linesOf = (raw: BudgetLine[], amount: number) => {
    const lines = mergeTwins(raw).sort((a, b) => b.amount - a.amount);
    const covered = lines.reduce((sum, item) => sum + item.amount, 0);
    const rest = amount - covered;
    if (rest < -1)
      throw new Error(
        `Budget lines exceed their office by ${-rest} (${lines[0]?.id})`,
      );
    return lines.length && rest > 1
      ? [
          ...lines,
          {
            id: null,
            aliases: [],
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
      : lines;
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
          ...line(unit, "subprogramme", officeLinks(unit)),
          id: unit.id,
          label: unit.entity.name,
          code: unit.entity.acronym,
          section: sectionInfo,
          lines: linesOf(lines, unit.amount),
          area: officeFacts(unit)?.priority ?? null,
        });
        continue;
      }
      // A unit without one office: special political missions (each
      // mission is a line) or a section-wide allocation.
      const missionNodes = highest(unit, (item) => Boolean(item.entity));
      const missions = missionNodes.map((item) =>
        line(item, "mission", officeLinks(item)),
      );
      const areas = missionNodes
        .map((item) => officeFacts(item)?.priority)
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
    else if (!fullLinks)
      office.area = sister.areaBySection?.[office.section.code] ?? null;
  }
  // Printed section totals and the sums of their printed units differ by
  // rounding and a few source differences (2024: $1.4 million in section
  // 29B; 2025: $0.35 million, most of it in section 3). The page states the
  // difference. A gap above 0.1 % of the total means a unit was lost.
  const total = placed.reduce((sum, office) => sum + office.amount, 0);
  if (Math.abs(total - file.meta.total) > file.meta.total * 1e-3)
    throw new Error(
      `Offices add up to ${total}, the budget total is ${file.meta.total}`,
    );
  const gapSections = file.nodes
    .filter((node) => node.tier === "section")
    .map((node) => ({
      code: node.code ?? node.label,
      gap: kids(node).reduce((sum, unit) => sum + unit.amount, 0) - node.amount,
    }))
    .filter((item) => Math.abs(item.gap) >= 50_000)
    .sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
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
      const refugees = list.filter(
        (office) => office.code && REFUGEE_AGENCIES.includes(office.code),
      );
      return {
        ...area,
        amount: list.reduce((sum, office) => sum + office.amount, 0),
        offices: list,
        ...(area.name ===
          "Effective coordination of humanitarian assistance efforts" &&
        refugees.length
          ? {
              refugeeAgencies: {
                amount: refugees.reduce((sum, office) => sum + office.amount, 0),
                extrabudgetary: refugees.reduce(
                  (sum, office) => sum + (office.values.extrabudgetary ?? 0),
                  0,
                ),
                codes: [...new Set(refugees.map((office) => office.code!))],
              },
            }
          : {}),
      };
    })
    .filter((area) => area.offices.length);
  return {
    year: file.meta.year,
    edition: file.meta.edition,
    total: file.meta.total,
    funding: file.nodes.find((node) => node.id === "whole")?.values ?? {},
    gap:
      Math.abs(file.meta.total - total) >= 50_000
        ? {
            amount: file.meta.total - total,
            sections: gapSections.map((item) => item.code),
          }
        : null,
    document: {
      symbol: file.meta.documentSymbol ?? `Programme budget ${file.meta.edition}`,
      url: file.meta.documentUrl ?? null,
    },
    fullLinks,
    areas,
  };
}
