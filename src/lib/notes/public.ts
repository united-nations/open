/**
 * Public notes for the FAQ page and the page FAQ blocks. Reads only the
 * generated public bundle; internal notes are never in it.
 */
import type { EmbedId } from "../../../content/embeds";
import { FAQ_GROUP_TITLES } from "../../../content/pages";
import { isNoteEnabled } from "@/lib/featureFlags";
import type { PublicFaqId, PublicNoteId } from "@/lib/noteIds";
import bundle from "./generated/notes.json";

export type FaqGroup = keyof typeof FAQ_GROUP_TITLES;

export interface PublicNote {
  id: PublicNoteId;
  kind: "faq" | "limitation" | "definition" | "method" | "disclaimer";
  question?: string;
  term?: string;
  group?: FaqGroup;
  rank?: number;
  aliases: string[];
  short: string;
  /** Rendered Markdown: the answer of a FAQ, the long text of other notes. */
  html: string;
  /** Rendered Markdown after `<!-- more -->`. */
  moreHtml: string;
  sources: { label: string; url: string; page?: number }[];
  see: { label: string; href: string }[];
  embed?: EmbedId;
  datasets: string[];
  charts: string[];
}

export interface PublicFaq extends PublicNote {
  id: PublicFaqId;
  kind: "faq";
  question: string;
  group: FaqGroup;
  rank: number;
}

const NOTES = bundle as Record<string, PublicNote>;

export function getNote(id: PublicNoteId): PublicNote {
  const note = NOTES[id];
  if (!note) throw new Error(`Unknown public note: ${id}. Run pnpm notes.`);
  return note;
}

export function getFaq(id: PublicFaqId): PublicFaq {
  const note = getNote(id);
  if (note.kind !== "faq") throw new Error(`Note ${id} is not a FAQ`);
  return note as PublicFaq;
}

/** All public FAQs by central-FAQ group, each group in rank order. */
export function faqGroups(): {
  id: FaqGroup;
  title: string;
  faqs: PublicFaq[];
}[] {
  const faqs = Object.values(NOTES).filter(
    (note): note is PublicFaq => note.kind === "faq" && isNoteEnabled(note.id),
  );
  return (Object.keys(FAQ_GROUP_TITLES) as FaqGroup[]).map((group) => ({
    id: group,
    title: FAQ_GROUP_TITLES[group],
    faqs: faqs
      .filter((faq) => faq.group === group)
      .sort((a, b) => a.rank - b.rank),
  }));
}
