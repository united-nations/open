/**
 * Server-safe part of the Sources overlay (a developer tool, not visitor
 * content). Server and client components mark an element with srcAttrs();
 * the overlay reads the attributes only when the URL has ?sources=1.
 *
 * Open UN keeps the reference copy (round-1 decision D9). Mandates, Results
 * and the system chart copy it until it moves into @un-eosg/ui.
 */

export type SrcKind = "quote" | "data" | "ai" | "repo" | "agent";

/** Same kinds, meanings and colours as Results and Mandates. */
export const SRC_KINDS: Record<
  SrcKind,
  { label: string; color: string; meaning: string }
> = {
  quote: {
    label: "Quote",
    color: "#1b7f3b",
    meaning: "Literal text from an official document",
  },
  data: {
    label: "Data",
    color: "#0b62c4",
    meaning: "A number or field from a dataset, computed by code",
  },
  ai: {
    label: "AI",
    color: "#b8135a",
    meaning: "AI-generated summary or classification",
  },
  repo: {
    label: "Repo",
    color: "#8a5a00",
    meaning: "Text that already existed in the repository",
  },
  agent: {
    label: "Draft",
    color: "#6b3fb5",
    meaning: "Text written by the agent for these drafts — check it",
  },
};

export const SOURCES_PARAM = "sources";

/** True only for an explicit ?sources=1. */
export function sourcesOn(search: string): boolean {
  return new URLSearchParams(search).get(SOURCES_PARAM) === "1";
}

/** Returns href with ?sources=1 set or removed; keeps all other keys. */
export function withSources(href: string, on: boolean): string {
  const url = new URL(href, "http://x");
  if (on) url.searchParams.set(SOURCES_PARAM, "1");
  else url.searchParams.delete(SOURCES_PARAM);
  return `${url.pathname}${url.search}${url.hash}`;
}

export type SrcAttrs = Record<`data-src-${string}`, string>;

/**
 * Attributes to spread on the element that shows a value or text.
 * `from`: document symbol and page, or dataset file and field.
 * `note`: how it was derived, if not obvious.
 */
export function srcAttrs(kind: SrcKind, from: string, note?: string): SrcAttrs {
  if (!from.trim()) throw new Error(`srcAttrs(${kind}): empty "from"`);
  return {
    "data-src-kind": kind,
    "data-src-from": from,
    ...(note ? { "data-src-note": note } : {}),
  };
}
