import { readFileSync } from "node:fs";
import path from "node:path";
import manifest from "../../public/data/manifest.json";
import {
  areaSlug,
  otherAreaColor,
  otherAreaName,
  priorityArea,
} from "@/components/look/area";
import type { ZNode } from "@/components/zoom-treemap/types";
import { programmeBudgetAreas } from "@/lib/ppb-areas";
import {
  programmeByNodeId,
  programmeEntityKeys,
} from "@/lib/programme-backbone";
import type {
  BudgetLine,
  BudgetOffice,
  Funding,
  PpbFile,
  SisterLinks,
} from "@/lib/ppb-areas-model";

/* The programme budget as trees for the zoomable treemaps, from the same
 * build as the "By priority area" version (ppb-areas.ts): expenditure of
 * one year (all funding sources) from budget-ppb-expenditure-<year>.json,
 * offices with their subprogramme lines (twins merged, a remainder line for
 * management and support). Two trees over the same offices:
 * - by budget structure: part → section → office → subprogramme;
 * - by priority area (home): area → office → subprogramme.
 * Keys are stable codes (part numeral, section number, office acronym,
 * subprogramme number), not the long slug ids of the source. */

export type PpbNodeData = {
  kind: "part" | "section" | "office" | "line" | "area";
  /** Funding split (regular budget, other assessed, extrabudgetary). */
  values?: Partial<Record<Funding, number>>;
  sources?: { label: string; url: string }[];
  links?: SisterLinks;
  /** Priority area that UN Results gives the office. */
  area?: string;
  officeCode?: string | null;
  officeName?: string;
  section?: { code: string; label: string };
  part?: { code: string; label: string };
  /** Subprogramme number, as printed. */
  number?: string | null;
  lineKind?: BudgetLine["kind"];
  /** `?at=` path of this node in the budget-structure map. */
  ppbPath?: string;
  /** Section 25, 26 (separately administered) or 36 (offset by income). */
  special?: "separate" | "offset";
  /** Programme page query (`entity`, `sp`; `sp` absent for an entity),
   * only when the shared snapshot has the record (matched by Open node id
   * or entity code). */
  programme?: { entity: string; sp?: string };
};

/** Sections whose money is in the budget total but not like the rest:
 * drawn hatched, with this note. UNHCR (25) and UNRWA (26) are separately
 * administered and report to CEB as their own organizations; staff
 * assessment (36) is offset by income (the Tax Equalization Fund), it is
 * not a programme. */
export const SPECIAL_SECTIONS: Record<string, { kind: "separate" | "offset"; note: string }> = {
  "25": {
    kind: "separate",
    note: "Separately administered (UNHCR); CEB reports it as its own organization.",
  },
  "26": {
    kind: "separate",
    note: "Separately administered (UNRWA); CEB reports it as its own organization.",
  },
  "36": {
    kind: "offset",
    note: "Staff assessment: offset by income, not a programme.",
  },
};
const special = (sectionCode: string | undefined) => {
  const item = sectionCode ? SPECIAL_SECTIONS[sectionCode] : undefined;
  return item ? { hatched: true, note: item.note } : {};
};

const slug = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "x";

const lastSegment = (id: string) => slug(id.split("~").pop() ?? id);

/** Unique keys among siblings: the preferred key, else a slug of the id. */
function uniqueKeys<T>(items: T[], preferred: (item: T) => string, fallback: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items)
    counts.set(preferred(item), (counts.get(preferred(item)) ?? 0) + 1);
  const used = new Set<string>();
  return items.map((item) => {
    let key = preferred(item);
    if (counts.get(key)! > 1 || used.has(key)) key = fallback(item);
    let n = 2;
    const base = key;
    while (used.has(key)) key = `${base}-${n++}`;
    used.add(key);
    return key;
  });
}

export function ppbZoomData() {
  const page = programmeBudgetAreas();
  const budget = page.initial;
  const file = JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "public",
        "data",
        `budget-ppb-expenditure-${budget.year}.json`,
      ),
      "utf8",
    ),
  ) as PpbFile;
  if (budget.year !== manifest.budgetPpb.default)
    throw new Error("Programme budget year differs from the manifest");
  const byId = new Map(file.nodes.map((node) => [node.id, node]));
  const programmeOf = programmeByNodeId();
  const entityKeys = programmeEntityKeys();
  const entityPage = (code: string | null) =>
    code && entityKeys.has(code.toUpperCase())
      ? { programme: { entity: code.toUpperCase() } }
      : {};
  const partOfSection = new Map<string, { code: string; label: string }>();
  for (const node of file.nodes) {
    if (node.tier !== "section") continue;
    const part = node.parentId ? byId.get(node.parentId) : undefined;
    if (!part || part.tier !== "part")
      throw new Error(`Section ${node.id} has no part`);
    partOfSection.set(node.code ?? node.label, {
      code: part.code ?? part.label,
      label: part.label,
    });
  }

  // Every office with its area (one list, for both trees).
  const offices = budget.areas.flatMap((area) =>
    area.offices.map((office) => ({ office, area: area.name })),
  );
  const colorOf = (area: string) =>
    area === otherAreaName ? otherAreaColor : (priorityArea(area)?.color ?? otherAreaColor);
  /** The area with the most money among offices (colour of a group). */
  const mainArea = (list: { office: BudgetOffice; area: string }[]) => {
    const sums = new Map<string, number>();
    for (const { office, area } of list)
      sums.set(area, (sums.get(area) ?? 0) + office.amount);
    return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0] ?? otherAreaName;
  };

  const lineNodes = (
    office: BudgetOffice,
    area: string,
    officePath: string[],
    sectionCode: string,
  ): ZNode[] => {
    const keys = uniqueKeys(
      office.lines,
      (line) =>
        line.kind === "remainder"
          ? "other"
          : line.kind === "subprogramme" && line.number
            ? line.number
            : lastSegment(line.id ?? line.label),
      (line) => lastSegment(line.id ?? line.label),
    );
    return office.lines.map((line, index) => {
      const key = keys[index];
      const sp =
        line.kind === "subprogramme"
          ? [line.id, ...line.aliases]
              .map((id) => (id ? programmeOf.get(id) : undefined))
              .find(Boolean)
          : undefined;
      void sectionCode;
      return {
        key,
        label: line.label,
        short:
          line.kind === "subprogramme" && line.number
            ? `SP ${line.number}`
            : line.kind === "remainder"
              ? "Other costs"
              : undefined,
        value: line.amount,
        color: colorOf(area),
        level:
          line.kind === "subprogramme"
            ? line.number
              ? `Subprogramme ${line.number}`
              : "Programme line"
            : line.kind === "mission"
              ? "Mission"
              : "Not in a subprogramme",
        data: {
          kind: "line",
          lineKind: line.kind,
          number: line.number,
          values: line.values,
          sources: line.sources,
          links: line.links,
          area,
          officeCode: office.code,
          officeName: office.label,
          ppbPath: [...officePath, key].join("/"),
          ...(sp ? { programme: sp } : {}),
        } satisfies PpbNodeData,
      };
    });
  };

  // ---------------------------------------- tree 1: budget structure
  const sections = Map.groupBy(offices, ({ office }) => office.section.code);
  const parts = Map.groupBy([...sections.keys()], (code) => {
    const part = partOfSection.get(code);
    if (!part) throw new Error(`Section ${code} has no part`);
    return part.code;
  });
  /** `?at=` path of each office (by office id), for the home tree. */
  const officePaths = new Map<string, string[]>();
  const structure: ZNode = {
    key: "",
    label: "Programme budget",
    value: 0,
    children: [...parts].map(([partCode, sectionCodes]) => {
      const part = partOfSection.get(sectionCodes[0])!;
      const sectionNodes = sectionCodes.map((code): ZNode => {
        const list = sections.get(code)!;
        const section = list[0].office.section;
        const sectionPath = [partCode, code];
        const area = mainArea(list);
        if (list.length === 1) {
          // One office: the section is the office (no extra level).
          const { office, area: officeArea } = list[0];
          officePaths.set(office.id, sectionPath);
          return {
            key: code,
            label: section.label,
            short: office.code ? `${code} · ${office.code}` : `Section ${code}`,
            value: office.amount,
            color: colorOf(officeArea),
            level: `Section ${code}`,
            ...special(code),
            children: lineNodes(office, officeArea, sectionPath, code),
            data: {
              kind: "office",
              values: office.values,
              sources: office.sources,
              links: office.links,
              area: officeArea,
              officeCode: office.code,
              officeName: office.label,
              section,
              part,
              ppbPath: sectionPath.join("/"),
              ...entityPage(office.code),
            } satisfies PpbNodeData,
          };
        }
        const keys = uniqueKeys(
          list,
          ({ office }) => (office.code ? slug(office.code) : lastSegment(office.id)),
          ({ office }) => lastSegment(office.id),
        );
        const children = list.map(({ office, area: officeArea }, index): ZNode => {
          const officePath = [...sectionPath, keys[index]];
          officePaths.set(office.id, officePath);
          return {
            key: keys[index],
            label: office.label,
            short: office.code ?? undefined,
            value: office.amount,
            color: colorOf(officeArea),
            level: "Office",
            ...special(code),
            children: lineNodes(office, officeArea, officePath, code),
            data: {
              kind: "office",
              values: office.values,
              sources: office.sources,
              links: office.links,
              area: officeArea,
              officeCode: office.code,
              officeName: office.label,
              section,
              part,
              ppbPath: officePath.join("/"),
              ...entityPage(office.code),
            } satisfies PpbNodeData,
          };
        });
        return {
          key: code,
          label: section.label,
          short: `Section ${code}`,
          value: children.reduce((sum, node) => sum + node.value, 0),
          color: colorOf(area),
          level: `Section ${code}`,
          ...special(code),
          children,
          data: {
            kind: "section",
            area,
            section,
            part,
            ppbPath: sectionPath.join("/"),
          } satisfies PpbNodeData,
        };
      });
      const partArea = mainArea(
        sectionCodes.flatMap((code) => sections.get(code)!),
      );
      const partSpecial = sectionCodes.every((code) => SPECIAL_SECTIONS[code]?.kind === "offset")
        ? special(sectionCodes[0])
        : {};
      return {
        key: partCode,
        ...partSpecial,
        label: part.label,
        short: `Part ${partCode}`,
        value: sectionNodes.reduce((sum, node) => sum + node.value, 0),
        color: colorOf(partArea),
        level: `Part ${partCode}`,
        children: sectionNodes,
        data: {
          kind: "part",
          area: partArea,
          part,
          ppbPath: partCode,
        } satisfies PpbNodeData,
      };
    }),
  };
  structure.value = structure.children!.reduce(
    (sum, node) => sum + node.value,
    0,
  );

  // ---------------------------------------- tree 2: priority areas
  const byArea: ZNode = {
    key: "",
    label: "Priority areas",
    value: 0,
    children: budget.areas.map((area) => {
      const keys = uniqueKeys(
        area.offices,
        (office) =>
          `${office.section.code}-${office.code ? slug(office.code) : lastSegment(office.id)}`,
        (office) => `${office.section.code}-${lastSegment(office.id)}`,
      );
      return {
        key: areaSlug(area.name) || slug(area.name),
        label: area.name,
        short: area.shortName,
        value: area.amount,
        color: area.color,
        level: "Priority area",
        data: { kind: "area", area: area.name } satisfies PpbNodeData,
        children: area.offices.map((office, index) => {
          const officePath = officePaths.get(office.id);
          if (!officePath)
            throw new Error(`Office ${office.id} is not in the structure tree`);
          const lines = lineNodes(
            office,
            area.name,
            officePath,
            office.section.code,
          );
          return {
            key: keys[index],
            label: office.label,
            short: office.code ?? undefined,
            value: office.amount,
            color: area.color,
            level: `Office · section ${office.section.code}`,
            ...special(office.section.code),
            children: lines,
            data: {
              kind: "office",
              values: office.values,
              sources: office.sources,
              links: office.links,
              area: area.name,
              officeCode: office.code,
              officeName: office.label,
              section: office.section,
              part: partOfSection.get(office.section.code),
              ppbPath: officePath.join("/"),
              ...entityPage(office.code),
              ...(SPECIAL_SECTIONS[office.section.code]
                ? { special: SPECIAL_SECTIONS[office.section.code].kind }
                : {}),
            } satisfies PpbNodeData,
          };
        }),
      };
    }),
  };
  byArea.value = byArea.children!.reduce((sum, node) => sum + node.value, 0);

  const separate = Object.entries(SPECIAL_SECTIONS)
    .filter(([, item]) => item.kind === "separate")
    .map(([code]) => {
      const list = sections.get(code);
      if (!list) throw new Error(`Section ${code} is not in the programme budget`);
      return {
        section: code,
        label: list[0].office.section.label,
        code: list.map(({ office }) => office.code).filter(Boolean).join(", "),
        amount: list.reduce((sum, { office }) => sum + office.amount, 0),
      };
    });

  return {
    year: budget.year,
    edition: budget.edition,
    /** Sections 25 and 26 (UNHCR, UNRWA): in the total, separately
     * administered. */
    separate,
    document: budget.document,
    /** The printed total of the source (may differ from the sum of the
     * offices by `gap`). */
    printedTotal: budget.total,
    gap: budget.gap,
    funding: budget.funding,
    structure,
    byArea,
    file: `budget-ppb-expenditure-${budget.year}.json`,
  };
}

export type PpbZoomData = ReturnType<typeof ppbZoomData>;
