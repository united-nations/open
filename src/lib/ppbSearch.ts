/**
 * One search for both Programme budget views (Sections and Entities).
 *
 * The chart draws budget parts → sections → tiles. In the Sections view each
 * section is one tile; in the Entities view a section shows its owner, or one
 * tile per budget unit. The labels on the tiles differ between the views, so a
 * plain label match finds "UNHCR" only in the Entities view and "refugees"
 * only in the Sections view. This index matches both kinds of names in either
 * view, and counts what the other view would show, so the page can offer a
 * switch.
 *
 * Pure functions; the index is built from the same nodes the chart draws.
 */
import type { BudgetNode } from "@/types";
import type { PpbGrouping } from "@/lib/budgetGroupings";

/** The subgroup label both views give a section. */
export const ppbSectionLabel = (section: BudgetNode) =>
  `Section ${section.code ?? ""}: ${section.label}`;

/** The tile label the Entities view gives a budget unit. */
export const ppbUnitLeafLabel = (unit: BudgetNode) =>
  unit.entity?.acronym ?? unit.entity?.name ?? unit.label;

interface SectionEntry {
  /** Section label and code, owner and every unit/entity name in it. */
  text: string;
  /** Part label: a match on the part keeps every tile in it. */
  part: string;
  /** Entities-view tile label → its own names. */
  entities: Map<string, string>;
}

export type PpbSearchIndex = Map<string, SectionEntry>;

const lower = (parts: Array<string | null | undefined>) =>
  parts.filter(Boolean).join(" ").toLocaleLowerCase();

export function buildPpbSearchIndex(
  nodes: readonly BudgetNode[],
  partLabel: (part: BudgetNode) => string,
): PpbSearchIndex {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const children = new Map<string, BudgetNode[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const index: PpbSearchIndex = new Map();
  for (const section of nodes) {
    if (section.tier !== "section" || section.amount <= 0) continue;
    const part = section.parentId ? byId.get(section.parentId) : undefined;
    const units = (children.get(section.id) ?? []).filter(
      (node) => node.tier === "budget_unit" && node.amount > 0,
    );
    const entities = new Map<string, string>();
    if (section.entity?.relationship === "section_owner") {
      entities.set(
        section.entity.acronym ?? section.entity.name,
        lower([section.entity.acronym, section.entity.name]),
      );
    } else {
      for (const unit of units)
        entities.set(
          ppbUnitLeafLabel(unit),
          lower([
            unit.label,
            unit.code,
            unit.entity?.acronym,
            unit.entity?.name,
          ]),
        );
    }
    index.set(ppbSectionLabel(section), {
      text: lower([
        ppbSectionLabel(section),
        section.entity?.acronym,
        section.entity?.name,
        ...units.flatMap((unit) => [
          unit.label,
          unit.code,
          unit.entity?.acronym,
          unit.entity?.name,
        ]),
      ]),
      part: part ? lower([partLabel(part)]) : "",
      entities,
    });
  }
  return index;
}

/**
 * Does a tile match? Sections view: the section, its part, or any entity in
 * it. Entities view: the tile's own entity, its section, or its part.
 */
export function ppbTileMatches(
  index: PpbSearchIndex,
  grouping: PpbGrouping,
  leafLabel: string,
  subgroupLabel: string,
  rowLabel: string,
  query: string,
): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  if (
    `${leafLabel} ${subgroupLabel} ${rowLabel}`
      .toLocaleLowerCase()
      .includes(needle)
  )
    return true;
  const entry = index.get(subgroupLabel);
  if (!entry) return false;
  if (entry.part.includes(needle)) return true;
  if (grouping === "section") return entry.text.includes(needle);
  return entry.entities.get(leafLabel)?.includes(needle) ?? false;
}

/** How many tiles each view shows for a query. */
export function ppbMatchCounts(
  index: PpbSearchIndex,
  query: string,
): Record<PpbGrouping, number> {
  const needle = query.trim().toLocaleLowerCase();
  const counts: Record<PpbGrouping, number> = { section: 0, entity: 0 };
  if (!needle) return counts;
  for (const [label, entry] of index) {
    const wholeSection =
      entry.part.includes(needle) || label.toLocaleLowerCase().includes(needle);
    if (wholeSection || entry.text.includes(needle)) counts.section += 1;
    for (const [leaf, text] of entry.entities)
      if (
        wholeSection ||
        text.includes(needle) ||
        leaf.toLocaleLowerCase().includes(needle)
      )
        counts.entity += 1;
  }
  return counts;
}
