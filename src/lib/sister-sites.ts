/** Hosts of the sister sites, in one place. Results runs on its draft host
 * until the redesign ships (production: https://results.un.org, which today
 * still serves the old Results dashboard). The Mandate Registry links go to
 * production; its `?office=` panel exists only in the Mandates prototype so
 * far (production then shows the Secretariat start page). Change here at
 * launch. */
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

/** Mandate Registry, the office panel of the "By priority area" version. */
export function mandatesOfficeUrl(code: string) {
  return `${SISTER_SITES.mandates}/secretariat?office=${encodeURIComponent(code)}`;
}

/** Mandate Registry, its "Current" list filtered to one budget location
 * (the query is built by scripts/prepare-sister-programmes.mjs). */
export function mandatesLocationUrl(query: string) {
  return `${SISTER_SITES.mandates}/secretariat?${query}`;
}
