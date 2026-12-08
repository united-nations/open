import { SectionHeading } from "@/components/ContentHeading";
import { FaqItem } from "@/components/notes/FaqItem";
import { MoreAboutLinks } from "@/components/notes/MoreAboutLinks";
import { isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";
import { getFaq } from "@/lib/notes/public";
import { PAGES } from "../../../content/pages";

/**
 * The home questions (content/pages.ts `home`) as expanders, as in the page
 * footers. Two calls to action lead to all questions and to the methodology.
 */
export function HomeQuestions() {
  if (!isRouteEnabled("/about/faq")) return null;
  const ids = PAGES.home.faq.filter(isNoteEnabled);
  return (
    <section aria-labelledby="home-questions" className="mt-16">
      <SectionHeading id="home-questions">
        Questions about UN financing
      </SectionHeading>
      <div className="mt-3 max-w-3xl border-t border-gray-200">
        {ids.map((id) => (
          <FaqItem key={id} faq={getFaq(id)} />
        ))}
      </div>
      <MoreAboutLinks className="mt-6" />
    </section>
  );
}
