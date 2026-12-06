/**
 * The small public index that client components (ChartAbout) import: short
 * texts and FAQ questions only, no long answers.
 */
import { FAQ_GROUP_TITLES } from "../../../content/pages";
import { isNoteEnabled } from "@/lib/featureFlags";
import type { PublicFaqId, PublicNoteId } from "@/lib/noteIds";
import shorts from "./generated/shorts.json";

interface NoteShort {
  kind: string;
  short: string;
  question?: string;
  group?: string;
  rank?: number;
  charts: string[];
}

const SHORTS = shorts as Record<string, NoteShort>;
const GROUP_ORDER = Object.keys(FAQ_GROUP_TITLES);

export function noteShort(id: PublicNoteId): string {
  const note = SHORTS[id];
  if (!note) throw new Error(`Unknown public note: ${id}. Run pnpm notes.`);
  return note.short;
}

/** FAQs that name this chart in their `charts:` field, most important first. */
export function chartQuestions(
  chart: string,
  limit = 3,
): { id: PublicFaqId; question: string }[] {
  return Object.entries(SHORTS)
    .filter(
      ([id, note]) =>
        note.kind === "faq" && note.charts.includes(chart) && isNoteEnabled(id),
    )
    .sort(
      ([, a], [, b]) =>
        GROUP_ORDER.indexOf(a.group!) - GROUP_ORDER.indexOf(b.group!) ||
        a.rank! - b.rank!,
    )
    .map(([id, note]) => ({ id: id as PublicFaqId, question: note.question! }))
    .slice(0, limit);
}
