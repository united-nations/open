/**
 * The one query-key writer for the round-1 URL keys (`view`, `sources`,
 * `separate`, `year`; round-1 plan C8). It sets or removes one key and keeps
 * every other key and the hash.
 */
export function withQueryParam(
  href: string,
  key: string,
  value: string | null,
): string {
  const url = new URL(href, "http://x");
  if (value === null) url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  return `${url.pathname}${url.search}${url.hash}`;
}
