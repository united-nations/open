/**
 * Panel links with a Secretariat entity code that the site no longer uses.
 * The overview and trust funds named the resident coordinator system "DCO"
 * until 18 Dec 2026; the budget and the expense data name it RCS. Old links
 * (#secretariat-entity=DCO, trust-fund-entity:DCO) open the RCS panel.
 */
export function renamePanelHash(hash: string): string {
  return hash
    .replace(/^#secretariat-entity=DCO$/, "#secretariat-entity=RCS")
    .replace(
      /^(#trust-fund[a-z-]*=.*?trust-fund-entity(?::|%3A))DCO(?=$|:|%3A)/i,
      "$1RCS",
    );
}

/**
 * Inline script for the root layout: it renames the hash before the page
 * reads it (before hydration), without a new history entry.
 */
export const renamePanelHashScript = `(function(){var rename=${renamePanelHash.toString()};var next=rename(window.location.hash);if(next!==window.location.hash)history.replaceState(history.state,"",window.location.pathname+window.location.search+next);})();`;
