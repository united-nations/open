import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { CebMethodologyLink } from "@/components/Methodology";
import { HomeSearchField } from "@/components/search/SearchTriggers";
import { VersionLinks } from "@/components/versions/VersionSwitch";
import { isRouteEnabled } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { homeSections } from "./HomeCurrent";
import { HeadlineFigure, TwoTotalsNote, figureSpecs } from "./HomeFigures";
import type { HomeData } from "./home-data";
import styles from "./home.module.css";


function HomeEntry({
  href,
  title,
  text,
  primary = false,
}: {
  href: string;
  title: string;
  text: string;
  primary?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        className={styles.entry}
        data-primary={primary || undefined}
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] leading-snug font-semibold">
            {title}
          </span>
          <span
            className={cn(
              "block text-sm leading-snug [text-wrap:pretty]",
              primary ? "text-white/80" : "text-muted-foreground",
            )}
          >
            {text}
          </span>
        </span>
        <ArrowRight aria-hidden />
      </Link>
    </li>
  );
}

/**
 * Option D (`?view=editorial`): the editorial home in the family look of
 * UN Results. Eyebrow and display title; two sourced figures (never
 * added); two ways in; search; the small charts of the data pages in two
 * separate groups, UN System and UN Secretariat; one small link to the
 * questions and answers on About. No stories in round 1.
 */
export function HomeEditorial({ data }: { data: HomeData }) {
  const [system, secretariat] = figureSpecs(data);
  const sections = homeSections();
  const showFaq = isRouteEnabled("/about");
  return (
    <>
      <div
        className={cn(
          styles.scope,
          "mx-auto max-w-6xl px-6 pt-8 pb-16 md:px-12 lg:px-16",
        )}
      >
        <VersionLinks className="mb-8" />
        <section aria-labelledby="home-title">
          <p className={styles.eyebrow}>United Nations · Open UN</p>
          <h1 id="home-title" className={cn(styles.display, "mt-4 max-w-4xl")}>
            <strong>Where the UN’s money comes from,</strong> and where it goes
          </h1>
          <div className="mt-8 grid gap-10 lg:mt-12 lg:grid-cols-12 lg:gap-x-12">
            <div className="lg:col-span-5">
              <p className={cn(styles.lead, "max-w-xl")}>
                Revenue and expenditure of the organizations of the UN System,
                and the budgets of the UN Secretariat, year by year, from the
                official reports.
              </p>
              <HomeSearchField className="mt-6" />
            </div>
            <div className="lg:col-span-7">
              <dl className="grid gap-6 border-t pt-5 sm:grid-cols-2">
                {[system, secretariat].map((spec) => (
                  <HeadlineFigure
                    key={spec.key}
                    spec={spec}
                    numberClassName={styles.figure}
                    labelClassName={styles.figureLabel}
                  />
                ))}
              </dl>
              <TwoTotalsNote className="mt-4" />
              <ul className="mt-6 grid gap-2 sm:grid-cols-2">
                <HomeEntry
                  primary
                  href="/system/"
                  title="Explore the UN System"
                  text="Organizations, contributors, locations and Goals"
                />
                <HomeEntry
                  href="/secretariat/"
                  title="Explore the UN Secretariat"
                  text="Expenditure, budgets and trust funds"
                />
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="home-data" className="mt-16 sm:mt-20">
          <h2 id="home-data" className={styles.section}>
            Explore<span className={styles.light}> the data</span>
          </h2>
          <div className="mt-8 space-y-12">
            {sections.map((section) => (
              <section
                key={section.href}
                aria-labelledby={`home-data-${section.href.slice(1)}`}
              >
                <h3
                  id={`home-data-${section.href.slice(1)}`}
                  className="text-xl font-semibold text-gray-900"
                >
                  <Link href={section.href} className="hover:underline">
                    {section.title}
                  </Link>
                </h3>
                <p className="mt-1 mb-4 max-w-3xl text-sm leading-6 text-gray-700">
                  {section.description}
                </p>
                <HomeChartCards links={section.links} layout="related" />
              </section>
            ))}
          </div>
        </section>

        {showFaq && (
          <p className="mt-12 text-sm text-gray-700">
            <Link
              href="/about/#questions"
              className="inline-flex items-center gap-1 font-medium text-un-blue-text underline underline-offset-2"
            >
              Questions and answers about the figures
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
          </p>
        )}
      </div>
      <CebMethodologyLink showDisclaimer={false} />
    </>
  );
}
