"use client";

import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { openOmniSearch } from "./events";

/** Search button for the site header (all pages of the portal). */
export function HeaderSearchButton() {
  return (
    <button
      type="button"
      onClick={() => openOmniSearch()}
      aria-keyshortcuts="/ Control+K Meta+K"
      className="inline-flex h-9 items-center gap-2 rounded-full px-2.5 text-sm text-gray-700 ring-1 ring-gray-300 ring-inset hover:bg-gray-50 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-un-blue focus-visible:outline-none lg:px-3"
    >
      <Search aria-hidden className="size-4" />
      <span className="max-lg:sr-only">Search</span>
      <kbd className="hidden rounded border border-gray-300 px-1.5 font-sans text-xs text-gray-500 lg:inline">
        /
      </kbd>
    </button>
  );
}

/**
 * The large search field of the home hero. It looks like an input and
 * opens the search dialog, where the typing happens.
 */
export function HomeSearchField({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => openOmniSearch()}
      aria-keyshortcuts="/ Control+K Meta+K"
      aria-label="Search countries, organizations, budget sections and more"
      className={cn(
        "flex h-12 w-full max-w-2xl items-center gap-3 rounded-lg border border-gray-300 bg-white px-4 text-start text-base text-gray-500 shadow-sm hover:border-gray-400 focus-visible:ring-2 focus-visible:ring-un-blue focus-visible:outline-none",
        className,
      )}
    >
      <Search aria-hidden className="size-5 shrink-0 text-gray-600" />
      <span className="min-w-0 flex-1 truncate">
        Search countries, organizations, budget sections…
      </span>
      <kbd className="hidden rounded border border-gray-300 px-1.5 font-sans text-xs sm:inline">
        /
      </kbd>
    </button>
  );
}
