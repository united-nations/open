import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { FaqItem } from "@/components/notes/FaqItem";
import { isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";
import type { PublicFaqId } from "@/lib/noteIds";
import { getFaq } from "@/lib/notes/public";

/** The About section that lists every question, grouped by topic. */
export const ABOUT_QUESTIONS_HREF = "/about/#questions";

const LINK_CLASS =
  "inline-flex items-center gap-1.5 text-sm font-medium text-un-blue-text underline underline-offset-2";

/**
 * The page footer. Three parts, in this order:
 *
 * 1. "Questions about this page": the questions from content/pages.ts that
 *    relate to this page only (none, if no question relates). General
 *    questions are only on About.
 * 2. `notice`: the sources line and the disclaimer sentence, in a box.
 * 3. One row of links: the page's methodology on About and all questions.
 */
export function PageFaq({
  ids,
  notice,
  methodologyHref,
}: {
  ids: readonly PublicFaqId[];
  notice?: ReactNode;
  methodologyHref: string;
}) {
  const showQuestions = isRouteEnabled("/about");
  // Gated questions (e.g. staff) are absent where their feature is off.
  const shown = ids.filter(isNoteEnabled);
  return (
    <PageBody
      className="pt-0"
      aria-labelledby={shown.length > 0 ? "page-faq-heading" : undefined}
      aria-label={shown.length > 0 ? undefined : "About the data"}
      data-page-references
      data-page-faq
    >
      {shown.length > 0 && (
        <>
          <SectionHeading id="page-faq-heading">
            Questions about this page
          </SectionHeading>
          <div className="mt-3 max-w-3xl border-t border-gray-200">
            {shown.map((id) => (
              <FaqItem key={id} faq={getFaq(id)} />
            ))}
          </div>
        </>
      )}
      {notice && (
        <aside
          aria-label="Data disclaimer"
          className="mt-6 max-w-3xl rounded-lg border border-border bg-muted/30 px-4 py-3"
        >
          {notice}
        </aside>
      )}
      <p className="mt-4 flex max-w-3xl flex-wrap gap-x-6 gap-y-2">
        <Link
          href={methodologyHref}
          className={LINK_CLASS}
          data-methodology-link
        >
          Sources and methodology
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
        {showQuestions && (
          <Link href={ABOUT_QUESTIONS_HREF} className={LINK_CLASS}>
            All questions and answers
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        )}
      </p>
    </PageBody>
  );
}
