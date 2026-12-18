/**
 * Links from a programme-budget node to its mandates (mandates.un.org) and
 * its results (results.un.org), from the programme links of the proposed
 * programme budget 2027 (A/81/6) that results.un.org publishes.
 *
 * File: public/data/programme-links-2027.json
 * (scripts/prepare-programme-links.mjs). It is keyed by the node ids of
 * budget-ppb-expenditure-2025.json. Mandates and results have no year, so a
 * node of another year or stage gets the links of the same 2025 node: the
 * same id, else the same match key (section, budget unit, kind and code;
 * for a subprogramme also its name, because numbers change between years).
 * Mandate counts of different levels overlap; never add them up.
 */
import type { BudgetNode } from "@/types";

export const PROGRAMME_LINKS_FILE = "programme-links-2027.json";

export type ProgrammeLinkLevel = "section" | "office" | "subprogramme";

export interface ProgrammeLinkCount {
  count: number;
  href: string;
}

export interface ProgrammeLinkMandates extends ProgrammeLinkCount {
  /** The fascicle and scope, e.g. "Section 3 (Add.2): Political affairs". */
  label: string;
}

export interface ProgrammeLinkRow {
  level: ProgrammeLinkLevel;
  /** One scope per fascicle; counts of different scopes are not added up. */
  mandates: ProgrammeLinkMandates[];
  results: ProgrammeLinkCount;
}

export interface ProgrammeLinksFile {
  edition: number;
  document: string;
  about: string;
  source: { url: string; sha256: string };
  /** sha256 of this file without `contentSha256` (see programmeLinksContent). */
  contentSha256: string;
  rows: Record<string, ProgrammeLinkRow>;
  /** 2025 expenditure node id -> row key. */
  byNode: Record<string, string>;
  /** programmeLinkKey of a 2025 node -> row key; ambiguous keys are left out. */
  byKey: Record<string, string>;
  /** Upper-case entity code (office code or overview code) -> row key. */
  byEntityCode: Record<string, string>;
}

/** The text that contentSha256 is the hash of. */
export function programmeLinksContent(file: ProgrammeLinksFile): string {
  const { contentSha256: _hash, ...rest } = file;
  void _hash;
  return JSON.stringify(rest);
}

const ENTITY_VIEW_CLONE = "~entity-detail~";

/**
 * A subprogramme name for comparison: lower case, without accents, a
 * "Subprogramme N" prefix or punctuation.
 */
export function subprogrammeNameKey(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/^\s*sub-?programme\s+\d+\s*[.:\-–—]?\s*/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * The key that matches a node of any edition to the 2025 node: section code,
 * budget unit (entity acronym, else its id within the section), kind and
 * code, and for a subprogramme its name (subprogrammeNameKey): special
 * political missions and some entities number their subprogrammes again, so
 * the number alone can point to a different subprogramme. `ancestors` run from the parent up to the root. Null for nodes that
 * have no links (not a section, budget unit or subprogramme).
 */
export function programmeLinkKey(
  node: BudgetNode,
  ancestors: readonly BudgetNode[],
): string | null {
  const chain = [node, ...ancestors];
  const section = chain.find((item) => item.kind === "section");
  if (!section?.code) return null;
  if (node === section) return `section|${section.code}`;
  const unit = chain.find((item) => item.tier === "budget_unit");
  if (!unit) return null;
  const unitKey =
    unit.entity?.acronym ?? unit.id.slice(`${section.id}~`.length);
  if (!unit.id.startsWith(`${section.id}~`) && !unit.entity?.acronym)
    return null;
  if (node === unit) return `unit|${section.code}|${unitKey}`;
  if (node.kind === "subprogramme" && node.code) {
    const name = subprogrammeNameKey(node.label);
    if (!name) return null;
    return `subprogramme|${section.code}|${unitKey}|${node.code}|${name}`;
  }
  return null;
}

/** The ancestors of a node, from its parent up, in a list of nodes. */
export function budgetAncestors(
  node: BudgetNode,
  byId: ReadonlyMap<string, BudgetNode>,
): BudgetNode[] {
  const ancestors: BudgetNode[] = [];
  const seen = new Set([node.id]);
  let parent = node.parentId ? byId.get(node.parentId) : undefined;
  while (parent && !seen.has(parent.id)) {
    ancestors.push(parent);
    seen.add(parent.id);
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
  }
  return ancestors;
}

/** Whether a programme-budget node is of a level that has links. */
export function hasProgrammeLinkLevel(node: BudgetNode): boolean {
  return (
    node.tier === "section" ||
    node.tier === "budget_unit" ||
    node.kind === "subprogramme"
  );
}

/**
 * The links of a programme-budget node of any year or stage, or null when
 * it matches no 2025 node. The entity view of the page clones rows under
 * entity totals (`<total id>~entity-detail~<node id>`); a clone has the
 * links of its node, and an entity total those of its entity code.
 */
export function programmeLinksOf(
  links: ProgrammeLinksFile,
  node: BudgetNode,
  ancestors: readonly BudgetNode[],
): ProgrammeLinkRow | null {
  if (!hasProgrammeLinkLevel(node)) return null;
  const clone = node.id.lastIndexOf(ENTITY_VIEW_CLONE);
  const id =
    clone >= 0 ? node.id.slice(clone + ENTITY_VIEW_CLONE.length) : node.id;
  let rowKey: string | undefined = links.byNode[id];
  if (!rowKey && node.entity?.relationship === "entity_aggregate" && node.code)
    rowKey = links.byEntityCode[node.code.toUpperCase()];
  if (!rowKey && clone < 0) {
    const key = programmeLinkKey(node, ancestors);
    if (key) rowKey = links.byKey[key];
  }
  if (!rowKey) return null;
  const row = links.rows[rowKey];
  if (!row) throw new Error(`Programme links: no row ${rowKey}`);
  return row;
}

/** The links of a Secretariat overview entity, or null. */
export function entityProgrammeLinks(
  links: ProgrammeLinksFile,
  code: string,
): ProgrammeLinkRow | null {
  const rowKey = links.byEntityCode[code.toUpperCase()];
  if (!rowKey) return null;
  const row = links.rows[rowKey];
  if (!row) throw new Error(`Programme links: no row ${rowKey}`);
  return row;
}

/** The scope of a mandate label: the text before the colon, e.g. Section 3 (Add.2). */
export function mandateScopeLabel(label: string): string {
  const colon = label.indexOf(":");
  return colon > 0 ? label.slice(0, colon) : label;
}
