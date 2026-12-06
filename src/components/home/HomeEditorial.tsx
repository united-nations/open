import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HomeChartCards } from "@/components/HomeChartCards";
import { CebMethodologyLink } from "@/components/Methodology";
import { HomeSearchField } from "@/components/search/SearchTriggers";
import { VersionLinks } from "@/components/versions/VersionSwitch";
import { isRouteEnabled } from "@/lib/navigation";
import type { PublicFaqId } from "@/lib/noteIds";
import { getFaq } from "@/lib/notes/public";
import { cn } from "@/lib/utils";
import { homeSections } from "./HomeCurrent";
import { HeadlineFigure, TwoTotalsNote, figureSpecs } from "./HomeFigures";
import type { HomeData } from "./home-data";
import styles from "./home.module.css";

/** Six common questions, each answered on the central FAQ page. */
const QUESTIONS: readonly PublicFaqId[] = [
  "system-vs-secretariat",
  "total-un-cost",
  "who-pays-not-paid",
  "programme-vs-regular-budget",
  "extrabudgetary-four-figures",
  "find-organization",
];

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
 * added); two ways in; search; the small charts of the data pages; six
 * common questions. No stories in round 1.
 */
export function HomeEditorial({ data }: { data: HomeData }) {
  const [system, secretariat] = figureSpecs(data);
  const cards = homeSections().flatMap((section) =>
    section.links.map((link) => ({ ...link, scope: section.title })),
  );
  const showFaq = isRouteEnabled("/about/faq");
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
          <p className={styles.eyebrow}>United Nations · Transparency Portal</p>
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
          <div className="mt-6">
            <HomeChartCards links={cards} layout="related" />
          </div>
        </section>

        {showFaq && (
          <section
            aria-labelledby="home-questions"
            className={cn(styles.band, "mt-16 px-5 py-8 sm:mt-20 sm:px-10")}
          >
            <h2 id="home-questions" className={styles.section}>
              Start with<span className={styles.light}> a question</span>
            </h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {QUESTIONS.map((id) => (
                <li key={id}>
                  <Link
                    href={`/about/faq/#faq-${id}`}
                    className={styles.question}
                  >
                    <span className="text-base leading-snug font-semibold [text-wrap:pretty]">
                      {getFaq(id).question}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm text-un-blue-text">
                      Answer <ArrowRight aria-hidden className="size-3.5" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <CebMethodologyLink showDisclaimer={false} />
    </>
  );
}
