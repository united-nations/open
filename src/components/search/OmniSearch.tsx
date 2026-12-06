"use client";

import {
  BookOpen,
  Building2,
  ChevronRight,
  CircleHelp,
  Coins,
  FileText,
  Flag,
  Globe2,
  HandCoins,
  Landmark,
  Layers,
  MoreHorizontal,
  PiggyBank,
  Shield,
  Target,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { navigateToSidebar } from "@/hooks/useDeepLink";
import { decodePanelValue } from "@/lib/panelHistory";
import { withQueryParam } from "@/lib/urlParams";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deepLinkHref,
  targetLabel,
  targetRoute,
  type LinkTarget,
} from "@/lib/deepLinks";
import { isRouteEnabled } from "@/lib/navigation";
import {
  prepare,
  search,
  toLinkTarget,
  type PreparedRecord,
  type SearchIndex,
  type SearchRecord,
  type SearchType,
} from "@/lib/search";
import { OPEN_SEARCH_EVENT, takeOpenRequest } from "./events";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const PER_GROUP = 5;
const EXAMPLES = ["Germany", "WFP", "DPPA", "Section 3", "UNIFIL", "SDG 4"];

const ICONS: Record<SearchType, LucideIcon> = {
  memberState: Flag,
  organization: Building2,
  secretariatEntity: Landmark,
  budget: BookOpen,
  peacekeepingMission: Shield,
  trustFund: PiggyBank,
  pooledFund: Coins,
  goal: Target,
  function: Layers,
  contributor: HandCoins,
  country: Globe2,
  page: FileText,
  question: CircleHelp,
};

interface Hit {
  record: SearchRecord;
  targets: { target: LinkTarget; label: string }[];
}

/** The index with the targets this build profile enables. */
function usableIndex(index: SearchIndex): PreparedRecord[] {
  const records: SearchRecord[] = [];
  for (const record of index.records) {
    const targets = record.targets.filter((target) =>
      isRouteEnabled(targetRoute(toLinkTarget(target))),
    );
    if (targets.length) records.push({ ...record, targets });
  }
  return prepare(records);
}

function hitOf(record: SearchRecord): Hit {
  return {
    record,
    targets: record.targets.map((target) => ({
      target: toLinkTarget(target),
      label:
        target[0] === "page" ? target[2] : targetLabel(toLinkTarget(target)),
    })),
  };
}

type IndexState =
  | { status: "idle" | "loading" }
  | { status: "ready"; prepared: PreparedRecord[] }
  | { status: "error"; message: string };

/**
 * The omni search dialog (round-1 plan S6). One instance, in the site
 * header. Opens with "/", Ctrl/Cmd+K, the header button or the home field;
 * loads public/data/search-index.json on first open. Enter opens the default
 * target; Right arrow (touch: "⋯") shows the other data views.
 */
export function OmniSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [value, setValue] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [allGroups, setAllGroups] = useState<Set<SearchType>>(new Set());
  const [index, setIndex] = useState<IndexState>({ status: "idle" });
  const opener = useRef<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const loading = useRef(false);
  const load = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    setIndex({ status: "loading" });
    fetch(`${basePath}/data/search-index.json`)
      .then((response) => {
        if (!response.ok)
          throw new Error(`Search index: HTTP ${response.status}`);
        return response.json() as Promise<SearchIndex>;
      })
      .then((data) =>
        setIndex({ status: "ready", prepared: usableIndex(data) }),
      )
      .catch((error: unknown) => {
        // Shown in the dialog; the next open tries again.
        loading.current = false;
        console.error(error);
        setIndex({
          status: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      });
  }, []);

  const show = useCallback(
    (initial = "") => {
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setQuery(initial);
      setExpanded(null);
      setAllGroups(new Set());
      setOpen(true);
      load();
    },
    [load],
  );

  useEffect(() => {
    const onOpen = () => {
      const request = takeOpenRequest();
      if (request) show(request.query);
    };
    // A click before this chunk loaded left its request waiting.
    const frame = requestAnimationFrame(onOpen);
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName ?? "");
      if (
        (event.key === "k" || event.key === "K") &&
        (event.metaKey || event.ctrlKey)
      ) {
        event.preventDefault();
        show();
      } else if (
        event.key === "/" &&
        !typing &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey
      ) {
        event.preventDefault();
        show();
      }
    };
    window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener(OPEN_SEARCH_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, [show]);

  const groups = useMemo(
    () => (index.status === "ready" ? search(index.prepared, query) : []),
    [index, query],
  );
  const total = groups.reduce((sum, group) => sum + group.total, 0);

  const go = (target: LinkTarget) => {
    const href = deepLinkHref(target);
    setOpen(false);
    const url = new URL(href, "http://x");
    const here = window.location.pathname.slice(basePath.length) || "/";
    if (url.pathname === here) {
      // Same page: keep the current query keys (C8), set the target's keys.
      let search = window.location.search;
      for (const [key, value] of url.searchParams)
        search = withQueryParam(`/${search}`, key, value).slice(1);
      const panel = /^#([A-Za-z][\w-]*)=(.*)$/.exec(url.hash);
      const value = panel && decodePanelValue(panel[2]);
      if (search === window.location.search && panel && value !== null) {
        // Only the drawer changes: use the panel history policy.
        navigateToSidebar(panel[1], value);
      } else {
        window.history.pushState(null, "", `${search}${url.hash}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
    } else {
      router.push(href);
    }
  };

  const hitsById = new Map<string, Hit>();
  const visible = groups.map((group) => {
    const records = allGroups.has(group.type)
      ? group.records
      : group.records.slice(0, PER_GROUP);
    for (const record of records) hitsById.set(record.id, hitOf(record));
    return { ...group, records };
  });
  const selectedId = value.startsWith("hit:") ? value.slice(4) : null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Right and Left move the caret, except at the end of the query.
    const field = event.target;
    if (
      field instanceof HTMLInputElement &&
      (field.selectionStart !== field.value.length ||
        field.selectionEnd !== field.value.length)
    )
      return;
    if (event.key === "ArrowRight" && selectedId) {
      const hit = hitsById.get(selectedId);
      if (hit && hit.targets.length > 1) {
        event.preventDefault();
        setExpanded(selectedId);
        setValue(`sub:${selectedId}:1`);
      }
    } else if (event.key === "ArrowLeft" && expanded) {
      event.preventDefault();
      setValue(`hit:${expanded}`);
      setExpanded(null);
    }
  };

  const status =
    index.status === "loading"
      ? "Loading the search index"
      : index.status === "error"
        ? "Search is not available"
        : !query.trim()
          ? ""
          : total === 0
            ? "No results"
            : `${total} ${total === 1 ? "result" : "results"}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        showCloseButton
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus();
          }
        }}
        className="top-0 left-0 flex h-dvh max-h-none w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 sm:top-[12vh] sm:left-1/2 sm:h-auto sm:max-h-[76vh] sm:max-w-2xl sm:-translate-x-1/2 sm:rounded-lg"
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">
          Search Member States, organizations, Secretariat entities, budget
          sections, funds and pages. Use the arrow keys to move, Enter to open,
          and the right arrow to see more data views of a result.
        </DialogDescription>
        <Command
          shouldFilter={false}
          value={value}
          onValueChange={setValue}
          onKeyDown={onKeyDown}
          loop
          className="min-h-0 flex-1 rounded-none [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:uppercase"
        >
          <div className="pe-10 [&_[data-slot=command-input-wrapper]]:h-14">
            <CommandInput
              value={query}
              onValueChange={(next) => {
                setQuery(next);
                setExpanded(null);
                setAllGroups(new Set());
              }}
              placeholder="Search countries, organizations, budget sections…"
              aria-label="Search"
              ref={input}
              className="text-base"
            />
          </div>
          <p aria-live="polite" role="status" className="sr-only">
            {status}
          </p>
          <CommandList className="max-h-none min-h-0 flex-1 overscroll-contain pb-2 sm:max-h-[calc(76vh-3.5rem)]">
            {index.status === "error" && (
              <p role="alert" className="px-4 py-6 text-sm text-red-700">
                Search is not available: {index.message}
              </p>
            )}
            {index.status === "loading" && (
              <p className="px-4 py-6 text-sm text-muted-foreground">
                Loading…
              </p>
            )}
            {index.status === "ready" && !query.trim() && (
              <div className="px-4 py-5 text-sm text-muted-foreground">
                <p>
                  Find a Member State, an organization, an office, a budget
                  section, a fund or a question.
                </p>
                <p className="mt-3 flex flex-wrap items-center gap-2">
                  <span>Try:</span>
                  {EXAMPLES.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => {
                        setQuery(example);
                        input.current?.focus();
                      }}
                      className="rounded-full border px-3 py-1 text-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-un-blue focus-visible:outline-none"
                    >
                      {example}
                    </button>
                  ))}
                </p>
              </div>
            )}
            {index.status === "ready" && query.trim() && (
              <CommandEmpty className="px-4 py-6 text-sm">
                No results for “{query.trim()}”. Try a country, an organization
                or a budget section, for example Germany, WFP or Section 3.
              </CommandEmpty>
            )}
            {visible.map((group) => (
              <CommandGroup key={group.type} heading={group.title}>
                {group.records.map((record) => {
                  const hit = hitsById.get(record.id)!;
                  const Icon = ICONS[record.type];
                  const isOpen = expanded === record.id;
                  const more = hit.targets.length > 1;
                  return (
                    <div key={record.id} className="contents">
                      <div className="flex items-center gap-1 pe-2">
                        <CommandItem
                          value={`hit:${record.id}`}
                          onSelect={() => go(hit.targets[0].target)}
                          className="min-h-11 min-w-0 flex-1 gap-3 px-3 py-2"
                        >
                          <Icon aria-hidden className="size-4" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate">
                              {record.label}
                              {record.code && record.code !== record.label && (
                                <span className="ms-2 text-xs text-muted-foreground">
                                  {record.code}
                                </span>
                              )}
                            </span>
                            {record.context && (
                              <span className="block truncate text-xs text-muted-foreground">
                                {record.context}
                              </span>
                            )}
                          </span>
                        </CommandItem>
                        {more && (
                          // Outside the option: keyboard users press →.
                          <button
                            type="button"
                            tabIndex={-1}
                            aria-expanded={isOpen}
                            aria-label={`All data views for ${record.label}`}
                            onClick={() =>
                              setExpanded(isOpen ? null : record.id)
                            }
                            className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-accent"
                          >
                            {isOpen ? (
                              <ChevronRight
                                aria-hidden
                                className="size-4 rotate-90"
                              />
                            ) : (
                              <MoreHorizontal aria-hidden className="size-4" />
                            )}
                          </button>
                        )}
                      </div>
                      {isOpen &&
                        hit.targets.map((item, position) => (
                          <CommandItem
                            key={`${record.id}:${position}`}
                            value={`sub:${record.id}:${position}`}
                            onSelect={() => go(item.target)}
                            className="ms-7 min-h-11 gap-2 px-3 py-2 text-sm"
                          >
                            <ChevronRight aria-hidden className="size-3.5" />
                            <span className="flex-1">{item.label}</span>
                            {position === 0 && (
                              <span className="text-xs text-muted-foreground">
                                default
                              </span>
                            )}
                          </CommandItem>
                        ))}
                    </div>
                  );
                })}
                {!allGroups.has(group.type) && group.total > PER_GROUP && (
                  <CommandItem
                    value={`more:${group.type}`}
                    onSelect={() =>
                      setAllGroups((current) =>
                        new Set(current).add(group.type),
                      )
                    }
                    className="min-h-11 px-3 py-2 text-sm text-un-blue-text"
                  >
                    Show all {group.total}
                  </CommandItem>
                )}
              </CommandGroup>
            ))}
          </CommandList>
          <p className="hidden border-t px-4 py-2 text-xs text-muted-foreground sm:block">
            <kbd className="font-sans">↑↓</kbd> move ·{" "}
            <kbd className="font-sans">Enter</kbd> open ·{" "}
            <kbd className="font-sans">→</kbd> more data views ·{" "}
            <kbd className="font-sans">Esc</kbd> close
          </p>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
