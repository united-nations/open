/** Hosts of the sister sites, in one place. Results stays on its draft host
 * until the redesign ships (production: https://results.un.org, which today
 * still serves the old Results dashboard); change it here at launch. The
 * Mandate Registry links go to production and use only parameters that
 * production supports today (no prototype-only parameters). */
export const SISTER_SITES = {
  mandates: "https://mandates.un.org",
  results: "https://results.un-two-zero.org",
} as const;

/** Results, filtered to one subprogramme (Results sentence filter `by`). */
export function resultsSubprogrammeUrl(entityId: string, programmeId: string) {
  return `${SISTER_SITES.results}/secretariat/results/?by=programme:${entityId}:${programmeId}`;
}

/** Results, filtered to one office. */
export function resultsEntityUrl(entityId: string) {
  return `${SISTER_SITES.results}/secretariat/results/?by=entity:${entityId}`;
}

/** Mandate Registry, its "Current" list filtered to one office: the
 * documents that the given budget version ("ppb2027") cites for it. Works on
 * production today (checked with the Registry's filter parameters). */
export function mandatesOfficeUrl(code: string, ppbVersion: string) {
  const params = new URLSearchParams({
    entity: code,
    cited: "1",
    ppb_version: ppbVersion,
    budget_document: "ppb",
    group: "0",
  });
  return `${SISTER_SITES.mandates}/secretariat?${params}`;
}

/** Mandate Registry, its "Current" list filtered to one budget location
 * (the query is built by scripts/prepare-sister-programmes.mjs). */
export function mandatesLocationUrl(query: string) {
  return `${SISTER_SITES.mandates}/secretariat?${query}`;
}

/** UN Results, its Organizations page with one organization open (CEB code,
 * results/src/components/system-orgs: `?org=`). */
export function resultsOrganizationUrl(code: string) {
  return `${SISTER_SITES.results}/system/organizations/?org=${encodeURIComponent(code)}`;
}

/** Mandate Registry, its UN System directory. Production has no link to
 * one organization yet, so every organization links to the directory. */
export const mandatesSystemDirectoryUrl = `${SISTER_SITES.mandates}/system/contacts`;
