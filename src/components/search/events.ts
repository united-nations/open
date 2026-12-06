/** Opens the one OmniSearch dialog (mounted in the site header). */
export const OPEN_SEARCH_EVENT = "omni-search:open";

/**
 * The last open request that no dialog took yet. OmniSearch is its own
 * chunk; a click before it mounts waits here, and the dialog opens on
 * mount.
 */
let pending: { query: string } | null = null;

export function openOmniSearch(query = ""): void {
  pending = { query };
  window.dispatchEvent(
    new CustomEvent<{ query: string }>(OPEN_SEARCH_EVENT, {
      detail: { query },
    }),
  );
}

/** Takes the waiting open request, if any (the dialog calls this). */
export function takeOpenRequest(): { query: string } | null {
  const request = pending;
  pending = null;
  return request;
}
