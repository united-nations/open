"use client";

import { ChevronDown, Link as LinkIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { EMBEDS } from "@/components/notes/embeds";
import { faqIdFromHash } from "@/lib/notes/faqAliases";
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
 * pattern). Closed by default; `#faq-<id>` in the URL (or an old id from
 * FAQ_ALIASES) opens it and scrolls to it. The answer is in the static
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
  const [status, setStatus] = useState("");

  useEffect(() => {
    const openOnHash = () => {
      const { hash } = window.location;
      if (faqIdFromHash(hash) !== faq.id) return;
      // An old id (FAQ_ALIASES): show the current anchor in the address.
      if (hash !== `#${anchor}`)
        window.history.replaceState(window.history.state, "", `#${anchor}`);
      setOpen(true);
      ref.current?.scrollIntoView({ block: "start" });
    };
    openOnHash();
    window.addEventListener("hashchange", openOnHash);
    return () => window.removeEventListener("hashchange", openOnHash);
  }, [anchor, faq.id]);

  const copyLink = async () => {
    const url = new URL(
      `${BASE_PATH}/about/faq/#${anchor}`,
      window.location.origin,
    );
    try {
      await navigator.clipboard.writeText(url.href);
      setStatus("Link copied");
    } catch (error) {
      // Shown to the reader, with the link to copy by hand.
      setStatus(
        `Could not copy (${error instanceof Error ? error.message : String(error)}). Link: ${url.href}`,
      );
      return;
    }
    window.setTimeout(() => setStatus(""), 2000);
  };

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
      <Heading className="text-base leading-snug font-medium text-gray-900">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
          className="flex w-full items-start justify-between gap-3 py-3 text-left hover:bg-gray-50"
        >
          {faq.question}
          <ChevronDown
            aria-hidden="true"
            className={`mt-0.5 size-5 shrink-0 text-gray-500 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </Heading>
      <div id={panelId} hidden={!open}>
        <div className="space-y-3 pb-4 text-sm leading-relaxed text-gray-700">
          <div
            className="space-y-2 [&_a]:underline [&_a]:underline-offset-2 [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: withBasePath(faq.html) }}
          />
          {(faq.moreHtml || Embed) && (
            <details className="rounded-md bg-gray-50 px-3 py-2">
              <summary className="cursor-pointer font-medium text-gray-900">
                More detail
              </summary>
              <div
                className="mt-2 space-y-2 [&_a]:underline [&_a]:underline-offset-2 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: withBasePath(faq.moreHtml) }}
              />
              {Embed && <Embed />}
            </details>
          )}
          {faq.sources.length > 0 && (
            <p className="text-gray-600">
              Sources:{" "}
              {faq.sources.map((source, index) => (
                <span key={source.url}>
                  {index > 0 && "; "}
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
                </span>
              ))}
            </p>
          )}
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
            <button
              type="button"
              onClick={copyLink}
              className="inline-flex items-center gap-1 text-gray-600 underline-offset-2 hover:underline"
            >
              <LinkIcon className="size-3.5" aria-hidden="true" />
              Copy link
            </button>
            <span role="status" aria-live="polite" className="text-gray-600">
              {status}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
