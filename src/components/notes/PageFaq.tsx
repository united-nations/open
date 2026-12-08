import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { FaqItem } from "@/components/notes/FaqItem";
import { MoreAboutLinks } from "@/components/notes/MoreAboutLinks";
import { isNoteEnabled } from "@/lib/featureFlags";
import type { PublicFaqId } from "@/lib/noteIds";
import { getFaq } from "@/lib/notes/public";

export { ABOUT_QUESTIONS_HREF } from "@/components/notes/MoreAboutLinks";

/**
 * The page footer. Three parts, in this order:
 *
 * 1. "Questions about this page": the questions from content/pages.ts that
 *    relate to this page only (none, if no question relates). General
 *    questions are only on About.
 * 2. Two calls to action: all questions and answers, then the page's
 *    sources and methodology on About.
 * 3. `notice`: the sources line and the disclaimer sentence, in a box at
 *    the very bottom of the page, below Related pages.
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
  // Gated questions (e.g. staff) are absent where their feature is off.
  const shown = ids.filter(isNoteEnabled);
  return (
    <>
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
        <MoreAboutLinks
          methodologyHref={methodologyHref}
          className={shown.length > 0 ? "mt-6" : undefined}
        />
      </PageBody>
      {notice && (
        // `order-last` puts the disclaimer below Related pages: the section
        // layouts (SectionChrome) lay out the page as one flex column.
        <PageBody className="order-last pt-0">
          <aside
            aria-label="Data disclaimer"
            className="max-w-3xl rounded-lg border border-border bg-muted/30 px-4 py-3"
          >
            {notice}
          </aside>
        </PageBody>
      )}
    </>
  );
}
