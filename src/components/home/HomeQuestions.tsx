import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ABOUT_QUESTIONS_HREF } from "@/components/notes/PageFaq";
import { isNoteEnabled } from "@/lib/featureFlags";
import { isRouteEnabled } from "@/lib/navigation";
import { getFaq } from "@/lib/notes/public";
import { PAGES } from "../../../content/pages";
import { HomeSectionHeading } from "./HomeSectionHeading";

/**
 * The home questions (content/pages.ts `home`) as plain links to their
 * answers on the Questions and answers tab. No answers open here.
 */
export function HomeQuestions() {
  if (!isRouteEnabled("/about/faq")) return null;
  const questions = PAGES.home.faq.filter(isNoteEnabled).map(getFaq);
  return (
    <section aria-labelledby="home-questions" className="mt-16">
      <HomeSectionHeading id="home-questions">
        Common questions
      </HomeSectionHeading>
      <ul className="mt-4 max-w-3xl divide-y divide-gray-200">
        {questions.map((faq) => (
          <li key={faq.id}>
            <Link
              href={`/about/faq/#faq-${faq.id}`}
              className="group flex items-center justify-between gap-3 py-2.5 text-[0.9375rem] text-gray-800 hover:text-un-blue-dark"
            >
              <span className="group-hover:underline group-hover:underline-offset-4">
                {faq.question}
              </span>
              <ArrowRight
                aria-hidden
                className="size-4 shrink-0 text-gray-400 group-hover:text-un-blue-dark"
              />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <Link
          href={ABOUT_QUESTIONS_HREF}
          className="font-medium text-un-blue-dark underline underline-offset-2"
        >
          All questions and answers
        </Link>
        <Link
          href="/about/"
          className="font-medium text-un-blue-dark underline underline-offset-2"
        >
          Sources and methodology
        </Link>
      </p>
    </section>
  );
}
