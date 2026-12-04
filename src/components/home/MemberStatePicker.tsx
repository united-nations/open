"use client";

import { useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { Src } from "@/components/look/SourceOverlay";

export const memberStateHref = (name: string) =>
  `/system/contributors/?view=profile&c=${encodeURIComponent(name)}`;

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** A search box over the 193 Member States that opens the Member State
 * profile. Combobox with a listbox (arrow keys, Enter). */
export function MemberStatePicker({
  names,
  label = "Find a Member State",
}: {
  names: string[];
  label?: string;
}) {
  const router = useRouter();
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const matches = useMemo(() => {
    const q = norm(query.trim());
    if (!q) return [];
    const starts = names.filter((name) => norm(name).startsWith(q));
    const contains = names.filter(
      (name) => !norm(name).startsWith(q) && norm(name).includes(q),
    );
    return [...starts, ...contains].slice(0, 8);
  }, [names, query]);
  const go = (name: string) => router.push(memberStateHref(name));
  const shown = open && matches.length > 0;

  return (
    <div className="relative">
      <label htmlFor={`${id}-input`} className="text-sm font-semibold">
        <Src kind="agent" from="Copy of the Member State picker">
          {label}
        </Src>
      </label>
      <div className="mt-2 flex items-center gap-2 rounded-full bg-white px-4 py-3 shadow-[inset_0_0_0_1px_#d9d4cc] focus-within:shadow-[inset_0_0_0_2px_#009edb]">
        <Search aria-hidden className="size-5 shrink-0 text-[#8a857d]" />
        <input
          id={`${id}-input`}
          role="combobox"
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={shown ? `${id}-option-${index}` : undefined}
          autoComplete="off"
          placeholder="Type a name, for example Kenya"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#8a857d]"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setIndex((value) => Math.min(value + 1, matches.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setIndex((value) => Math.max(value - 1, 0));
            } else if (event.key === "Enter" && matches[index]) {
              event.preventDefault();
              go(matches[index]);
            } else if (event.key === "Escape") setOpen(false);
          }}
        />
      </div>
      {shown && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label="Member States"
          className="absolute inset-x-0 z-20 mt-2 overflow-hidden rounded-2xl bg-white py-1 shadow-[0_2px_4px_rgb(0_0_0/0.06),0_14px_32px_-12px_rgb(0_0_0/0.22)]"
        >
          {matches.map((name, position) => (
            <li
              key={name}
              id={`${id}-option-${position}`}
              role="option"
              aria-selected={position === index}
              className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2 text-[0.9375rem] aria-selected:bg-[#f3efe8]"
              onMouseDown={(event) => {
                event.preventDefault();
                go(name);
              }}
              onMouseEnter={() => setIndex(position)}
            >
              <Src
                kind="data"
                from="public/data/regular-budget-contributors-<latest>.json: contributors[].name"
              >
                {name}
              </Src>
              <ArrowRight aria-hidden className="size-4 text-[#8a857d]" />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
