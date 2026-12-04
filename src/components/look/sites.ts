import { SISTER_SITES } from "@/lib/sister-sites";

/* The three sister sites, with one set of names and one order everywhere
 * (home, "Across the sites" facets, panels): Mandates, Resources, Results,
 * as the visitor's three questions. `facet` is the facet label; `name` the
 * full site name; `short` the name in running text. Keep in step with
 * Results (src/lib/related-resources.ts) and the Mandate Registry. */
export const sisterSites = [
  {
    id: "mandates",
    facet: "Mandates",
    name: "UN Mandate Registry",
    short: "Mandate Registry",
    question: "What is the UN asked to do, and by whom?",
    text: "The resolutions and decisions behind each programme of the Secretariat.",
    href: `${SISTER_SITES.mandates}/`,
  },
  {
    id: "open",
    facet: "Resources",
    name: "UN Transparency Portal",
    short: "Open UN",
    question: "What resources does it have, and where do they go?",
    text: "Revenue, expenditure and staff of the UN System and the budgets of the Secretariat.",
    /** This site. */
    href: null,
  },
  {
    id: "results",
    facet: "Results",
    name: "UN Results",
    short: "UN Results",
    question: "What does it do, and what does it achieve?",
    text: "The results and deliverables of each programme, year by year.",
    href: `${SISTER_SITES.results}/`,
  },
] as const;

export type SisterSiteId = (typeof sisterSites)[number]["id"];

export function sisterSite(id: SisterSiteId) {
  return sisterSites.find((site) => site.id === id)!;
}
