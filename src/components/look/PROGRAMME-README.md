# Shared programme page ("backbone")

One page per Secretariat entity and per subprogramme of the programme
budget, the same on UN Results, the Mandate Registry and Open UN. It shows
three facets from three datasets, side by side and never added together:

| Facet     | Dataset                                                                                                         | Year label                                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Mandates  | documents cited in the proposed programme budget 2027 (Mandate Registry database, `origin_document = PPB 2027`) | "cited in the programme budget 2027"                                                                                                                                           |
| Resources | Open UN programme budget data, the same budget node in two files                                                | two equal figures: "2025 expenditure, all funding sources" (Open UN's node total) and "2027 proposed regular budget"; the 2025 funding sources with Open UN's zoom-panel names |
| Results   | UN Results: results (2025 achieved, 2027 planned) and deliverables of the programme budget 2027                 | "results in the programme budget 2027"                                                                                                                                         |

The host's own facet comes first and open; the other two are short
summaries with an "Open on <site>" link. Every facet lists its examples on
the page: up to 5 newest cited documents (symbol, title, body, year) and up
to 4 results (status and title). A facet with no match says "No match
in <site> data" and has no link. The entity page is the same component and
lists the entity's subprogrammes.

## Files

| File                           | Role                                                             |
| ------------------------------ | ---------------------------------------------------------------- |
| `ProgrammePage.tsx`            | the component (no hooks; works in server and client trees)       |
| `programme.module.css`         | its styles (look tokens with fallbacks)                          |
| `programme-backbone.ts`        | types, `backboneLinks()`, `formatUsd()`, priority-area colours   |
| `sites.ts`                     | facet and site names (Mandates / Resources / Results; "Open UN") |
| `SourceOverlay.tsx`            | `<Src>` marks for the Sources overlay (`?sources=1`)             |
| `data/programme-backbone.json` | the snapshot (+ `programme-backbone.json.sha256`)                |

These five component files import nothing from the host site. Keep the
copies identical on the three sites until they move into `@un-eosg/ui`.

## Props

- `host`, `links`, `meta`, `record`, `entity`, `subprogrammes` as before.
- `home`: the href of the site's home, the first breadcrumb (Site ›
  Priority area › Entity › Subprogramme; `links.area` may link the area).
- `asset`: adds the base path to a public file (the photos).
- `children`: a slot under the host's facet for live content of the host
  (Mandates puts its full list of cited documents there).

Photos: only entities in `programmePhotos` (programme-backbone.ts) show
one, because those photos show the entity's own work (UN-Habitat, OHCHR,
OCHA, ODA, UNODC). Every other page has no photo. The files are under
`public/images/priority-areas/` on all three sites; each photo shows its
credit and carries a `repo` source mark.

## How the snapshot is built

In the Results repository:

```sh
# Re-extract the registry citations (SELECT only, READ ONLY transaction,
# refuses any host that is not *.postgres.database.azure.com):
node scripts/prepare-programme-backbone.mjs --open ../open-redesign \
  --refresh-mandates --mandates-env ../mandates-redesign/website/.env
# Rebuild from the committed extract only:
node scripts/prepare-programme-backbone.mjs --open ../open-redesign
```

Inputs (digest of each in `sources` of the snapshot):

- Results: `data/ppb-2027.json` (structure, titles, results),
  `public/data/secretariat-deliverables-2027.json` (deliverables),
  `data/secretariat-mandates-2027.json` (the public API counts, used as a
  check), `data/priority-area-photos.json` (area short names).
- Mandate Registry extract: `data/programme-backbone-mandates-ppb2027.json`
  (from `ppb2026.source_document_citations`, `public.unified_documents`,
  `systemchart.entities`). The public API `/api/v1/programmes` has counts
  only, not bodies or titles; the extract adds them. Its counts agree with
  the API snapshot for 127 of 128 comparable subprogrammes (ITC 13-6: the
  registry files all ITC citations under the bare heading "Subprogramme 6").
- Open UN: `public/data/budget-ppb-proposed-2027.json`,
  `public/data/budget-ppb-expenditure-2025.json` and the Open crosswalk
  `src/data/sister-programmes-2027.json` (used as a check: 172 of 172
  node-to-Results mappings agree).

Outputs: `data/programme-backbone.json`, its sha256 in
`data/programme-backbone.json.sha256`, and
`data/programme-backbone-results-index.json` (Results ids → keys, for the
Results panels only). The script prints the match statistics.

## Keys

- Entity: the upper-case systemchart code as the registry cites it
  (`DESA`, `UN-HABITAT`, `OSESGY`). Results and Open codes map to it by
  code, by the alias table (from `prepare-secretariat-mandates.mjs`, plus
  `osesg-scres1559 → SC-RES1559`, `poe-car → PoE-RES2745`) or by the exact
  office name. Budget units without a code keep their Results id
  (`SECTORAL-ADVISORY-SERVICES`).
- Subprogramme: `<section>-<number>` inside the entity (`9-1`, `29E-3`).
  Section plus number alone is not unique in the budget (31 pairs in the
  Open tree); the entity makes it unique. Where one entity has two
  subprogrammes with one number (the 2020–2025 structure of UN-Habitat,
  ODA 4-4), the second adds `-<title slug>`; `bySectionNumber` lists them.
- URL on every site: `/programme/?entity=DESA&sp=9-1` (entity only for the
  entity page). Entity is case-insensitive.

Matching rules (anything else gets a `null` facet, never a guess): titles
must agree (normalised; a trailing footnote letter or a 20+ character
prefix counts), except that a registry citation joins the only programme of
its number. Open UN zero-amount ghost rows drop out; two rows that print
different funding sources of one subprogramme (OCHA, ODA, ECA 18-3) show as
one line, each figure from its own node; DGACM conference management shows
one line per duty station. Nothing is summed.

## Copying the component

1. Copy `ProgrammePage.tsx`, `programme.module.css`,
   `programme-backbone.ts`, `sites.ts` and `SourceOverlay.tsx` into
   - Mandates: `website/src/components/look/`
   - Open UN: `src/components/look/`
2. Copy `data/programme-backbone.json` and its `.sha256` (check the
   digest) into the site's data folder. Do not rebuild it there.
3. Add a route `/programme/` that reads `entity` and `sp` from the query in
   a client component inside `<Suspense>` (static export), finds the record
   and renders `<ProgrammePage>` with the host's facet first.
   `src/components/programme/ProgrammeRoute.tsx` in Results is the model.

### Link builders per host

All three use `backboneLinks({ mandates, open, results, local })`; the own
site's origin is `""` so its links stay on the site (`local` adds the base
path).

| Host     | `host`       | `mandates`                | `open`                      | `results`                      |
| -------- | ------------ | ------------------------- | --------------------------- | ------------------------------ |
| Results  | `"results"`  | `https://mandates.un.org` | `SISTER_SITES.open` (draft) | `""`                           |
| Mandates | `"mandates"` | `""`                      | `SISTER_SITES.open` (draft) | `SISTER_SITES.results` (draft) |
| Open UN  | `"open"`     | `https://mandates.un.org` | `""`                        | `SISTER_SITES.results` (draft) |

Targets: Mandates `/secretariat?<facet.query>` (production parameters:
`ppb_version, budget_document, cited, group, section, entity,
subprogramme`); Open UN
`/secretariat/programme-budget/#regular-budget=<node id>`; Results
`/secretariat/results/?by=programme:<entity id>:<programme id>` (or
`by=entity:<id>`); the programme page itself `/programme/?entity=&sp=`.
A host may pass its own builders instead, as long as each returns `null`
when it has no target.
