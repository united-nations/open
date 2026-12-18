/**
 * Omni search: the record format of public/data/search-index.json and a
 * pure matcher. scripts/build-search-index.mjs writes the index; the
 * OmniSearch dialog loads it on first open.
 *
 * Search finds Member States, organizations, entities, budget lines, funds
 * and pages. It does not search documents.
 */
import { targetRoute, type DrawerKind, type LinkTarget } from "../deepLinks";

export const SEARCH_TYPES = {
  memberState: "Member States",
  organization: "UN System organizations",
  secretariatEntity: "Secretariat entities",
  budget: "Programme budget",
  peacekeepingMission: "Peacekeeping missions",
  trustFund: "Trust funds",
  pooledFund: "Pooled funds",
  goal: "Sustainable Development Goals",
  function: "Functions",
  contributor: "Other contributors",
  country: "Other countries and areas",
  group: "Chart groups",
  page: "Pages",
  question: "Questions",
} as const;

export type SearchType = keyof typeof SEARCH_TYPES;
export const SEARCH_TYPE_ORDER = Object.keys(SEARCH_TYPES) as SearchType[];

/**
 * A target in the index: [drawer, value, years] or [drawer, value, years,
 * label], or ["page", path, label]. `years` are the calendar years with
 * data, compact ("2011-2025", "2019,2021-2025"); `label` names the data
 * when the drawer label does not fit the record (e.g. an entity's own
 * contributions).
 */
export type IndexTarget =
  | [drawer: DrawerKind, value: string, years: string]
  | [drawer: DrawerKind, value: string, years: string, label: string]
  | [page: "page", path: string, label: string];

/** "2011-2025" or "2019,2021-2025" for a set of years. */
export function compactYears(years: Iterable<number>): string {
  const sorted = [...new Set(years)].sort((a, b) => a - b);
  if (!sorted.length) throw new Error("compactYears: no years");
  const parts: string[] = [];
  let start = sorted[0];
  for (let index = 1; index <= sorted.length; index += 1) {
    const previous = sorted[index - 1];
    if (sorted[index] === previous + 1) continue;
    parts.push(start === previous ? String(start) : `${start}-${previous}`);
    start = sorted[index];
  }
  return parts.join(",");
}

/** The years of a compactYears string. */
export function expandYears(text: string): number[] {
  return text.split(",").flatMap((part) => {
    const [from, to = from] = part.split("-").map(Number);
    if (!Number.isInteger(from) || !Number.isInteger(to) || to < from)
      throw new Error(`expandYears: ${text}`);
    return Array.from({ length: to - from + 1 }, (_, index) => from + index);
  });
}

/** The calendar years of a target; undefined for a page. */
export function targetYears(target: IndexTarget): number[] | undefined {
  return target[0] === "page" ? undefined : expandYears(target[2]);
}

export interface SearchRecord {
  id: string;
  type: SearchType;
  label: string;
  /** Acronym, ISO code or section number, shown next to the label. */
  code?: string;
  aliases?: string[];
  /**
   * Names that match only when typed in full, e.g. the initials of a fund
   * ("CRAF"): as a prefix they would match too much.
   */
  exactAliases?: string[];
  /** One line under the label, e.g. "Section 24 · Human rights". */
  context?: string;
  /** First = default target. */
  targets: IndexTarget[];
}

export interface SearchIndex {
  /** Build inputs (dataset and default year), for the freshness check. */
  inputs: Record<string, string>;
  records: SearchRecord[];
}

export function toLinkTarget(target: IndexTarget): LinkTarget {
  if (target[0] === "page") {
    const [pathAndQuery, anchor] = target[1].split("#");
    const [path, query] = pathAndQuery.split("?");
    return {
      page: path,
      ...(query ? { query } : {}),
      ...(anchor ? { anchor } : {}),
    };
  }
  const [drawer, value] = target;
  return { drawer, value };
}

/** The checks of one build profile (src/lib/featureFlags, navigation). */
export interface TargetGates {
  route: (path: string) => boolean;
  /** The drawer kind and its value (a trust fund id can need a feature). */
  drawer: (drawer: string, value: string) => boolean;
  note: (id: string) => boolean;
}

/**
 * True if the profile shows the target: its page route is enabled, its
 * drawer kind is enabled (staff drawers are extended-only), and a FAQ answer
 * (`/about/faq#faq-<id>`) is enabled. The browser and the export check use
 * this one rule.
 */
export function isTargetEnabled(
  target: IndexTarget,
  route: string,
  gates: TargetGates,
): boolean {
  if (!gates.route(route)) return false;
  if (target[0] !== "page") return gates.drawer(target[0], target[1]);
  const faq = target[1].match(/#faq-(.+)$/)?.[1];
  return faq === undefined || gates.note(faq);
}

/** The records with only the targets the profile shows; records without one go. */
export function enabledRecords(
  records: readonly SearchRecord[],
  gates: TargetGates,
): SearchRecord[] {
  const out: SearchRecord[] = [];
  for (const record of records) {
    const targets = record.targets.filter((target) =>
      isTargetEnabled(target, targetRoute(toLinkTarget(target)), gates),
    );
    if (targets.length) out.push({ ...record, targets });
  }
  return out;
}

/** Lower case, no diacritics, punctuation as spaces, single spaces. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/['’`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const SCORE = {
  exactCode: 1000,
  exact: 900,
  exactAlias: 800,
  prefix: 700,
  wordStart: 500,
  substring: 300,
} as const;

/** Inside-word matches only from this query length. */
export const SUBSTRING_MIN = 3;

/** A question never outranks a prefix match of a real item. */
export const QUESTION_MAX = SCORE.prefix - 1;

export interface PreparedRecord {
  record: SearchRecord;
  code: string;
  names: string[];
  words: string[][];
  exact: string[];
}

export function prepare(records: readonly SearchRecord[]): PreparedRecord[] {
  return records.map((record) => {
    const names = [record.label, ...(record.aliases ?? [])]
      .map(fold)
      .filter(Boolean);
    return {
      record,
      code: record.code ? fold(record.code) : "",
      names,
      words: names.map((name) => name.split(" ")),
      exact: (record.exactAliases ?? []).map(fold).filter(Boolean),
    };
  });
}

/** Score of one record for a folded, non-empty query; 0 = no match. */
export function scoreRecord(item: PreparedRecord, query: string): number {
  if (item.code && item.code === query) return SCORE.exactCode;
  let best = 0;
  const tokens = query.split(" ");
  item.names.forEach((name, index) => {
    if (name === query) best = Math.max(best, SCORE.exact);
    else if (name.startsWith(query)) best = Math.max(best, SCORE.prefix);
    else if (
      tokens.every((token) =>
        item.words[index].some((word) => word.startsWith(token)),
      )
    )
      best = Math.max(best, SCORE.wordStart);
    else if (query.length >= SUBSTRING_MIN && name.includes(query))
      best = Math.max(best, SCORE.substring);
  });
  if (item.exact.includes(query)) best = Math.max(best, SCORE.exactAlias);
  if (!best && item.code.startsWith(query)) best = SCORE.prefix;
  return item.record.type === "question" ? Math.min(best, QUESTION_MAX) : best;
}

export interface SearchGroup {
  type: SearchType;
  title: string;
  total: number;
  records: SearchRecord[];
}

/**
 * Results grouped by type in SEARCH_TYPE_ORDER; groups in order of their
 * best hit. Within a group: score, then shorter label, then label.
 */
export function search(
  prepared: readonly PreparedRecord[],
  rawQuery: string,
): SearchGroup[] {
  const query = fold(rawQuery);
  if (!query) return [];
  const hits = prepared
    .map((item) => ({ item, score: scoreRecord(item, query) }))
    .filter((hit) => hit.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.item.record.label.length - b.item.record.label.length ||
        a.item.record.label.localeCompare(b.item.record.label, "en"),
    );
  const groups = new Map<
    SearchType,
    { best: number; records: SearchRecord[] }
  >();
  for (const { item, score } of hits) {
    const group = groups.get(item.record.type);
    if (group) group.records.push(item.record);
    else groups.set(item.record.type, { best: score, records: [item.record] });
  }
  return [...groups.entries()]
    .sort(
      ([typeA, a], [typeB, b]) =>
        b.best - a.best ||
        SEARCH_TYPE_ORDER.indexOf(typeA) - SEARCH_TYPE_ORDER.indexOf(typeB),
    )
    .map(([type, group]) => ({
      type,
      title: SEARCH_TYPES[type],
      total: group.records.length,
      records: group.records,
    }));
}
