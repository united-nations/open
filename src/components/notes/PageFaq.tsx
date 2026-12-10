import type { ReactNode } from "react";
import { SectionHeading } from "@/components/ContentHeading";
import { PageBody } from "@/components/PageBody";
import { FaqItem } from "@/components/notes/FaqItem";
import { MoreAboutLinks } from "@/components/notes/MoreAboutLinks";
import { isNoteEnabled } from "@/lib/featureFlags";
import type { PublicFaqId } from "@/lib/noteIds";
import { getFaq } from "@/lib/notes/public";

export { ABOUT_QUESTIONS_HREF } from "@/components/notes/MoreAboutLinks";

export function PageFaq({
  ids,
  notice,
  methodologyHref,
}: {
  ids: readonly PublicFaqId[];
  notice: ReactNode;
  methodologyHref: string;
}) {
  // Gated questions (e.g. staff) are absent where their feature is off.
  const shown = ids.filter(isNoteEnabled);
  return (
    <>
      <PageBody className="pt-0" aria-labelledby="about-the-data">
        <SectionHeading id="about-the-data">About the data</SectionHeading>
        <div className="mt-3 max-w-3xl space-y-3 text-sm leading-relaxed text-gray-600">
          {notice}
        </div>
      </PageBody>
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
    </>
  );
}
