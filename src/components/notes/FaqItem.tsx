"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EMBEDS } from "@/components/notes/embeds";
import { faqIdFromHash } from "@/lib/notes/faqHash";
import { isRouteEnabled } from "@/lib/navigation";
import type { PublicFaq } from "@/lib/notes/public";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Generated HTML has site paths without the base path. */
function withBasePath(html: string) {
  return BASE_PATH ? html.replaceAll('href="/', `href="${BASE_PATH}/`) : html;
}

export function faqAnchor(id: string) {
  return `faq-${id}`;
}

/**
 * One question: a heading with a disclosure button (WAI-ARIA disclosure
 * pattern). Closed by default; `#faq-<id>` in the URL opens it
 * and scrolls to it. The answer is in the static
 * HTML, also when closed (`hidden`).
 */
export function FaqItem({
  faq,
  headingLevel: Heading = "h3",
}: {
  faq: PublicFaq;
  headingLevel?: "h3" | "h4";
}) {
  const anchor = faqAnchor(faq.id);
  const panelId = `${anchor}-answer`;
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const openOnHash = () => {
      if (faqIdFromHash(window.location.hash) !== faq.id) return;
      setOpen(true);
      ref.current?.scrollIntoView({ block: "start" });
    };
    openOnHash();
    window.addEventListener("hashchange", openOnHash);
    return () => window.removeEventListener("hashchange", openOnHash);
  }, [anchor, faq.id]);

  const embed = faq.embed ? EMBEDS[faq.embed] : null;
  if (faq.embed && embed === undefined)
    throw new Error(`FAQ ${faq.id}: unknown embed ${faq.embed}`);
  const Embed = embed;
  const see = faq.see.filter((link) =>
    isRouteEnabled(link.href.replace(/[#?].*$/, "")),
  );

  return (
    <div
      ref={ref}
      id={anchor}
      className="scroll-mt-20 border-b border-gray-200"
      data-faq-item={faq.id}
    >
      <Heading className="text-base leading-snug font-normal text-gray-800">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-start justify-between gap-3 py-3 text-left hover:text-un-blue-dark"
        >
          {faq.question}
          <ChevronDown
            aria-hidden="true"
            className={`mt-0.5 size-5 shrink-0 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </Heading>
      <div id={panelId} hidden={!open}>
        <div className="space-y-3 pb-4 text-sm leading-relaxed text-gray-700 [&_strong]:font-medium [&_strong]:text-gray-900">
          <div
            className="space-y-2 [&_a]:underline [&_a]:underline-offset-2 [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: withBasePath(faq.html) }}
          />
          {(faq.moreHtml || Embed) && (
            <details className="rounded-md bg-gray-50 px-3 py-2">
              <summary className="cursor-pointer text-gray-900">
                More detail
              </summary>
              <div
                className="mt-2 space-y-2 [&_a]:underline [&_a]:underline-offset-2 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: withBasePath(faq.moreHtml) }}
              />
              {Embed && <Embed />}
            </details>
          )}
          {see.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              {see.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="font-medium text-un-blue-text underline underline-offset-2"
                >
                  {link.label}
                </Link>
              ))}
            </p>
          )}
          {faq.sources.length > 0 && (
            <details className="text-xs text-gray-500">
              <summary className="cursor-pointer hover:text-gray-700">
                Sources
              </summary>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {faq.sources.map((source) => (
                  <li key={source.url + source.label}>
                    <a
                      href={
                        source.page
                          ? `${source.url}#page=${source.page}`
                          : source.url
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2"
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
