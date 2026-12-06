/** Opens the one OmniSearch dialog (mounted in the site header). */
export const OPEN_SEARCH_EVENT = "omni-search:open";

export function openOmniSearch(query = ""): void {
  window.dispatchEvent(
    new CustomEvent<{ query: string }>(OPEN_SEARCH_EVENT, {
      detail: { query },
    }),
  );
}
