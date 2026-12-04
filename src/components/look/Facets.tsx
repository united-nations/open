import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import styles from "./look.module.css";
import { sisterSites, type SisterSiteId } from "./sites";

/** "Across the sites": the three facets of one office, subprogramme or
 * organization (Mandates, Resources, Results), always in this order, each
 * with the name of the site it opens. One style on every panel. A facet
 * with nothing to show passes `null` and is left out. */
export function Facets({
  facets,
  note,
  title = "Across the sites",
  id,
}: {
  facets: Partial<Record<SisterSiteId, ReactNode>>;
  note?: ReactNode;
  title?: string;
  id: string;
}) {
  const shown = sisterSites.filter((site) => facets[site.id] != null);
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className={styles.eyebrow}>
        {title}
      </h3>
      <dl className={styles.facets}>
        {shown.map((site) => (
          <div key={site.id}>
            <dt>{site.facet}</dt>
            <dd>
              {facets[site.id]}
              <span className={styles.facetSite}>{site.name}</span>
            </dd>
          </div>
        ))}
      </dl>
      {note && <p className={styles.facetNote}>{note}</p>}
    </section>
  );
}

/** A link to a sister site inside a facet. */
export function FacetLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a href={href} className={styles.facetLink}>
      {children}
      <ArrowUpRight aria-hidden />
    </a>
  );
}
