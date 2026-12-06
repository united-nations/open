import Link from "next/link";
import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { FaqItem } from "@/components/notes/FaqItem";
import { isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";
import type { PublicFaqId } from "@/lib/noteIds";
import { getFaq } from "@/lib/notes/public";

/**
 * "Questions about this data" at the bottom of a page: an explicit, ordered
 * list of three to five FAQ ids. `children` go below the questions (the
 * sources line, the disclaimer sentence and the method link).
 */
export function PageFaq({
  ids,
  children,
}: {
  ids: readonly PublicFaqId[];
  children?: ReactNode;
}) {
  return (
    <PageBody
      className="pt-0"
      aria-labelledby="page-faq-heading"
      data-page-references
      data-page-faq
    >
      <SectionHeading id="page-faq-heading">
        Questions about this data
      </SectionHeading>
      <div className="mt-3 max-w-3xl border-t border-gray-200">
        {ids.filter(isNoteEnabled).map((id) => (
          <FaqItem key={id} faq={getFaq(id)} />
        ))}
      </div>
      {isRouteEnabled("/about/faq") && (
        <Link
          href="/about/faq/"
          className="mt-3 inline-block text-sm font-medium text-un-blue-text underline underline-offset-2"
        >
          All questions
        </Link>
      )}
      {children}
    </PageBody>
  );
}
