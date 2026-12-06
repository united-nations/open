"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { SectionHeading, SubsectionHeading } from "@/components/ContentHeading";
import { FaqItem } from "@/components/notes/FaqItem";
import { faqIdFromHash } from "@/lib/notes/faqAliases";
import { faqMatches } from "@/lib/notes/filter";
import type { FaqGroup, PublicFaq } from "@/lib/notes/public";

/**
 * All public questions in topic groups, with a filter over question, short
 * answer and aliases. Client-side only; no server search. `nested` is for a
 * section of a longer page (About): group titles are H3, questions H4.
 */
export function FaqBrowser({
  groups,
  nested = false,
}: {
  groups: { id: FaqGroup; title: string; faqs: PublicFaq[] }[];
  nested?: boolean;
}) {
  const GroupHeading = nested ? SubsectionHeading : SectionHeading;
  const inputId = useId();
  const [query, setQuery] = useState("");
  const visible = useMemo(
    () =>
      groups.map((group) => ({
        ...group,
        faqs: group.faqs.filter((faq) => faqMatches(faq, query)),
      })),
    [groups, query],
  );
  const count = visible.reduce((sum, group) => sum + group.faqs.length, 0);

  // A #faq-<id> link to a question that the filter hides clears the filter;
  // the item then mounts and opens itself from the hash.
  useEffect(() => {
    const showHashTarget = () => {
      const id = faqIdFromHash(window.location.hash);
      const faq = groups
        .flatMap((group) => group.faqs)
        .find((f) => f.id === id);
      if (faq) setQuery((current) => (faqMatches(faq, current) ? current : ""));
    };
    window.addEventListener("hashchange", showHashTarget);
    return () => window.removeEventListener("hashchange", showHashTarget);
  }, [groups]);
  return (
    <div>
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-gray-900"
      >
        Filter questions
      </label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="For example: extrabudgetary, UNHCR, honour roll"
        className="mt-1 w-full max-w-md rounded-md border border-gray-300 px-3 py-2 text-sm focus-visible:border-un-blue focus-visible:ring-2 focus-visible:ring-un-blue/30 focus-visible:outline-none"
      />
      <p className="mt-2 text-sm text-gray-600" aria-live="polite">
        {query
          ? `${count} of ${groups.reduce((sum, g) => sum + g.faqs.length, 0)} questions`
          : ""}
      </p>
      <div className={nested ? "mt-4 space-y-8" : "mt-6 space-y-10"}>
        {visible.map(
          (group) =>
            group.faqs.length > 0 && (
              <section key={group.id} aria-labelledby={`faq-group-${group.id}`}>
                <GroupHeading id={`faq-group-${group.id}`}>
                  {group.title}
                </GroupHeading>
                <div className="mt-3 border-t border-gray-200">
                  {group.faqs.map((faq) => (
                    <FaqItem
                      key={faq.id}
                      faq={faq}
                      headingLevel={nested ? "h4" : "h3"}
                    />
                  ))}
                </div>
              </section>
            ),
        )}
        {count === 0 && (
          <p className="text-sm text-gray-600">
            No question matches. Try a shorter word.
          </p>
        )}
      </div>
    </div>
  );
}
