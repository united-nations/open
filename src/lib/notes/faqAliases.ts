/**
 * Old FAQ ids that links may still use, mapped to the question that now
 * answers them. `#faq-<old>` opens `#faq-<new>` (see FaqItem).
 */
export const FAQ_ALIASES: Readonly<Record<string, string>> = {
  // Merged into secretariat-three-totals in FAQ round 3.
  "chart-source-labels": "secretariat-three-totals",
  // Renamed in FAQ round 3.
  "overhead-and-staff": "functions-and-overhead",
};

/** The FAQ id that a `#faq-<id>` hash names, with old ids resolved. */
export function faqIdFromHash(hash: string): string | null {
  const match = /^#faq-(.+)$/.exec(hash);
  if (!match) return null;
  const id = decodeURIComponent(match[1]);
  return FAQ_ALIASES[id] ?? id;
}
