# Concept: finding items in charts and lists

Status: draft, revised after two reviews (accessibility, user tasks), 11 December 2026. For decision.

## Problem

Readers come to Open UN with three kinds of task:

1. **Look up a known item.** "How much did Germany contribute?", "What is
   UNICEF's expenditure?", "Which trust funds does OCHA manage?"
2. **Narrow to a subset.** "Only contributors from Africa", "Only the
   Secretariat entities", "Only earmarked contributions".
3. **Browse a ranking.** "Who are the largest contributors?"

4. **Rank and share of one item.** "Where is my country, and what share is that?"
5. **Compare a set the reader picks.** "Germany, France and Japan."
6. **Reuse and cite a view.** Copy the figures, or link to a filtered view.

For the main users (journalists, delegates, researchers), lookup (task 1) is
the most frequent task. The treemaps are good for task 3 and poor for tasks 1,
2, 4 and 5. The lists are better. Sizes in the 2025/2026 files: 257
contributors (10 of them balances), 153 Secretariat entities, 153 trust funds
under 79 entities (110 names start with "Trust Fund"), 193 Member States, 219
locations.

## What exists now

- **Header search (OmniSearch).** It finds organizations, contributors,
  countries, funds, missions, goals and FAQ answers across the site, and opens
  the item's side panel on the right page. It does not show where the item is
  in the chart.
- **Structured filters** on some charts: region (Locations, assessments,
  regular-budget and peacekeeping contributors, outstanding balances),
  organization (Contributors, Goals, Locations), financing instrument and
  funding source (color keys).
- **Chart / List toggle** on every treemap. On narrow screens the list is the
  first view (set once, on load). The list (`RankedDetailList` in
  `@un-eosg/ui`) groups rows, sorts groups by weight and rows by amount inside
  each subgroup, shows 20 rows and a "Show more" button. Collapsed groups are
  `hidden`.
- **Selection.** `selectedId` outlines the open item's tile and dims the
  others on Organizations, Contributors, Secretariat overview and trust fund
  contributors. Not on the programme budget, not inside "Other (n)" or a zoom
  level, and the List view has no selected row.
- The library still has a `search` prop with a text field; `FilterPopover`
  also has one.
- Free-text search fields in the charts were removed on 7 December 2026
  (commit 8866ec6): "The header search finds single items."
- "Other (n)": small groups merge into one band. A library change
  (`otherRows="list"`) will open the list with only those rows.

## Problems for accessibility and findability

- **Treemap tiles.** Small tiles have no visible name; band zoom makes them
  larger. A tap on an active tile opens its panel, a tap on a passive tile its
  tooltip. Each tile is one tab stop (300+ on Contributors), with no roving
  tabindex and no skip link. The accessible name has no amount (the amount is
  in `aria-describedby`). Passive tiles are focusable `div`s without a role.
  The tooltip has no Escape (WCAG 1.4.13). Color is the only difference between
  some groups.
- **Paged lists.** Rows after "Show more" and rows in collapsed groups are not
  in the page. Browser find (Ctrl+F) and screen-reader find do not see them.
  Ctrl+F also does not know aliases ("UK", "DRC") or fold diacritics, and is
  hard to reach on phones.
- **List structure.** Group names are buttons, not headings, and each subgroup
  is its own `<ol>`, so there is no overall rank.
- **Status messages.** A filter change and the new total are not announced
  (WCAG 4.1.3).
- **"/" shortcut.** The header search opens on "/", a one-key shortcut that
  cannot be turned off (WCAG 2.1.4).
- **List order.** Lists are sorted by amount only. To find a name, readers scan
  the whole list.
- **Header search is not visible from the chart.** Readers who look at a chart
  do not know that the header search finds items in it. After a search, the
  panel opens, but an item in "Other (n)", under a zoom or hidden by a filter
  gets no visible mark. Trust fund contributors that are neither Member States
  nor UN entities are indexed for the latest year only.
- **No reuse.** No chart or list can copy or download its figures, and filters
  are not in the URL.
- **Inconsistent filters.** Region exists on some country-based charts and not
  on others; the same subset has different controls on different pages.

## Options

| | Option | For | Against |
|---|---|---|---|
| A | Header search only, made visible: a "Find" button in each chart toolbar opens the header search, with page items first | One search on the site | Leaves the chart; no subset task; `openOmniSearch` takes only a query now |
| B | Text filter in the List view only ("Filter this list"), with "12 of 214" | Standard pattern; good for screen readers (live count); works with Ctrl+F habits | A second search box beside the header search (the reason for 8866ec6) |
| C | Text filter that highlights matching tiles in the treemap | Keeps the chart | Small tiles stay small; dimmed tiles are hard to see; complex |
| D | Same structured filters on all comparable charts (region for countries, organization group for organizations, category for contributors) | Solves task 2; no free text | Does not solve task 1 alone |
| E | Lists show all rows (no "Show more") | Ctrl+F and screen-reader find work; simple | Long page on mobile (400 rows); performance needs a check |
| F | Sort the list by amount or by name | Lookup by A–Z; small change | Two controls on the list |

## Recommendation (revised after review)

Both reviews advise B now, not later: the header search means "go to one
item", a list filter means "narrow this list and stay here". The risk of two
different matchers goes away if the list filter uses the header search's
matcher and aliases (`src/lib/search/index.ts`). 8866ec6 stays right for the
charts.

1. **List view: all rows, findable.** No "Show more". Group names become
   headings; collapsed groups do not hide rows from find. Each row shows its
   overall rank and share.
2. **B: "Filter this list"** in the List view of lists with more than about 50
   rows. Shared matcher and aliases, live "n of N" count (`role="status"`),
   matches stay in amount order, state in the URL.
3. **A: a "Find" button with a text label** in each chart toolbar. It opens
   the header search with the page's items first. A hit on the current page
   also shows the item: it zooms to its band or opens the filtered list for
   "Other (n)", outlines the tile, and in the List view marks the row with
   `aria-current` and scrolls to it. If a filter hides the item, it says so
   with a "Clear filter" button.
4. **D: the same structured filters** for the same kind of item on every page,
   from a per-page table. Filter state in the URL; the new total is announced.
5. **Reuse:** "Download CSV" for the list as filtered, with source and year.
6. **Treemap accessibility fixes** (library): amount in each tile's accessible
   name, passive tiles out of the tab order or with a role, roving tabindex per
   band, Escape closes the tooltip, and the "/" shortcut only when no field or
   chart has focus.
7. **Not now:** sort by name (F). It does not help where most names start alike
   ("Trust Fund …", long official names); B covers lookup better. Highlight
   search in the treemap (C): no.

Later, if asked for: pin a set of rows to compare (task 5), kept in the URL.

## Open questions

- Which filters does each page need? A table per page comes first for D.
- Most of 1, 3 (list marking) and 6 are changes in `@un-eosg/ui`. Do them there,
  so that all sites get them?
- Order of work: recommended 1 + 2 first, then 3, then 4–6.
