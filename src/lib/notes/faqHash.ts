/** The FAQ id that a `#faq-<id>` hash names, or null. */
export function faqIdFromHash(hash: string): string | null {
  const match = /^#faq-(.+)$/.exec(hash);
  return match ? decodeURIComponent(match[1]) : null;
}
