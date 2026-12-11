import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  MessageCircleQuestion,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { isRouteEnabled } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** The About tab that lists every question, grouped by topic. */
export const ABOUT_QUESTIONS_HREF = "/about/faq/";

const CTA_CLASS =
  "group inline-flex items-center gap-2.5 rounded-md border border-un-blue/30 bg-un-blue/5 px-4 py-2.5 text-sm font-medium text-un-blue-dark transition-colors hover:border-un-blue-dark hover:bg-un-blue-dark hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-un-blue";

const ARROW_CLASS =
  "size-4 shrink-0 transition-transform group-hover:translate-x-0.5";

/** A call to action to the data owner's own site. Opens in a new tab. */
export function ExternalCta({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={CTA_CLASS}
      data-source-cta
    >
      {children}
      <ExternalLink className={ARROW_CLASS} aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** "Read the sources and methodology" as a call to action. */
export function MethodologyCta({ href = "/about/" }: { href?: string }) {
  return (
    <Link href={href} className={CTA_CLASS} data-methodology-link>
      <BookOpen className="size-4 shrink-0" aria-hidden />
      Read the sources and methodology
      <ArrowRight className={ARROW_CLASS} aria-hidden />
    </Link>
  );
}

/** "Explore all questions and answers" as a call to action. */
export function QuestionsCta() {
  if (!isRouteEnabled("/about/faq")) return null;
  return (
    <Link href={ABOUT_QUESTIONS_HREF} className={CTA_CLASS}>
      <MessageCircleQuestion className="size-4 shrink-0" aria-hidden />
      Explore all questions and answers
      <ArrowRight className={ARROW_CLASS} aria-hidden />
    </Link>
  );
}

/**
 * The two calls to action after the home page questions: all questions and
 * answers, then sources and methodology.
 */
export function MoreAboutLinks({ className }: { className?: string }) {
  return (
    <p className={cn("flex flex-wrap gap-3", className)}>
      <QuestionsCta />
      <MethodologyCta />
    </p>
  );
}
