import { ArrowRight, BookOpen, MessageCircleQuestion } from "lucide-react";
import Link from "next/link";
import { isRouteEnabled } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** The About tab that lists every question, grouped by topic. */
export const ABOUT_QUESTIONS_HREF = "/about/faq/";

const CTA_CLASS =
  "group inline-flex items-center gap-2.5 rounded-md border border-un-blue/30 bg-un-blue/5 px-4 py-2.5 text-sm font-medium text-un-blue-dark transition-colors hover:border-un-blue-dark hover:bg-un-blue-dark hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue";

/**
 * The two calls to action after a list of questions, in this order: all
 * questions and answers, then sources and methodology. The same pair on the
 * home page and in each page footer.
 */
export function MoreAboutLinks({
  methodologyHref = "/about/",
  className,
}: {
  methodologyHref?: string;
  className?: string;
}) {
  const showQuestions = isRouteEnabled("/about/faq");
  return (
    <p className={cn("flex flex-wrap gap-3", className)}>
      {showQuestions && (
        <Link href={ABOUT_QUESTIONS_HREF} className={CTA_CLASS}>
          <MessageCircleQuestion className="size-4 shrink-0" aria-hidden />
          Explore all questions and answers
          <ArrowRight
            className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      )}
      <Link href={methodologyHref} className={CTA_CLASS} data-methodology-link>
        <BookOpen className="size-4 shrink-0" aria-hidden />
        Read the sources and methodology
        <ArrowRight
          className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </p>
  );
}
