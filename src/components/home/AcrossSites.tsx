import { ArrowUpRight } from "lucide-react";
import { Eyebrow, SectionTitle } from "@/components/look";
import { SISTER_SITES } from "@/lib/sister-sites";
import styles from "@/components/look/home.module.css";

const sites = [
  {
    name: "UN Mandate Registry",
    question: "What is the UN asked to do, and by whom?",
    text: "The resolutions and decisions behind each programme of the Secretariat.",
    href: `${SISTER_SITES.mandates}/`,
  },
  {
    name: "UN Transparency Portal",
    question: "What resources does it have, and where do they go?",
    text: "Revenue, expenditure and staff of the UN System and the budgets of the Secretariat.",
    href: null,
  },
  {
    name: "UN Results",
    question: "What does it do, and what does it achieve?",
    text: "The results and deliverables of each programme, year by year.",
    href: `${SISTER_SITES.results}/`,
  },
] as const;

const host = (href: string) => new URL(href).hostname.replace(/^www\./, "");

/** The three sister sites: the same work of the UN seen three ways. They
 * meet at the programme level: a subprogramme has mandates, resources and
 * results. */
export function AcrossSites() {
  return (
    <section aria-labelledby="home-sites" className="mt-20 sm:mt-28">
      <Eyebrow>Across the sites</Eyebrow>
      <SectionTitle id="home-sites" className="mt-2" light=" three ways">
        The same work,
      </SectionTitle>
      <p className="mt-4 max-w-2xl text-[0.9375rem] leading-relaxed text-muted-foreground">
        Each programme of the Secretariat has its mandates, its resources and
        its results. The three sites link to each other at that level.
      </p>
      <ul className="mt-6 grid gap-3 md:grid-cols-3">
        {sites.map((site) => {
          const body = (
            <>
              <span className="flex items-start justify-between gap-3">
                <span className="text-[0.9375rem] leading-snug font-semibold">
                  {site.name}
                </span>
                {site.href && (
                  <ArrowUpRight aria-hidden className={styles.resourceArrow} />
                )}
              </span>
              <span className="mt-2 block text-lg leading-snug font-light">
                {site.question}
              </span>
              <span className="mt-2 block text-sm leading-snug text-muted-foreground">
                {site.text}
              </span>
              <span className="mt-auto pt-3 text-[0.8125rem] text-muted-foreground">
                {site.href ? host(site.href) : "You are here"}
              </span>
            </>
          );
          return (
            <li key={site.name} className="grid">
              {site.href ? (
                <a href={site.href} className={styles.resource}>
                  {body}
                </a>
              ) : (
                <div className={styles.resource} data-here="">
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
