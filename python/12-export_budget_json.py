"""Export budget-document treemaps for the /secretariat page.

Source: the complete `financial-data-v1.11` release of
`united-nations/programme-budget-data`. The release includes the current deeper
financial hierarchy and embedded System Chart entity names; no separate entity
overlay or sibling checkout is needed for release consumption.

    gh release download financial-data-v1.11 \
        --repo united-nations/programme-budget-data -D <tmp> \
        --pattern "financial-data-v1.11.tar.gz"
    tar -xzf <tmp>/financial-data-v1.11.tar.gz -C <tmp>
    uv run python/12-export_budget_json.py --release <tmp>/financial-data-v1.11
    uv run python/12-export_budget_json.py

`--release <dir> --link` verifies the same checksums but links the cache files
to the unpacked release instead of copying them (the release is ~1 GB).

The export reads one PDF page index per PPB edition from the sibling
programme-budget-data checkout
(`data/processed/ppb{edition}/extracted/financial_pages.json`, made by
`python -m pipeline.extract.financial_pages`). A missing index is an error that
names the command. `--no-pdf-page-index` switches the step off on purpose (for
example on a machine without the PDFs); the citations then have no page.
`--producer-dir <path>` reads the page indexes from another checkout.

The import verifies every PPB and PKO file against the release's SHA256SUMS.
For development only, `--local-financial` can refresh the PPB cache from a
sibling checkout.

Outputs, one file per year, following the portal's `{view}-{year}.json` rule:

    budget-ppb-{2019..2025}.json   whole -> parts -> sections -> the budget
                                   units of each section -> the detail rows the
                                   fascicles print below them
    budget-pko-{2022..2024}.json   all missions -> missions -> classes -> items

The portal caches and draws the seven PPB editions 2021-2027 (`PPB_EDITIONS`):
expenditure 2019-2025, approved 2020-2026 and proposed 2021-2027. The 2020
edition (A/74/6) is not used: the release leaves out sections 6, 13 and 29A-C.

The level below the section is what v1.5 made stable. Until then it was not one
kind of thing — a section resolved into organizational entities, or straight
into functional components, or into a lone "not itemized" remainder — so the
tiles of one band were not comparable with each other. The release now projects
that level onto a single **budget-unit** tier: a printed entity where the
fascicle names one, and an explicitly labelled generated wrapper where it does
not (`section_scope`, `programme`, `special_purpose`, `coverage_remainder`).
The tier is additive when the source reconciles. If independently printed
children disagree with their printed parent, the parent stays authoritative;
the portal flags the difference in the sidebar and normalizes available child
areas to fill the parent without changing the displayed expenditure amounts.

The release embeds the orthogonal, source-evidenced entity dimension for
PPB 2021–2027. Current System Chart short names are display metadata; budget
identities and historical ownership remain source-derived.

This script attaches each canonical name and known abbreviation to the units
it resolves. Where the source says a section has exactly one owner, it also
names that section's generated wrappers and tags the relationship as
`section_owner`. No amount and no hierarchy edge is touched by the entity
layer.

The PPB year is the expenditure year, which is the edition year minus two: the
proposed programme budget for 2027 prints the actual expenditure of 2025. The
PKO year is the first year of the July-June cycle, so 2024 means 2024/25.

Both outputs share one node shape, so one frontend component draws both:

{
  "meta":  {stream, label, measure, fiscalYear, currency, total, source,
            scopeLabel, scopeWarning, coverage, verification, omitted,
            fundingSources, partial, entityDimension},
  "nodes": [ {id, parentId, tier, kind, code, label, amount, basis,
              values?, breakdowns?, unitType?, role?, entity?, sources?}, ... ]
}

`amount` is full dollars (the release prints thousands, and carries the exact
value as a string). `basis` says whether the number is printed in the source
document or derived. An available all-source parent is never replaced by the
sum of RB, OA and XB; that sum is retained separately for reconciliation. Only
when no all-source amount exists does the portal use a clearly labelled sum of
the available funding streams. The exporter validates all seven non-empty
RB/OA/XB filter combinations and accepts a material child gap only when the
producer explicitly flags the same signed source discrepancy.

The USD expenditure view supplies the stable hierarchy. Approved/prior-year
estimates and proposed/current-year estimates are projected onto the exact same
source rows, with generated roll-ups filled from their mapped children. The CHF
view of PPB 2027 remains out of scope. Peacekeeping exports expenditure,
appropriation (labelled approved) and proposed views separately.
"""
import copy
from collections import defaultdict
import csv
import hashlib
import itertools
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

from domain_taxonomies import load_secretariat_taxonomies
from budget_source_exceptions import (
    apply_annual_exceptions,
    assert_footnote_rules_applied,
    assert_page_reviews_applied,
    assert_value_corrections_applied,
    correct_ola_year,
    correct_verified_pdf_pages,
    group_a75_special_political_missions,
    merge_split_funding_rows,
    normalize_entity_acronyms,
    strip_reviewed_footnote_markers,
)
from ppb_funding_coverage import validate_section1_funding
from ppb_chf_layout import add_chf_layout
from peacekeeping_budget_supplement import (
    attach_supplement,
    build_approved_summary,
    load_supplement,
)

SRC = Path("data/references/programme-budget-data-financial-v1.11")
OUT = Path("public/data")

# The immutable release views carry a source citation for every numeric lens,
# but the release predates the producer's PDF-page join. The sibling checkout's
# hash-bound page index fills those null page fields (`apply_pdf_page_index`).
# It is required unless `--no-pdf-page-index` is given.
PROGRAMME_BUDGET_DATA = Path("../programme-budget-data")

RELEASE = {
    "repo": "united-nations/programme-budget-data",
    "release": "financial-data-v1.11",
    "url": "https://github.com/united-nations/programme-budget-data/releases/tag/financial-data-v1.11",
}

# Release verdicts that may be published, with the reason. Any other
# verdict "fail" stops the export.
REVIEWED_RELEASE_VERDICTS = {
    ("financial-data-v1.11", "fail"): (
        "Every edition of financial-data-v1.11 is an unverified snapshot "
        "(verdict fail; release dataVerification partial). It replaces "
        "financial-data-v1.8 with the upstream extraction fixes of the data "
        "review (final 2027 Sections 1 and 3, resident coordinator system "
        "schedules as extrabudgetary observations outside the tree) and stays the input until a verified "
        "release replaces it."
    ),
}


def release_source(financial: dict | None = None) -> dict:
    """The release reference for meta.source, with its verification state.

    `financial` is one edition's financial file; its verification run gives
    the edition verdict and the producer's git head.
    """
    manifest_path = SRC / "release-manifest.json"
    manifest = json.loads(manifest_path.read_text())
    assert manifest["releaseId"] == RELEASE["release"], "unexpected release manifest"
    source = {
        **RELEASE,
        "manifestSha256": sha256(manifest_path),
        "dataVerification": manifest["dataVerification"],
        "releaseIntegrity": manifest["releaseIntegrity"],
    }
    if financial is not None:
        runs = financial["verificationRuns"]
        assert len(runs) == 1, f"PPB {financial['edition']}: expected one verification run"
        run = runs[0]
        verdict = run["verdict"]
        if verdict == "fail":
            reason = REVIEWED_RELEASE_VERDICTS.get((RELEASE["release"], verdict))
            if reason is None:
                raise AssertionError(
                    f"PPB {financial['edition']}: release verdict fail, and no reviewed exception"
                )
        else:
            reason = None
        source["verification"] = {
            "verdict": verdict,
            "artifactKind": run["artifactKind"],
            "verificationRunId": run["verificationRunId"],
            "producerGitHead": run["gitHead"],
            **({"reviewedException": reason} if reason else {}),
        }
    return source

PPB_EDITIONS = range(2021, 2028)

# The recosting basis of the proposed estimates in each edition: the basis of
# the edition's printed section controls (Introduction and section totals).
# A/75/6 prints its controls after recosting; A/76/6 to A/81/6
# print them before recosting.
RECOSTING_MEASURES = ("estimate_after_recosting", "estimate_before_recosting")
PROPOSED_RECOSTING_BASIS = {
    2021: "estimate_after_recosting",
    **{edition: "estimate_before_recosting" for edition in range(2022, 2028)},
}
RECOSTING_LABELS = {
    "estimate_after_recosting": "after recosting",
    "estimate_before_recosting": "before recosting",
    "no_recosting": "estimate, no recosting",
}
# The stage the proposed figures are at, as the files label it. From 2027 the
# General Assembly decided not to recost the proposed programme budget: the
# 2027 estimate already reflects changed prices and standard costs, and the
# Introduction column is "2027 estimate" (A/81/6 (Introduction), paras 14 (g)
# and 16 (b), table 2). The value selection above keeps the release measure
# (one A/81/6 (Sect. 1) table still prints "2027 estimate (before recosting)").
PROPOSED_STAGE_BASIS = {**PROPOSED_RECOSTING_BASIS, 2027: "no_recosting"}
PKO_CYCLES = (2024, 2025, 2026)

SECRETARIAT_TAXONOMIES = load_secretariat_taxonomies()
PART_DESCRIPTIONS = {
    part["code"]: part["label"]
    for part in SECRETARIAT_TAXONOMIES["budget_parts"]
}
ORDERED_FUNDING = sorted(
    SECRETARIAT_TAXONOMIES["funding_sources"], key=lambda source: source["order"]
)
FUNDING_SOURCES = [source["key"] for source in ORDERED_FUNDING]
FUNDING_NAMES = {
    source["key"]: source["sentence_label"] for source in ORDERED_FUNDING
}

# The three comparable allocation lenses printed through the PPB series.  The
# terminology changes with the source template: RB uses appropriation/approved
# and proposed/estimate columns, while OA and XB call the same adjacent-year
# columns estimates.  The exporter keeps those source semantics in the label
# and chooses only values printed on the same physical rows as the expenditure
# hierarchy, so switching metrics never changes the tree itself.
PPB_METRICS = {
    "expenditure": {
        "label": "Expenditure",
        "yearOffset": -2,
        "description": "Actual expenditure reported in this budget edition.",
    },
    "approved": {
        "label": "Approved",
        "yearOffset": -1,
        "description": "Approved or appropriated regular-budget resources.",
    },
    "proposed": {
        "label": "Proposed",
        "yearOffset": 0,
        "description": "Proposed regular-budget resources.",
    },
}
COST_CLASS_LABELS = {
    cost_class["key"]: cost_class["label"]
    for cost_class in SECRETARIAT_TAXONOMIES["cost_classes"]
}
MISSION_NAMES = SECRETARIAT_TAXONOMIES["peacekeeping_mission_names"]
# One code per Secretariat entity across the portal: the release's PKO codes
# go through the shared alias map (the release calls the Brindisi base
# UNGSC; the overview, the audited files and A/80/605 use UNLB).
SECRETARIAT_CODE_ALIASES = json.loads(Path("data/secretariat-entities.json").read_text())["aliases"]


def pko_code(release_code: str) -> str:
    code = SECRETARIAT_CODE_ALIASES.get(release_code, release_code)
    assert code in MISSION_NAMES, f"PKO code {release_code} ({code}) has no mission name"
    return code


def sha256(path: Path) -> str:
    """Hex SHA-256 of one release asset."""
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def release_checksums(release_dir: Path) -> dict[str, str]:
    """Release-relative path -> digest, rejecting ambiguous checksum rows."""
    checksum_file = release_dir / "SHA256SUMS"
    assert checksum_file.is_file(), f"release has no {checksum_file.name}"
    checksums: dict[str, str] = {}
    for line_number, line in enumerate(checksum_file.read_text().splitlines(), 1):
        match = re.fullmatch(r"([0-9a-f]{64})  (\S+)", line)
        assert match, f"SHA256SUMS line {line_number} is malformed"
        digest, raw_name = match.groups()
        name = raw_name
        assert name not in checksums, f"SHA256SUMS repeats path {name}"
        checksums[name] = digest
    return checksums


SLUG_LIMIT = 60


def slug(text: str) -> str:
    """A readable id part for a label; unique for each distinct label.

    A slug longer than 60 characters keeps its first 52 characters and adds
    a 7-character hash of the full slug. Two labels that share the first 60
    characters (the special envoys of Sect. 3, the 1540 and 1718 Committees)
    therefore keep different ids, whatever the row order.
    """
    out = "".join(c.lower() if c.isalnum() else "-" for c in text)
    while "--" in out:
        out = out.replace("--", "-")
    out = out.strip("-") or "item"
    if len(out) <= SLUG_LIMIT:
        return out
    digest = hashlib.sha1(out.encode("utf-8")).hexdigest()[:7]
    return f"{out[:SLUG_LIMIT - 8].rstrip('-')}-{digest}"


def money(block: dict | None) -> int | None:
    """Full-dollar amount out of a release `money` block."""
    if not block:
        return None
    exact = block.get("amountExact")
    return int(exact) if exact is not None else block.get("amount")


def short_id(tree_node_id: str) -> str:
    """tree:ppb2027:part:Part VI -> part-VI ; tree:ppb2021:section:6 -> section-6.

    The ids must not carry the edition, because the same section keeps the same
    id across years. That is what lets a deep link, and an open sidebar, survive
    a move of the year slider.
    """
    tail = re.sub(r"^tree:ppb\d+:", "", tree_node_id)
    return tail.replace(":Part ", "-").replace(":", "-").replace(" ", "-")


def citation_source(citation: dict | None) -> dict | None:
    """Compact one producer citation for a sidebar amount link."""
    if not citation:
        return None
    header = citation.get("headerPath") or []
    page = citation.get("pdfPage")
    url = citation.get("pdfUrl") or citation.get("sourceDocumentUrl")
    if not url:
        return None
    if page is not None:
        url = f"{url.split('#', 1)[0]}#page={page}"
    return {
        "symbol": citation["symbol"].replace("_", "/"),
        "url": url,
        **({"sourceCellId": citation["sourceCellId"]} if citation.get("sourceCellId") else {}),
        "pdfPage": page,
        "pageStatus": citation.get("pageStatus"),
        "pdfPageScope": citation.get("pdfPageScope") or citation.get("pagePrecision") or ("table" if page is not None else None),
        "pageLocatedBy": citation.get("pageLocatedBy"),
        "rowLabel": citation.get("rowLabel") or "",
        "columnHeader": " › ".join(str(item) for item in header),
        "tableTitle": citation.get("tableTitle") or citation.get("tableCaption"),
    }


def inherit_metric_sources(nodes: list[dict]) -> None:
    """Attach contributing row evidence to already-calculated metric roll-ups.

    This fills citations only; values and selection semantics are untouched.
    Printed controls retain their own references. Synthetic zero-valued parents
    still retain their children's evidence, rather than treating zero as absent.
    """
    children: dict[str, list[dict]] = {}
    for node in nodes:
        if node.get("parentId"):
            children.setdefault(node["parentId"], []).append(node)

    def collect(node: dict, metric: str, funding: str) -> list[dict]:
        direct = node.get("metricSources", {}).get(metric, {}).get(funding)
        if direct:
            return direct
        if funding not in node.get("metricValues", {}).get(metric, {}):
            return []
        references = [
            reference
            for child in children.get(node["id"], [])
            for reference in collect(child, metric, funding)
        ]
        unique = {
            (
                ref.get("sourceCellId"),
                ref["url"], ref.get("rowLabel"), ref.get("columnHeader"),
                (ref.get("operand") or {}).get("amount"),
            ): {
                **ref,
                "label": f"{FUNDING_NAMES[funding]} — supporting row for calculated total",
            }
            for ref in references
        }
        if unique:
            node.setdefault("metricSources", {}).setdefault(metric, {})[funding] = list(unique.values())
        return list(unique.values())

    for node in nodes:
        for metric in PPB_METRICS:
            for funding in node.get("metricValues", {}).get(metric, {}):
                collect(node, metric, funding)


PDF_PAGE_INDEX_OFF_FLAG = "--no-pdf-page-index"


def pdf_page_index_path(edition: int) -> Path:
    return (
        PROGRAMME_BUDGET_DATA / "data" / "processed" / f"ppb{edition}"
        / "extracted" / "financial_pages.json"
    )


def apply_pdf_page_index(view: dict, edition: int, *, required: bool = True) -> tuple[int, int]:
    """Apply a hash-bound producer PDF evidence sidecar to immutable citations.

    Bare DOCX table ordinals cannot be joined across source revisions, so the
    page numbers come only from the producer's sidecar; never guess from an
    outline. A missing sidecar is an error. Only an explicit
    `--no-pdf-page-index` run (`required=False`) keeps the released citations
    without pages, and it says so on stdout.
    """
    sidecar = pdf_page_index_path(edition)
    citations = view.get("citations") or []
    if sidecar.is_file():
        page_data = json.loads(sidecar.read_text())
        assert page_data.get("edition") == edition, f"Wrong page sidecar edition: {sidecar}"
        assert page_data.get("inputSha256") == sha256(SRC / "financial" / f"{edition}.json"), f"Stale page sidecar: {sidecar}"
        evidence = page_data.get("citations", {})
        for citation in citations:
            if citation.get("citationId") in evidence:
                citation.update(evidence[citation["citationId"]])
    elif required:
        raise FileNotFoundError(
            f"PPB {edition}: missing PDF page index {sidecar.resolve()}.\n"
            f"Make it in the programme-budget-data checkout ({PROGRAMME_BUDGET_DATA.resolve()}):\n"
            f"    uv run python -m pipeline.extract.financial_pages --edition {edition} \\\n"
            f"        --input {(SRC / 'financial' / f'{edition}.json').resolve()} \\\n"
            f"        --output data/processed/ppb{edition}/extracted/financial_pages.json\n"
            f"The PDFs must be in data/downloads/ppb{edition}/ (see D27 in its docs/DECISIONS.md).\n"
            f"To export without PDF page citations, run with {PDF_PAGE_INDEX_OFF_FLAG}."
        )
    else:
        print(f"  PPB {edition}: PDF page index switched off ({PDF_PAGE_INDEX_OFF_FLAG}); citations keep no page")
    correct_verified_pdf_pages(citations)
    return sum(c.get("pdfPage") is not None for c in citations), len(citations)


def stable_id(parent_id: str, label: str, used: set[str]) -> str:
    """An id for a node below the section, built from where it sits.

    The release gives the lower nodes a content hash (tree:ppb2027:lower:2:e198…)
    that is new in every edition, so those ids cannot carry a deep link from one
    year to the next. The path plus the printed label can: "Programme of work"
    under section 3 is the same row in every edition that prints it.

    The label comes in already stripped of its numeral, because the numeral is
    the one part that does move: the Office of Counter-Terrorism is heading VI
    of section 3 in the 2025 edition and heading V in the 2027 one.
    """
    candidate = f"{parent_id}~{slug(label)}"
    if candidate in used:
        # A suffix by row order (-2, -3) would give the same id to different
        # rows in different editions. Two rows with one label under one
        # parent must be resolved in the source data instead.
        raise ValueError(f"Repeated node id {candidate!r}: two rows {label!r} under one parent")
    used.add(candidate)
    return candidate


def clean_label(label: str, code: str) -> str:
    """Drop the number or heading numeral the label repeats.

    The editions do not agree on how they write it: 2020-2026 print
    "Section 29A: Department of Management Strategy", 2027 prints
    "13. International Trade Centre". Below the section the numeral is the
    heading marker instead — "I. Department of Political and Peacebuilding
    Affairs". Either way the numeral is carried separately, in `code`.
    """
    for prefix in (f"Section {code}: ", f"{code}. ", f"Section {code}. ", f"{code}: "):
        if label.startswith(prefix):
            return label[len(prefix):]
    return label


# --------------------------------------------------------------------------
# The entity dimension
# --------------------------------------------------------------------------



SPM_CATALOGUE = json.loads(Path("data/references/spm-catalogue.json").read_text())
SPM_IDENTITIES = {
    r["nodeId"]: {"id": r["entityId"], "name": r["canonicalName"], "acronym": r["shortLabel"],
                  "relationship": "direct_financial_entity", "evidenceUrl": r["source"]["sourceDocumentUrl"]}
    for r in SPM_CATALOGUE["records"] if r["disposition"] == "named_member"
}


def spm_node_identity(node_id: str) -> dict | None:
    return SPM_IDENTITIES.get(node_id)

def entity_index(view: dict) -> tuple[dict[str, dict], dict[str, dict], dict | None]:
    """Relationships and section verdicts of the release's entity dimension.

    Returns (relationship id -> the entity it names, section code -> the
    release's verdict on who owns that section, the summary). All three are
    empty for an edition that does not carry the dimension.
    """
    dimension = view.get("entityDimension")
    if not dimension:
        return {}, {}, None

    entities = {e["entityId"]: e for e in dimension["entities"]}
    relationships = {}
    for r in dimension["relationships"]:
        entity = entities[r["entityId"]]
        relationships[r["relationshipId"]] = {
            "id": entity["entityId"],
            "name": entity["canonicalName"],
            "acronym": entity["acronym"],
            "relationship": r["relationship"],
            "evidenceUrl": (r.get("evidence") or {}).get("sourceDocumentUrl"),
        }
    sections = {s["section"]: s for s in dimension["sections"]}
    return relationships, sections, dimension["summary"]


def metric_value_resolver(financial: dict | None, view: dict):
    """Return exact approved/proposed values on the expenditure tree's rows.

    A target column is eligible only when it is printed in the same physical
    source-table row as a citation selected for the expenditure node.  Derived
    nodes may cite several rows; their target values are the de-duplicated sum
    of those same rows.  This retains one stable hierarchy across every lens.
    """
    if not financial:
        return (lambda _node, _funding, _metric: None), (lambda _node, _funding, _metric: []), set()

    correct_ola_year(financial)
    edition = int(view["lens"]["edition"])
    citations = {row["citationId"]: row for row in financial["citations"]}
    observations_by_row: dict[tuple[str, int], list[dict]] = {}
    observations_by_section: dict[str, list[dict]] = {}
    for observation in financial["observations"]:
        lens = observation.get("lens") or {}
        if lens.get("edition") != edition or lens.get("currency") != "USD":
            continue
        citation = citations.get(observation.get("citationId"))
        if not citation:
            continue
        key = (citation["tableId"], int(citation["row"]))
        observations_by_row.setdefault(key, []).append(observation)
        section = observation.get("sourceContext", {}).get("section")
        if section is not None:
            observations_by_section.setdefault(str(section), []).append(observation)

    derivations = {row["derivationId"]: row for row in financial.get("derivations", [])}
    # Source rows that print a proposed value only on the other recosting basis.
    other_basis_rows: set[tuple[tuple[str, int], str]] = set()

    def uses_subtraction(fact_id: str | None) -> bool:
        """True when a derived expenditure value subtracts a printed row.

        Such a value (a "not itemized" remainder) cites its parent and its
        siblings as rows. Their approved or proposed cells must not be added:
        that sum counts the parent and every sibling again. The remainder step
        in `build_ppb` calculates the value for these nodes instead.
        """
        derivation = derivations.get(fact_id or "")
        if not derivation:
            return False
        return derivation["operation"] == "difference" or any(
            uses_subtraction(child) for child in derivation["inputFactIds"]
        )

    def candidates(metric: str, funding: str) -> list[tuple[str, int]]:
        if metric == "approved":
            if funding == "regular_budget":
                measures = ("approved", "appropriation", "estimate", "requirements")
            else:
                measures = ("estimate", "approved", "appropriation", "requirements")
            # Approved year = edition - 1. No fallback to another year.
            return [(measure, edition - 1) for measure in measures]
        # One recosting basis per edition: the basis of its printed section
        # controls. A row that prints only the other basis has no value.
        basis_measure = PROPOSED_RECOSTING_BASIS[edition]
        if funding == "regular_budget":
            measures = ("proposed", basis_measure, "estimate", "requirements")
        else:
            measures = ("proposed", "estimate", basis_measure, "requirements")
        return [(measure, edition) for measure in measures]

    def select(node: dict, funding: str, metric: str) -> list[dict]:
        value = (node.get("values") or {}).get(funding) or {}
        if uses_subtraction((value.get("total") or {}).get("derivationId")):
            return []
        source_ids = value.get("sourceCitationIds") or []
        row_keys = []
        for citation_id in source_ids:
            citation = citations.get(citation_id)
            if citation:
                row_keys.append((citation["tableId"], int(citation["row"])))
        selected: dict[str, dict] = {}
        for key in dict.fromkeys(row_keys):
            rows = observations_by_row.get(key, [])
            chosen = None
            for measure, data_year in candidates(metric, funding):
                matches = [
                    row for row in rows
                    if row["lens"].get("fundingSource") == funding
                    and row["lens"].get("measure") == measure
                    and row["lens"].get("dataYear") == data_year
                ]
                if len(matches) == 1:
                    chosen = matches[0]
                    break
            if chosen:
                selected[chosen["observationId"]] = chosen
            elif metric == "proposed" and any(
                row["lens"].get("fundingSource") == funding
                and row["lens"].get("dataYear") == edition
                and row["lens"].get("measure") in RECOSTING_MEASURES
                for row in rows
            ):
                other_basis_rows.add((key, funding))
        if not selected:
            # Section controls may be printed in the introduction while the
            # expenditure hierarchy cites the section fascicle (or vice versa).
            # Use the control only when the requested lens has exactly one
            # independently printed section total.
            if node.get("kind") == "section" and node.get("code") is not None:
                section_rows = observations_by_section.get(str(node["code"]), [])
                for measure, data_year in candidates(metric, funding):
                    matches = [
                        row for row in section_rows
                        if row["lens"].get("fundingSource") == funding
                        and row["lens"].get("measure") == measure
                        and row["lens"].get("dataYear") == data_year
                    ]
                    if len(matches) == 1:
                        return matches
            return []
        return list(selected.values())

    def resolve(node: dict, funding: str, metric: str) -> int | None:
        selected = select(node, funding, metric)
        return sum(int(row["money"]["amountExact"]) for row in selected) if selected else None

    def references(node: dict, funding: str, metric: str) -> list[dict]:
        # Exactly the observation columns that supplied the value above. The
        # expenditure citation is only a row locator, never the target source.
        selected = select(node, funding, metric)
        result = []
        for observation in selected:
            source = citation_source(citations.get(observation.get("citationId")))
            if source:
                source["operand"] = {
                    "amount": int(observation["money"]["amountExact"]),
                    "currency": observation["lens"]["currency"],
                }
                source["label"] = FUNDING_NAMES[funding]
                if len(selected) > 1:
                    source["label"] += " — supporting row for calculated total"
                result.append(source)
        return result

    return resolve, references, other_basis_rows


# --------------------------------------------------------------------------
# Programme budget (PPB)
# --------------------------------------------------------------------------

class NegativeRemainder(ValueError):
    def __init__(self, amount: int):
        super().__init__(f"calculated remainder {amount:,} is below zero")
        self.amount = amount


def calculated_remainder(parent_amount: int, known: int) -> int | None:
    """The value of the one unpriced child: printed parent minus priced siblings.

    Above zero: the value. Zero: None, because a zero remainder is no evidence
    that the source prints a zero on that row. Below zero: NegativeRemainder,
    because the priced siblings then exceed their printed parent.
    """
    remainder = parent_amount - known
    if remainder < 0:
        raise NegativeRemainder(remainder)
    return remainder or None


# A remainder below zero means that the priced children of a printed parent
# add to more than the parent. The value stays unavailable; each case must be
# reviewed against the source and listed here: edition -> (node id, metric,
# funding, remainder).
REVIEWED_NEGATIVE_REMAINDERS: dict[int, tuple[tuple[str, str, str, int], ...]] = {}


def stream_states(view: dict) -> dict[str, str]:
    """The state of each funding source at the top of the tree.

    An edition that never publishes, say, extrabudgetary expenditure for its
    historical year covers a smaller scope than one that publishes all three.
    Its total is not comparable with the others, and the page has to say so.
    """
    whole = next(n for n in view["nodes"] if n["kind"] == "whole")
    return {fs: (whole["values"].get(fs) or {}).get("state", "missing")
            for fs in FUNDING_SOURCES}


def build_ppb(view: dict, financial: dict | None = None) -> dict:
    validate_section1_funding(view, financial)
    lens = view["lens"]
    year = lens["dataYear"]
    edition = lens["edition"]
    citations = view.get("citations") or []
    citations_by_id = {citation["citationId"]: citation for citation in citations}
    observations_by_id = {
        row["observationId"]: row for row in (financial or {}).get("observations", [])
    }
    financial_citations = {
        row["citationId"]: row for row in (financial or {}).get("citations", [])
    }
    derivations = {
        row["derivationId"]: row for row in (financial or {}).get("derivations", [])
    }
    expenditure_observations = {}
    for observation in (financial or {}).get("observations", []):
        lens_key = observation["lens"]
        if lens_key.get("measure") == "expenditure" and lens_key.get("dataYear") == year:
            key = (
                observation["citationId"],
                lens_key.get("fundingSource"),
                lens_key.get("currency"),
            )
            expenditure_observations.setdefault(key, []).append(observation)

    def source_for(value: dict) -> dict | None:
        primary = value.get("primarySource")
        if not primary:
            return None
        # Top-level citations receive the independently located page overlay;
        # the embedded primarySource is retained as a self-contained fallback.
        citation = citations_by_id.get(primary.get("citationId"), primary)
        return citation_source(citation)

    def derivation_sources(fact_id: str, funding: str, sign: int = 1) -> list[dict] | None:
        observation = observations_by_id.get(fact_id)
        if observation:
            citation_id = observation["citationId"]
            source = citation_source(citations_by_id.get(citation_id) or financial_citations.get(citation_id))
            if source is None:
                return None
            return [{
                **source,
                "label": f"{FUNDING_NAMES[funding]} — supporting row for calculated total",
                "operand": {
                    "amount": sign * int(observation["money"]["amountExact"]),
                    "currency": observation["lens"]["currency"],
                },
            }]
        derivation = derivations.get(fact_id)
        if not derivation or derivation["operation"] not in {"sum", "difference"}:
            return None
        refs = []
        for index, child_id in enumerate(derivation["inputFactIds"]):
            child_sign = -sign if derivation["operation"] == "difference" and index else sign
            inputs = derivation_sources(child_id, funding, child_sign)
            if inputs is None:
                return None
            refs.extend(inputs)
        return refs

    def expenditure_sources(value: dict, funding: str) -> list[dict]:
        if fact_id := (value.get("total") or {}).get("derivationId"):
            if refs := derivation_sources(fact_id, funding):
                return refs
        # Derived totals often have several sourceCitationIds and no single
        # primarySource. Retain every input instead of losing their provenance.
        primary = value.get("primarySource") or {}
        source_ids = list(dict.fromkeys(value.get("sourceCitationIds") or []))
        if primary.get("citationId") and primary["citationId"] not in source_ids:
            source_ids.append(primary["citationId"])
        refs = []
        for citation_id in source_ids:
            citation = citations_by_id.get(citation_id)
            if not citation and citation_id == primary.get("citationId"):
                citation = primary
            source = citation_source(citation)
            if source:
                observations = expenditure_observations.get((citation_id, funding, "USD"), [])
                if len(observations) == 1:
                    source["operand"] = {
                        "amount": int(observations[0]["money"]["amountExact"]),
                        "currency": "USD",
                    }
                source["label"] = FUNDING_NAMES[funding]
                if len(source_ids) > 1 or (value.get("total") or {}).get("basis") != "printed":
                    source["label"] += " — supporting row for calculated total"
                refs.append(source)
        return refs

    relationships, section_verdicts, entity_summary = entity_index(view)
    resolve_metric_value, resolve_metric_sources, other_basis_rows = metric_value_resolver(financial, view)

    # Walk the tree from the root, so that a node is always built after its
    # parent and can be given an id below its parent's.
    source_nodes = view["nodes"]
    children_of: dict[str | None, list[dict]] = {}
    for n in source_nodes:
        children_of.setdefault(n["parentTreeNodeId"], []).append(n)
    # The release lists siblings in the order of the source fascicle (A, B,
    # C Programme of work, D; subprogrammes 1..n). The panel shows the rows
    # below a budget unit in that order; the treemap keeps amount order.
    source_order = {
        n["treeNodeId"]: position
        for siblings in children_of.values()
        for position, n in enumerate(siblings)
    }
    for siblings in children_of.values():
        siblings.sort(key=lambda n: -(money(
            ((n["values"].get("total_all_sources") or {}).get("total") or {}).get("money")
        ) or 0))

    ids: dict[str, str] = {}
    used_ids: set[str] = set()
    ordered: list[dict] = []

    def walk(node: dict) -> None:
        ordered.append(node)
        for child in children_of.get(node["treeNodeId"], []):
            walk(child)

    for root in children_of.get(None, []):
        walk(root)
    assert len(ordered) == len(source_nodes), "PPB: the tree does not reach every node"

    def named_entities(node: dict) -> list[dict]:
        """The entities the release ties to this node, if it carries any."""
        return [relationships[i] for i in (node.get("entityRelationshipIds") or [])
                if i in relationships]

    nodes = []
    omitted = []
    dropped: set[str] = set()
    # Section tree id -> the one entity the release says owns that section.
    section_owner: dict[str, dict] = {}
    for n in ordered:
        # The producer retains source-control differences as auditable lineage
        # facts.  They are reconciliation controls, not expenditure, so they
        # must never become treemap tiles.
        if n.get("chartRole") == "reconciliation_control":
            assert not children_of.get(n["treeNodeId"]), (
                f"PPB {edition}: reconciliation control unexpectedly has children"
            )
            continue
        # A node without a published total cannot be drawn, and nothing below it
        # can be either: its children would have no parent to hang from, and the
        # release leaves the whole branch out of the totals above it as well.
        parent_tree_id = n["parentTreeNodeId"]
        if parent_tree_id in dropped:
            dropped.add(n["treeNodeId"])
            continue
        code = (n.get("code") or "").replace("Part ", "")
        published = {}
        for fs in FUNDING_SOURCES:
            fs_amount = money(((n["values"].get(fs) or {}).get("total") or {}).get("money"))
            if fs_amount is not None:
                published[fs] = fs_amount

        totals = n["values"].get("total_all_sources") or {}
        total_block = totals.get("total") or {}
        authoritative_amount = money(total_block.get("money"))
        funding_sum = sum(published.values()) if published else None
        amount = authoritative_amount
        amount_basis = total_block.get("basis") or "printed"
        if amount is None and funding_sum is not None:
            # A missing all-source figure is different from a printed parent
            # that disagrees with its components.  Only the former falls back
            # to a clearly labelled sum of the available funding streams.
            amount = funding_sum
            amount_basis = "derived_available_funding_sum"

        if amount is None:
            # No published total across the funding sources. Record what it does
            # publish, so that the page can name what is missing instead of
            # quietly dropping it.
            dropped.add(n["treeNodeId"])
            omitted.append({
                "kind": n["kind"],
                "code": code or None,
                "parentId": ids.get(parent_tree_id) if parent_tree_id else None,
                "label": clean_label(n["label"], code),
                "values": published,
                "reason": (
                    # The release, not necessarily the printed budget.
                    f"The source release has no combined total for this {n['kind']}."
                    if published else
                    f"The source release has no expenditure amount for this {n['kind']}."
                ),
            })
            continue

        if n["kind"] == "whole":
            label = "Programme budget"
        elif n["kind"] == "part":
            label = PART_DESCRIPTIONS.get(code, n["label"])
        else:
            label = clean_label(n["label"], code)

        tier = n["chartTier"]
        role = n["chartRole"]
        if tier == "section" and code in section_verdicts:
            # The entity dimension is built from the canonical section
            # reference. Prefer that clean title to source-view variants such
            # as "Political affairs (other)" and numbered headings.
            label = section_verdicts[code]["sectionTitle"]
        parent_tree = n["parentTreeNodeId"]
        parent_id = ids.get(parent_tree) if parent_tree else None
        if tier in ("whole", "part", "section"):
            node_id = short_id(n["treeNodeId"])
            used_ids.add(node_id)
        else:
            node_id = stable_id(parent_id or "orphan", label, used_ids)
        ids[n["treeNodeId"]] = node_id

        entry = {
            "id": node_id,
            "parentId": parent_id,
            # `tier` is the level of the chart: whole, part, section, the
            # budget-unit tier the treemap draws as tiles, and the detail rows
            # below it. `kind` stays what the fascicle calls the row, which is
            # not the same question — a budget unit is an entity in one section
            # and a generated wrapper in the next.
            "tier": tier,
            "kind": n["kind"],
            "code": code or None,
            "label": label,
            **({"order": source_order[n["treeNodeId"]]} if tier == "detail" else {}),
            "amount": amount,
            "basis": amount_basis,
            "values": published,
            "completeness": totals.get("completeness"),
            "metricValues": {
                "expenditure": published,
                **{
                    metric: {
                        funding: amount
                        for funding in FUNDING_SOURCES
                        if (
                            amount := resolve_metric_value(n, funding, metric)
                        ) is not None
                    }
                    for metric in ("approved", "proposed")
                },
            },
        }
        entry["metricSources"] = {
            metric: {
                funding: refs
                for funding in entry["metricValues"].get(metric, {})
                if (refs := resolve_metric_sources(n, funding, metric))
            }
            for metric in ("approved", "proposed")
        }
        entry["metricSources"]["expenditure"] = {
            funding: refs
            for funding in published
            if (refs := expenditure_sources(n["values"].get(funding) or {}, funding))
        }
        if authoritative_amount is not None:
            entry["allSourcesAmount"] = authoritative_amount
        if funding_sum is not None:
            entry["fundingBreakdownTotal"] = funding_sum
            if authoritative_amount is not None:
                entry["fundingDifference"] = authoritative_amount - funding_sum

        # Preserve the producer's reconciliation at every funding lens.  The
        # frontend chooses the matching record after the user filters RB/OA/XB.
        breakdowns = {}
        for funding in [*FUNDING_SOURCES, "total_all_sources"]:
            value = n["values"].get(funding) or {}
            child_amount = money((value.get("children") or {}).get("money"))
            difference = money(value.get("difference"))
            outcome = value.get("arithmeticOutcome")
            if child_amount is not None or difference is not None or outcome:
                breakdowns[funding] = {
                    "childAmount": child_amount,
                    "difference": difference,
                    "outcome": outcome or "not_testable",
                    "completeness": value.get("completeness"),
                }
        component_breakdowns = [
            breakdowns[funding]
            for funding in published
            if funding in breakdowns
            and breakdowns[funding]["childAmount"] is not None
            and breakdowns[funding]["difference"] is not None
        ]
        if published and len(component_breakdowns) == len(published):
            component_difference = sum(
                item["difference"] for item in component_breakdowns
            )
            source_flagged = any(
                item["outcome"] == "printed_source_discrepancy"
                for item in component_breakdowns
            )
            breakdowns["selected_funding_sources"] = {
                "childAmount": sum(
                    item["childAmount"] for item in component_breakdowns
                ),
                "difference": component_difference,
                "outcome": (
                    "printed_source_discrepancy"
                    if abs(component_difference) > 5000 and source_flagged
                    else "unreconciled_difference"
                    if abs(component_difference) > 5000
                    # Up to $5,000: the printed thousands do not add exactly.
                    else "rounding_difference"
                    if component_difference
                    else "exact"
                ),
                "completeness": (
                    "complete"
                    if all(
                        item.get("completeness") == "complete"
                        for item in component_breakdowns
                    )
                    else "incomplete"
                ),
            }
        if breakdowns:
            entry["breakdowns"] = breakdowns

        sources = {}
        for funding in [*FUNDING_SOURCES, "total_all_sources"]:
            source = source_for(n["values"].get(funding) or {})
            if source:
                sources[funding] = source
        if sources:
            entry["sources"] = sources
            # The unfiltered sidebar amount uses the producer's all-source
            # total. Keep the singular field for the shared PPB/PKO sidebar.
            if sources.get("total_all_sources"):
                entry["source"] = sources["total_all_sources"]
        if tier == "budget_unit":
            entry["unitType"] = n["budgetUnitType"]
            entry["role"] = role
        # A row the fascicle prints as a lump, without saying what is inside it.
        # The page draws it, and says what it is, rather than leaving a hole.
        if role == "coverage_remainder" or re.search(
            r"not itemi[sz]ed|remainder", n["label"], re.I
        ):
            entry["isRemainder"] = True

        # The entity dimension, where the edition carries one.
        named = named_entities(n)
        if tier == "section":
            verdict = section_verdicts.get(code)
            if verdict:
                entry["entityStatus"] = verdict["status"]
                entry["entityNote"] = verdict["reason"]
            owners = [e for e in named if e["relationship"] == "section_owner"]
            if verdict and verdict["status"] == "single_owner" and len(owners) == 1:
                entry["entity"] = owners[0]
                section_owner[n["treeNodeId"]] = owners[0]
        elif tier == "budget_unit":
            if len(named) == 1:
                entry["entity"] = named[0]
            elif role in ("section_scope", "programme") and parent_tree in section_owner:
                # A generated wrapper standing for the section as a whole, in a
                # section the release gives exactly one owner: the money is that
                # entity's. Say where the name came from rather than pass it off
                # as a heading the fascicle printed.
                entry["entity"] = {**section_owner[parent_tree],
                                   "relationship": "section_owner"}

        explanation = totals.get("explanation")
        if explanation:
            entry["note"] = explanation
        spm_identity = spm_node_identity(n["treeNodeId"])
        if spm_identity:
            entry["entity"] = spm_identity
        nodes.append(entry)

    reconcile_omissions(omitted, nodes, edition)

    # A generated wrapper or roll-up may not own a physical source row.  Fill
    # only those missing metric/funding cells by summing its already mapped
    # immediate children.  This is exact arithmetic over printed values and
    # keeps the expenditure hierarchy identical for every metric.
    children_by_parent: dict[str, list[dict]] = {}
    for node in nodes:
        if node["parentId"]:
            children_by_parent.setdefault(node["parentId"], []).append(node)
    def roll_up_metrics() -> None:
        for node in reversed(nodes):
            children = children_by_parent.get(node["id"], [])
            metric_values = node["metricValues"]
            for metric in PPB_METRICS:
                # Expenditure availability is owned by the source hierarchy.
                # A subset of priced children cannot establish a missing stream.
                if metric == "expenditure":
                    continue
                values = metric_values.setdefault(metric, {})
                for funding in FUNDING_SOURCES:
                    if funding in values:
                        continue
                    available = [
                        child["metricValues"].get(metric, {}).get(funding)
                        for child in children
                        if child["metricValues"].get(metric, {}).get(funding) is not None
                    ]
                    if available:
                        values[funding] = sum(available)

    roll_up_metrics()

    def metric_evidence(node: dict, metric: str, funding: str) -> list[dict]:
        direct = node.get("metricSources", {}).get(metric, {}).get(funding, [])
        if direct:
            return direct
        return [
            source
            for child in children_by_parent.get(node["id"], [])
            for source in metric_evidence(child, metric, funding)
        ]

    negative_remainders: list[tuple[str, str, str, int]] = []
    # If an authoritative parent has exactly one unpriced child for a metric,
    # the missing child's value is the exact remainder after its priced
    # siblings. This principally carries section controls into their single
    # special-purpose budget unit without changing the hierarchy.
    for node in nodes:
        children = children_by_parent.get(node["id"], [])
        for metric in PPB_METRICS:
            # Even a zero remainder is not evidence of reported expenditure.
            if metric == "expenditure":
                continue
            parent_values = node["metricValues"].get(metric, {})
            for funding, parent_amount in parent_values.items():
                missing = [
                    child for child in children
                    if funding not in child["metricValues"].get(metric, {})
                ]
                if len(missing) != 1:
                    continue
                known = sum(
                    child["metricValues"].get(metric, {}).get(funding, 0)
                    for child in children if child not in missing
                )
                try:
                    remainder = calculated_remainder(parent_amount, known)
                except NegativeRemainder as error:
                    negative_remainders.append(
                        (missing[0]["id"], metric, funding, error.amount)
                    )
                    continue
                if remainder is not None:
                    missing[0]["metricValues"].setdefault(metric, {})[funding] = remainder
                    # This is subtraction, not a printed value on the
                    # missing child's row. Preserve its parent and sibling
                    # evidence and identify it explicitly as calculated.
                    supporting = metric_evidence(node, metric, funding) + [
                        {**source, **(
                            {"operand": {**source["operand"], "amount": -source["operand"]["amount"]}}
                            if "operand" in source else {}
                        )}
                        for child in children if child not in missing
                        for source in metric_evidence(child, metric, funding)
                    ]
                    if supporting:
                        missing[0].setdefault("metricSources", {}).setdefault(metric, {})[funding] = [
                            {**ref, "label": f"{FUNDING_NAMES[funding]} — supporting reference for calculated remainder"}
                            for ref in supporting
                        ]

    unreviewed = [
        item for item in negative_remainders
        if item not in REVIEWED_NEGATIVE_REMAINDERS.get(edition, ())
    ]
    if unreviewed:
        raise AssertionError(
            f"PPB {edition}: negative calculated remainders (the priced siblings "
            f"exceed their printed parent): {unreviewed}. Review each against "
            f"the source and list it in REVIEWED_NEGATIVE_REMAINDERS."
        )

    roll_up_metrics()
    inherit_metric_sources(nodes)
    for node in nodes:
        metric_values = node["metricValues"]
        node["metricAmounts"] = {
            metric: sum(values.values())
            for metric, values in metric_values.items()
            if values
        }

    # One budget document family per edition: A/74/6 ... A/81/6, one fascicle
    # per section. The symbol of the family is what belongs in the source line.
    symbols = {re.sub(r"\s*\(.*", "", c["symbol"]).replace("_", "/") for c in citations}
    assert len(symbols) <= 1, f"PPB {edition}: several document families {symbols}"
    symbol = symbols.pop() if symbols else None
    doc_url = citations[0]["sourceDocumentUrl"] if citations else None

    states = stream_states(view)
    available = [fs for fs in FUNDING_SOURCES if states[fs] == "available"]
    partial = len(available) < len(FUNDING_SOURCES)

    if partial:
        names = " and ".join(FUNDING_NAMES[fs] for fs in available) or "no funding source"
        missing = " and ".join(FUNDING_NAMES[fs] for fs in FUNDING_SOURCES
                               if fs not in available)
        scope_label = f"Sections of the programme budget, {names} only"
        warning = (
            f"This year covers the {names} only: the budget for {edition} "
            f"(document {symbol}) publishes no {missing} expenditure for {year}. "
            f"The total is therefore much lower than the years that carry all "
            f"three funding sources, and the two are not comparable."
        )
    else:
        scope_label = "Sections of the programme budget, all funding sources"
        warning = (
            f"Expenditure in {year} as printed in the proposed programme budget "
            f"for {edition} (document {symbol}). Regular budget, other assessed "
            f"and extrabudgetary resources are added together, but not every "
            f"section publishes all three. Peacekeeping operations are a "
            f"separate budget, shown below."
        )

    if omitted:
        # "row", because what has no printed total may be a section, a component
        # or an allocation, and saying "section" for all of them would be wrong.
        listed = ", ".join(o["label"] for o in omitted)
        warning += f" {len(omitted)} row{'' if len(omitted) == 1 else 's'} " \
                   f"cannot be drawn ({listed}); see the note below."

    named_units = sum(1 for n in nodes if n["tier"] == "budget_unit" and n.get("entity"))
    all_units = sum(1 for n in nodes if n["tier"] == "budget_unit")
    if entity_summary:
        warning += (
            f" The tiles are the budget units of each section, named after the "
            f"organization the budget document ties them to where it names one: "
            f"{named_units} of {all_units} units in this year, from the "
            f"{entity_summary['entities']} organizations the release evidences "
            f"for the {edition} edition. The rest keep the heading the fascicle "
            f"prints."
        )
    else:
        warning += (
            f" The tiles are the budget units of each section: the entities the "
            f"fascicle names, and clearly labelled remainders for what it leaves "
            f"undivided. The {edition} edition has no entity dimension, so the "
            f"units carry the headings as printed."
        )

    root = next(n for n in nodes if n["tier"] == "whole")
    metric_metadata = {
        key: {
            **spec,
            "dataYear": edition + int(spec["yearOffset"]),
            "total": root["metricAmounts"].get(key, 0),
        }
        for key, spec in PPB_METRICS.items()
        if root["metricAmounts"].get(key, 0) > 0
    }
    unit_nodes = [node for node in nodes if node["tier"] == "budget_unit"]
    metric_coverage = {
        metric: sum(
            metric in node["metricAmounts"] for node in unit_nodes
        )
        for metric in metric_metadata
    }

    return {
        "meta": {
            "stream": "ppb",
            "title": "Programme budget",
            "label": view["label"],
            "edition": edition,
            "measure": lens["measure"],
            "year": year,
            "fiscalYear": str(year),
            "currency": lens["currency"],
            "total": next(n["amount"] for n in nodes if n["tier"] == "whole"),
            "metrics": metric_metadata,
            "metricCoverage": {
                "budgetUnits": len(unit_nodes),
                "byMetric": metric_coverage,
            },
            "fundingSources": FUNDING_SOURCES,
            "fundingStates": states,
            "partial": partial,
            "scopeLabel": scope_label,
            "scopeWarning": warning,
            "hierarchyProjection": view.get("hierarchyProjection"),
            "entityDimension": (
                {
                    **entity_summary,
                    "namedUnits": named_units,
                    "units": all_units,
                    "producer": view["entityDimension"]["producer"],
                    "producerGitHead": view["entityDimension"]["producerGitHead"],
                    "sourceFiles": view["entityDimension"]["sourceFiles"],
                }
                if entity_summary else None
            ),
            "documentSymbol": symbol,
            "documentUrl": doc_url,
            "omitted": omitted,
            "recostingBasis": {
                "measure": PROPOSED_STAGE_BASIS[edition],
                "label": RECOSTING_LABELS[PROPOSED_STAGE_BASIS[edition]],
                # Source rows (table, row, funding) that print a proposed value
                # only on the other basis; they carry no proposed value.
                "rowsOnOtherBasisOnly": sorted(
                    f"{table}|r{row}|{funding}" for (table, row), funding in other_basis_rows
                ),
            },
            "source": release_source(financial),
        },
        "nodes": nodes,
    }


# The release words its notes for the expenditure tree. An approved or
# proposed file names its own stage instead.
STAGE_NOTE_WORDING = (
    ("The expenditure total is source-linked;", "The {metric} total is source-linked;"),
    ("and is not treated as expenditure.", "and is not treated as part of the {metric} budget."),
)


def stage_note(note: str, metric: str) -> str:
    for old, new in STAGE_NOTE_WORDING:
        note = note.replace(old, new.format(metric=metric))
    if "expenditure" in note.casefold():
        raise ValueError(f"A {metric} note speaks of expenditure: {note!r}")
    return note


def annual_metric_payload(payload: dict, metric: str) -> dict:
    """Project one PPB edition onto the budget year named by one metric.

    Proposed year Y comes from PPB Y, approved year Y from PPB Y+1, and
    expenditure year Y from PPB Y+2. Proposed and approved intentionally expose
    only regular-budget values; OA/XB estimates are not treated as peer budget
    categories or as reliable current-year actuals.
    """
    result = copy.deepcopy(payload)
    source_edition = int(payload["meta"]["edition"])
    target_year = int(payload["meta"]["metrics"][metric]["dataYear"])
    document_symbol = payload["meta"].get("documentSymbol") or f"A/{source_edition + 54}/6"
    allowed_funding = (
        [funding for funding in FUNDING_SOURCES if payload["meta"]["fundingStates"][funding] == "available"]
        if metric == "expenditure" else ["regular_budget"]
    )

    for node in result["nodes"]:
        selected = {
            funding: amount
            for funding, amount in node.get("metricValues", {}).get(metric, {}).items()
            if funding in allowed_funding
        }
        node["values"] = selected
        node["metricValues"] = {metric: selected}
        selected_sources = {
            funding: references
            for funding, references in node.get("metricSources", {}).get(metric, {}).items()
            if funding in selected
        }
        if selected_sources:
            node["metricSources"] = {metric: selected_sources}
        else:
            node.pop("metricSources", None)
        selected_amount = sum(selected.values())
        node["metricAmounts"] = {metric: selected_amount}
        if metric != "expenditure":
            node["amount"] = selected_amount
            if node.get("note"):
                node["note"] = stage_note(node["note"], metric)
            for key in (
                "allSourcesAmount", "fundingBreakdownTotal", "fundingDifference",
                "breakdowns", "breakdown", "sources", "source",
            ):
                node.pop(key, None)

    root = next(node for node in result["nodes"] if node["parentId"] is None)
    if metric == "proposed":
        recosting = payload["meta"]["recostingBasis"]
        if recosting["measure"] == "no_recosting":
            source_note = (
                f"{target_year} proposed regular budget from PPB {source_edition} "
                f"({document_symbol}), published in {source_edition - 1}. From "
                f"{target_year} the proposed budget is not recosted."
            )
            scope_label = "Proposed regular budget"
        else:
            source_note = (
                f"{target_year} proposed regular budget from PPB {source_edition} "
                f"({document_symbol}), published in {source_edition - 1}, "
                f"{recosting['label']}."
            )
            scope_label = f"Proposed regular budget, {recosting['label']}"
    elif metric == "approved":
        source_note = (
            f"{target_year} approved regular budget, reported in PPB "
            f"{source_edition} ({document_symbol}), published in {source_edition - 1}."
        )
        scope_label = "Approved regular budget"
    else:
        source_note = (
            f"{target_year} expenditure, reported in PPB {source_edition} "
            f"({document_symbol}), published in {source_edition - 1}. "
            "Regular budget is shown by default; other assessed and "
            "extrabudgetary expenditure can be added. OA/XB estimates are not "
            "used for the proposed or approved categories."
        )
        scope_label = "Reported expenditure by funding source"

    unit_nodes = [node for node in result["nodes"] if node["tier"] == "budget_unit"]
    covered_units = sum(bool(node["values"]) for node in unit_nodes)
    metric_definition = {
        **payload["meta"]["metrics"][metric],
        "dataYear": target_year,
        "total": root["amount"] if metric == "expenditure" else root["metricAmounts"][metric],
        "sourceEdition": source_edition,
        "sourceDocument": document_symbol,
    }
    result["meta"].update({
        "label": f"{target_year} {metric} from PPB {source_edition} (USD)",
        "measure": metric,
        "year": target_year,
        "fiscalYear": str(target_year),
        "total": metric_definition["total"],
        "metrics": {metric: metric_definition},
        "metricCoverage": {
            "budgetUnits": len(unit_nodes),
            "byMetric": {metric: covered_units},
        },
        "fundingSources": allowed_funding,
        "fundingStates": payload["meta"]["fundingStates"] if metric == "expenditure" else {funding: "available" for funding in allowed_funding},
        "partial": payload["meta"]["partial"] if metric == "expenditure" else False,
        "scopeLabel": payload["meta"]["scopeLabel"] if metric == "expenditure" and payload["meta"]["partial"] else scope_label,
        "scopeWarning": payload["meta"]["scopeWarning"] if metric == "expenditure" and payload["meta"]["partial"] else source_note,
        "sourceNote": payload["meta"]["scopeWarning"] if metric == "expenditure" and payload["meta"]["partial"] else source_note,
        "sourceEdition": source_edition,
        "sourcePublicationYear": source_edition - 1,
        "sourceDocument": document_symbol,
    })
    if metric != "expenditure":
        result["meta"]["omitted"] = []
    if metric == "proposed":
        result["meta"]["basis"] = {
            "recosting": recosting["measure"],
            "label": (
                "Proposed, not recosted" if recosting["measure"] == "no_recosting"
                else f"Proposed, {recosting['label']}"
            ),
            "rowsOnOtherBasisOnly": recosting["rowsOnOtherBasisOnly"],
        }
    result["meta"].pop("recostingBasis", None)
    return result


def reconcile_omissions(omitted: list[dict], nodes: list[dict], edition: int) -> None:
    """Make meta.omitted true next to the published nodes.

    The release can carry one row per entity without an amount and a
    combined row with the amount (e.g. ECCC and RSCSL, combined
    expenditure). Such an entity is not missing: its record names the
    published node that includes it. A published sibling with the same label
    as an omitted node is a contradiction and stops the export.
    """
    for item in omitted:
        siblings = [n for n in nodes if n["parentId"] == item["parentId"]]
        label = item["label"].casefold()
        same = [n["id"] for n in siblings if n["label"].casefold() == label]
        if same:
            raise AssertionError(f"PPB {edition}: omitted {item['label']} is also published as {same}")
        parent = [n for n in nodes if n["id"] == item["parentId"] and label in n["label"].casefold()]
        containers = parent or [n for n in siblings if label in n["label"].casefold()]
        if not containers:
            continue
        if item["values"] or len(containers) > 1:
            raise AssertionError(
                f"PPB {edition}: omitted {item['label']} overlaps {[n['id'] for n in containers]}"
            )
        item["includedIn"] = containers[0]["id"]
        item["reason"] = (
            f"The source release has no separate expenditure amount for this {item['kind']}. "
            f"It is included in \"{containers[0]['label']}\"."
        )


def note_preliminary_sources(payload: dict, financial: dict) -> None:
    """Say where a figure comes from a document the release marks as preliminary.

    The release names such a document with a documentId that ends in
    " PRELIMINARY" (edition 2027: A/81/6 (Sect. 1)). Each section with a
    figure cited from it gets a note, and meta.preliminarySources lists the
    documents and sections. Values do not change.
    """
    documents = {
        d["documentId"]: d["symbol"] for d in financial["documents"]
        if d["documentId"].endswith(" PRELIMINARY")
    }
    if not documents:
        return
    nodes = {n["id"]: n for n in payload["nodes"]}

    def section_of(node: dict) -> dict | None:
        while node and node["tier"] != "section":
            node = nodes.get(node["parentId"])
        return node

    found: dict[str, set[str]] = {}
    for node in payload["nodes"]:
        section = section_of(node)
        if section is None:
            continue
        for by_funding in node.get("metricSources", {}).values():
            for rows in by_funding.values():
                for row in rows:
                    document = (row.get("sourceCellId") or "").split("|")[0]
                    if document in documents:
                        found.setdefault(document, set()).add(section["id"])
    if not found:
        return
    payload["meta"]["preliminarySources"] = []
    for document, section_ids in sorted(found.items()):
        symbol = documents[document]
        note = (
            f"The figures of this section come from a preliminary version of {symbol}, "
            "as the source release marks it. The final document can differ."
        )
        for section_id in sorted(section_ids):
            node = nodes[section_id]
            node["note"] = f"{node['note']} {note}" if node.get("note") else note
        payload["meta"]["preliminarySources"].append({
            "symbol": symbol, "documentId": document, "status": "preliminary",
            "sectionIds": sorted(section_ids), "note": note,
        })


def mark_printed_nil(payload: dict, financial: dict) -> None:
    """Flag zero values that the source prints as a dash ("–", nil).

    The release turns a printed dash into an arithmetic zero
    (valueState printed_dash_to_arithmetic_zero). The value stays 0, so sums
    stay correct; `printedNil` lists the funding sources whose 0 comes only
    from dashes, so the page can show the dash instead of "$0".
    """
    states = {o["observationId"]: o.get("valueState") for o in financial["observations"]}
    cell_state = {
        c["sourceCellId"]: states.get(c["observationId"])
        for c in financial["sourceCells"] if c.get("observationId")
    }
    metric = payload["meta"]["measure"]
    for node in payload["nodes"]:
        nil = []
        for funding, amount in node["values"].items():
            if amount != 0:
                continue
            cells = [
                source.get("sourceCellId")
                for source in node.get("metricSources", {}).get(metric, {}).get(funding, [])
            ]
            if cells and all(cell_state.get(cell) == "printed_dash_to_arithmetic_zero" for cell in cells):
                nil.append(funding)
        if nil:
            node["printedNil"] = nil
        else:
            node.pop("printedNil", None)


def prune_unpriced_nodes(payload: dict) -> None:
    """Remove nodes with no value for an approved or proposed stage.

    These stages carry the regular budget only. The expenditure tree also holds
    rows that print only other assessed or extrabudgetary amounts (for example
    the extrabudgetary subprogramme rows of Sect. 4 and Sect. 27). With no
    regular-budget value they would show as $0. A node goes when it has no
    value and no descendant with a value; `meta.prunedNodes` lists each one.
    A printed zero is a value and stays, and so does a row marked
    `notPublished`.
    """
    metric = payload["meta"]["measure"]
    assert metric in ("approved", "proposed"), f"no pruning for the {metric} stage"
    nodes = payload["nodes"]
    children: dict[str, list[dict]] = {}
    for node in nodes:
        children.setdefault(node["parentId"], []).append(node)
    keep: dict[str, bool] = {}

    def has_value(node: dict) -> bool:
        if node["id"] not in keep:
            # A row the source leaves outside the stage total stays, shown as
            # "Not published" (mark_proposed_outside_total).
            own = bool(node.get("values")) or bool(node.get("notPublished"))
            below = [has_value(child) for child in children.get(node["id"], [])]
            keep[node["id"]] = own or any(below)
        return keep[node["id"]]

    for node in nodes:
        has_value(node)
    pruned = [node for node in nodes if not keep[node["id"]]]
    root = next(node for node in nodes if node["parentId"] is None)
    assert keep[root["id"]], f"{payload['meta']['label']}: no value at all"
    payload["nodes"] = [node for node in nodes if keep[node["id"]]]
    payload["meta"]["prunedNodes"] = [
        {"id": node["id"], "parentId": node["parentId"], "label": node["label"]}
        for node in pruned
    ]
    # A parent whose only unpriced rows were removed is now complete when its
    # remaining rows add up exactly.
    lost_children = {node["parentId"] for node in pruned}
    remaining: dict[str, list[dict]] = {}
    for node in payload["nodes"]:
        remaining.setdefault(node["parentId"], []).append(node)
    for node in payload["nodes"]:
        if node["id"] not in lost_children or node["id"] not in remaining:
            continue
        breakdown = (node.get("breakdowns") or {}).get("regular_budget")
        if not breakdown:
            continue
        rows = remaining[node["id"]]
        if all("regular_budget" in row["values"] for row in rows) and breakdown["difference"] == 0:
            breakdown["completeness"] = "complete"
            node["completeness"] = "complete"

    units = [node for node in payload["nodes"] if node["tier"] == "budget_unit"]
    payload["meta"]["metricCoverage"] = {
        "budgetUnits": len(units),
        "byMetric": {metric: sum(bool(node["values"]) for node in units)},
    }


# --------------------------------------------------------------------------
# Peacekeeping (PKO)
# --------------------------------------------------------------------------

# One label per cost item across missions and years. The reports print some
# items with a different number, spelling or wording; the source row label
# stays as printed in each node's citation (source.rowLabel).
PKO_ITEM_LABELS = {
    "National Professional Officers": "National Professional Officer",
    "National Professional staff": "National Professional Officer",
    "National General Service": "National General Service staff",
    "Other supplies, services, and equipment": "Other supplies, services and equipment",
}


def pko_item_label(row_label: str) -> str:
    return PKO_ITEM_LABELS.get(row_label, row_label)


def check_pko_item_labels(payloads: dict[str, dict]) -> None:
    """Fail when two item labels differ only in case, punctuation or a final s.

    A new variant goes in PKO_ITEM_LABELS.
    """
    def key(label: str) -> str:
        words = re.sub(r"[^a-z ]", "", label.lower()).split()
        return " ".join(word.removesuffix("s") for word in words)

    labels: dict[str, set[str]] = defaultdict(set)
    for payload in payloads.values():
        for node in payload["nodes"]:
            if node["tier"] == "item":
                labels[key(node["label"])].add(node["label"])
    variants = sorted(sorted(group) for group in labels.values() if len(group) > 1)
    if variants:
        raise ValueError(f"Peacekeeping item label variants; add them to PKO_ITEM_LABELS: {variants}")

def build_pko(cycle: dict, view: dict) -> dict:
    obs = {o["observationId"]: o for o in cycle["observations"]}
    view_nodes = view["nodes"]

    # Readable ids that stay the same from one cycle to the next, so that a deep
    # link and an open sidebar survive a move of the year slider:
    # MINURSO, MINURSO~civilian_personnel, MINURSO~civilian_personnel~national-staff.
    obs = {
        key: {**o, "mission": pko_code(o["mission"])} if o.get("mission") else o
        for key, o in obs.items()
    }
    ids: dict[str, str] = {}
    used: set[str] = set()
    for n in view_nodes:
        o = obs.get(n["observationId"]) if n.get("observationId") else None
        if n["nodeId"].startswith("pko-node-root"):
            new_id = "all-missions"
        elif n["nodeId"].startswith("pko-node-mission"):
            new_id = o["mission"]
        elif n["nodeId"].startswith("pko-node-class"):
            new_id = f"{o['mission']}~{o['costClass']}"
        else:
            new_id = f"{o['mission']}~{o['costClass']}~{slug(pko_item_label(o['rowLabel']))}"
        candidate, i = new_id, 2
        while candidate in used:
            candidate, i = f"{new_id}-{i}", i + 1
        used.add(candidate)
        ids[n["nodeId"]] = candidate

    nodes = []
    for n in view_nodes:
        o = obs.get(n["observationId"]) if n.get("observationId") else None
        kind = n["nodeId"].split(":")[0].replace("pko-node-", "")
        if kind == "root":
            kind, label, code = "whole", "Peacekeeping missions", None
        elif kind == "mission":
            label, code = MISSION_NAMES.get(o["mission"], o["mission"]), o["mission"]
        elif kind == "class":
            label, code = COST_CLASS_LABELS.get(o["costClass"], o["costClass"]), o["costClass"]
        else:
            label, code = pko_item_label(o["rowLabel"]), None

        node = {
            "id": ids[n["nodeId"]],
            "parentId": ids.get(n["parentNodeId"]) if n.get("parentNodeId") else None,
            # Peacekeeping has one kind of row per level, so the tier and the
            # kind are the same thing; the field is there so that both streams
            # answer "which level of the chart is this?" the same way.
            "tier": kind,
            "kind": kind,
            "code": code,
            "label": label,
            "amount": money(n["money"]),
            "basis": n["valueBasis"],
        }
        if o:
            node["mission"] = o["mission"]
            node["costClass"] = o["costClass"]
            node["source"] = {
                "symbol": o["source"]["symbol"],
                "url": o["source"]["sourceDocumentUrl"],
                "rowLabel": o["source"]["rowLabel"],
                "columnHeader": o["source"]["columnHeader"],
                **{key: o["source"][key] for key in ("pdfPage", "pdfPages", "pageStatus", "pdfPageScope") if key in o["source"]},
            }
            if o["source"].get("pdfUrl"):
                node["source"]["url"] = o["source"]["pdfUrl"]
        nodes.append(node)

    fiscal_year = view["lens"]["fiscalYear"]
    root = next(n for n in nodes if n["parentId"] is None)
    coverage = view["coverage"]
    warning = view["scopeWarning"]
    missing = coverage.get("missingCanonicalDetail", [])
    unavailable = coverage.get("noPublishedValueForLens", [])
    if missing:
        warning += f" Mission detail is unavailable for {', '.join(missing)}; the total covers only displayed missions."
    if unavailable:
        warning += f" No amount is published for {', '.join(unavailable)} for this stage and financial year."

    return {
        "meta": {
            "stream": "pko",
            "title": "Peacekeeping operations",
            "label": f"Peacekeeping {view['lens']['measure']} {fiscal_year} (USD)",
            "cycle": view["lens"]["cycle"],
            "measure": view["lens"]["measure"],
            "year": int(fiscal_year.split("/")[0]),
            "fiscalYear": fiscal_year,
            "fiscalYearEnd": int(fiscal_year.split("/")[0]) + 1,
            "currency": view["lens"]["currency"],
            "total": root["amount"],
            "costClasses": COST_CLASS_LABELS,
            "missionNames": MISSION_NAMES,
            "partial": coverage.get("completeness") == "incomplete",
            "scopeLabel": view["scopeLabel"],
            "scopeWarning": warning,
            "coverage": coverage,
            "verification": view["verification"],
            "source": release_source(),
        },
        "nodes": nodes,
    }


# --------------------------------------------------------------------------

def check_tree(payload: dict, name: str) -> None:
    """Validate hierarchy arithmetic without turning differences into spend."""
    nodes = payload["nodes"]
    by_id = {n["id"]: n for n in nodes}
    children: dict[str, list[dict]] = {}
    for n in nodes:
        if n["parentId"]:
            assert n["parentId"] in by_id, f"{name}: orphan node {n['id']}"
            children.setdefault(n["parentId"], []).append(n)

    unaccounted = []

    def amount_for(node: dict, selected: tuple[str, ...]) -> int:
        if (
            len(selected) == len(FUNDING_SOURCES)
            and node.get("allSourcesAmount") is not None
        ):
            return node["allSourcesAmount"]
        values = node.get("values") or {}
        return sum(values.get(funding, 0) for funding in selected)

    # Every non-empty combination of the funding sources the file carries
    # (approved and proposed files carry the regular budget only).
    if payload["meta"]["stream"] == "ppb":
        file_funding = [
            funding for funding in FUNDING_SOURCES
            if funding in payload["meta"]["fundingSources"]
        ]
        selections = list(itertools.chain.from_iterable(
            itertools.combinations(file_funding, size)
            for size in range(1, len(file_funding) + 1)
        ))
    else:
        selections = [tuple()]
    for selected in selections:
        lens = "+".join(selected) if selected else "all"
        for parent_id, kids in children.items():
            parent = by_id[parent_id]
            parent_amount = (
                amount_for(parent, selected) if selected else parent["amount"]
            )
            child_sum = sum(
                amount_for(child, selected) if selected else child["amount"]
                for child in kids
            )
            diff = parent_amount - child_sum
        # Differences of a few hundred dollars come from the printed thousands.
        # The release guarantees no displayed parent/child gap above $5,000
        # without an explicit remainder row, so anything larger is a real gap
        # and must be visible here.
            if abs(diff) > 5000:
                component_records = [
                    (parent.get("breakdowns") or {}).get(funding)
                    for funding in selected
                    if funding in (parent.get("values") or {})
                ]
                declared_difference = (
                    sum(record["difference"] for record in component_records)
                    if component_records
                    and all(
                        record is not None and record.get("difference") is not None
                        for record in component_records
                    )
                    else None
                )
                explicitly_flagged = (
                    declared_difference is not None
                    and abs(declared_difference - diff) <= 5000
                    and any(
                        record.get("outcome") == "printed_source_discrepancy"
                        for record in component_records
                        if record is not None
                    )
                )
                print(
                    f"  ! {name} [{lens}]: {parent['label']} = {parent_amount:,}, "
                    f"children add to {child_sum:,} (difference {diff:,}; "
                    f"{'source flagged' if explicitly_flagged else 'UNACCOUNTED'})"
                )
                if not explicitly_flagged:
                    unaccounted.append((f"{parent_id} [{lens}]", diff))

    root = next(n for n in nodes if n["parentId"] is None)
    assert root["amount"] == payload["meta"]["total"], f"{name}: root != declared total"
    if unaccounted:
        largest = max(abs(diff) for _, diff in unaccounted)
        raise AssertionError(
            f"{name}: {len(unaccounted)} unflagged parent/child discrepancies remain; "
            f"largest absolute difference {largest:,}"
        )


def supersede_pko_payload(payloads: dict[str, dict], key: str, payload: dict) -> None:
    """Store a PKO stage view; a later release cycle supersedes an earlier one.

    The same fiscal lens can be printed in two cycles (an approved budget in
    its own cycle and again in the next). The later cycle wins, and
    meta.supersedes records each replaced view. Two views of one lens in the
    same cycle are an error.
    """
    previous = payloads.get(key)
    if previous is not None:
        old_cycle, new_cycle = previous["meta"]["cycle"], payload["meta"]["cycle"]
        if old_cycle >= new_cycle:
            raise ValueError(
                f"budget-pko-{key}: cycle {new_cycle} would replace the view of cycle {old_cycle}"
            )
        payload["meta"]["supersedes"] = [
            *previous["meta"].get("supersedes", []),
            {"cycle": old_cycle, "total": previous["meta"]["total"]},
        ]
        print(f"  budget-pko-{key}: cycle {new_cycle} supersedes cycle {old_cycle}")
    payloads[key] = payload


def prepare(release_dir: Path, *, link: bool = False) -> None:
    """Cache the complete versioned release, preserving exact source bytes.

    With `link`, each cache file is a symbolic link to the verified release
    file instead of a copy.
    """
    assert release_dir.is_dir(), f"no such directory: {release_dir}"
    checksums = release_checksums(release_dir)
    manifest_path = release_dir / "release-manifest.json"
    assert sha256(manifest_path) == checksums.get("release-manifest.json"), "release manifest checksum mismatch"
    manifest = json.loads(manifest_path.read_text())
    assert manifest["releaseId"] == RELEASE["release"], "unexpected financial release"

    def cache(relative: str, target: Path) -> None:
        source = release_dir / relative
        assert sha256(source) == checksums.get(relative), f"checksum mismatch: {relative}"
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.is_symlink() or target.exists():
            target.unlink()
        if link:
            target.symlink_to(source.resolve())
        else:
            shutil.copyfile(source, target)

    for edition in PPB_EDITIONS:
        relative = f"financial/treemaps/ppb/{edition}-expenditure-{edition - 2}-usd.json"
        cache(relative, SRC / "ppb" / f"{edition}.json")
        cache(f"financial/{edition}.json", SRC / "financial" / f"{edition}.json")
        view = json.loads((SRC / "ppb" / f"{edition}.json").read_text())
        assert view["lens"]["currency"] == "USD" and view["lens"]["measure"] == "expenditure"
        assert view.get("entityDimension"), f"PPB {edition}: missing embedded entities"
        print(f"  cached PPB {edition}: {len(view['nodes'])} nodes")
    for cycle in PKO_CYCLES:
        cache(f"financial/pko/{cycle}.json", SRC / "pko" / f"{cycle}.json")
        print(f"  cached PKO cycle {cycle}")
    cache("release-manifest.json", SRC / "release-manifest.json")
    if (SRC / "SHA256SUMS").is_symlink() or (SRC / "SHA256SUMS").exists():
        (SRC / "SHA256SUMS").unlink()
    shutil.copyfile(release_dir / "SHA256SUMS", SRC / "SHA256SUMS")
    print(f"Cached verified {RELEASE['release']} at {SRC}{' (links)' if link else ''}.")


def cache_files() -> dict[Path, str]:
    """Cache path -> release-relative path, for every file the export reads."""
    files = {SRC / "release-manifest.json": "release-manifest.json"}
    for edition in PPB_EDITIONS:
        files[SRC / "ppb" / f"{edition}.json"] = (
            f"financial/treemaps/ppb/{edition}-expenditure-{edition - 2}-usd.json"
        )
        files[SRC / "financial" / f"{edition}.json"] = f"financial/{edition}.json"
    for cycle in PKO_CYCLES:
        files[SRC / "pko" / f"{cycle}.json"] = f"financial/pko/{cycle}.json"
    return files


def verify_cache() -> None:
    """Every cached (or linked) file still has its release checksum."""
    checksums = release_checksums(SRC)
    for path, relative in cache_files().items():
        assert path.is_file(), f"missing cached release file {path}"
        assert sha256(path) == checksums.get(relative), f"checksum mismatch: {path} ({relative})"
    print(f"Verified {len(cache_files())} cached {RELEASE['release']} files against SHA256SUMS.")


def prepare_local_financial() -> None:
    """Cache each expenditure view from the sibling checkout's current build."""
    target_dir = SRC / "ppb"
    target_dir.mkdir(parents=True, exist_ok=True)
    for edition in PPB_EDITIONS:
        financial_path = (
            PROGRAMME_BUDGET_DATA / "data" / "processed" / "financial" /
            f"{edition}.json"
        )
        assert financial_path.is_file(), f"PPB {edition}: missing {financial_path}"
        financial = json.loads(financial_path.read_text())
        views = [
            view for view in financial.get("treemapViews", [])
            if view.get("lens", {}).get("edition") == edition
            and view.get("lens", {}).get("measure") == "expenditure"
            and view.get("lens", {}).get("currency") == "USD"
        ]
        assert len(views) == 1, (
            f"PPB {edition}: expected one local USD expenditure view, found {len(views)}"
        )
        target = target_dir / f"{edition}.json"
        target.write_text(json.dumps(views[0]))
        (SRC / "financial").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(financial_path, SRC / "financial" / f"{edition}.json")
        subprocess.run(
            [
                sys.executable,
                "-m",
                "pipeline.emit.ppb_entity_dimension",
                "--input",
                str(target.resolve()),
                "--output",
                str(target.resolve()),
                "--published-data-dir",
                str((PROGRAMME_BUDGET_DATA / "apps/portal/public/data").resolve()),
            ],
            cwd=PROGRAMME_BUDGET_DATA,
            check=True,
        )
        print(
            f"cached local PPB {edition} (expenditure {views[0]['lens']['dataYear']}, "
            f"{len(views[0]['nodes'])} nodes)"
        )

    pko_dir = SRC / "pko"
    pko_dir.mkdir(parents=True, exist_ok=True)
    for cycle in PKO_CYCLES:
        source = PROGRAMME_BUDGET_DATA / "data/processed/financial/pko" / f"{cycle}.json"
        assert source.is_file(), f"PKO {cycle}: missing local financial export {source}"
        shutil.copyfile(source, pko_dir / f"{cycle}.json")
        print(f"cached local PKO {cycle} with PDF citations")


def export(*, pdf_page_index: bool = True) -> None:
    assert SRC.is_dir(), (
        f"{SRC} is missing. Download the release and run:\n"
        f"    uv run python/12-export_budget_json.py --release <unpacked-release>"
    )
    verify_cache()

    expected_ppb_files = {
        f"budget-ppb-{metric}-{edition + definition['yearOffset']}.json"
        for edition in PPB_EDITIONS
        for metric, definition in PPB_METRICS.items()
    }
    # Only the stage files are written: no unprefixed compatibility copies
    # (budget-ppb-YYYY.json, budget-pko-YYYY.json).
    stale = sorted(
        path for path in OUT.glob("budget-ppb-*.json")
        if path.name not in expected_ppb_files
    ) + sorted(
        path for path in OUT.glob("budget-pko-*.json")
        if not re.fullmatch(r"budget-pko-(expenditure|approved|proposed)-\d{4}\.json", path.name)
    )
    for path in stale:
        path.unlink()
        print(f"removed {path.name} (not a stage file of a drawn edition or cycle)")

    for edition in PPB_EDITIONS:
        source_path = SRC / "ppb" / f"{edition}.json"
        view = json.loads(source_path.read_text())
        merge_split_funding_rows(view, edition, strip_reviewed_footnote_markers(view, edition))
        financial_path = SRC / "financial" / f"{edition}.json"
        assert financial_path.is_file(), f"PPB {edition}: missing released financial source"
        financial = json.loads(financial_path.read_text())
        pages, citations = apply_pdf_page_index(view, edition, required=pdf_page_index)
        apply_pdf_page_index(financial, edition, required=pdf_page_index)
        payload = build_ppb(view, financial)
        for metric in ("proposed", "approved", "expenditure"):
            annual = annual_metric_payload(payload, metric)
            apply_annual_exceptions(annual, metric, financial, citation_source)
            if metric != "expenditure":
                prune_unpriced_nodes(annual)
            if edition == 2021:
                group_a75_special_political_missions(annual, metric, financial, citation_source)
            normalize_entity_acronyms(annual, edition)
            inherit_metric_sources(annual["nodes"])
            mark_printed_nil(annual, financial)
            note_preliminary_sources(annual, financial)
            add_chf_layout(annual, financial, citation_source)
            year = annual["meta"]["year"]
            name = f"budget-ppb-{metric}-{year}"
            check_tree(annual, name)
            (OUT / f"{name}.json").write_text(json.dumps(annual, indent=2))
            print(
                f"{name}.json: {len(annual['nodes'])} nodes, "
                f"${annual['meta']['total'] / 1e9:.2f}B; "
                f"source PPB {edition} {annual['meta']['sourceDocument']}"
            )
        flag = " (partial scope)" if payload["meta"]["partial"] else ""
        print(f"  PPB {edition}: {pages}/{citations} source citations page-linked{flag} ✓")
        for o in payload["meta"]["omitted"]:
            values = ", ".join(f"{FUNDING_NAMES[k]} {v:,}" for k, v in o["values"].items())
            print(f"  - not drawn: {o['label']} — {o['reason']}"
                  f"{' It publishes ' + values + '.' if values else ''}")
    assert_page_reviews_applied()
    assert_footnote_rules_applied(set(PPB_EDITIONS))
    assert_value_corrections_applied()

    # Later editions supersede earlier observations for the same fiscal lens.
    supplement = load_supplement()
    pko_payloads = {}
    for cycle in sorted(PKO_CYCLES):
        cycle_data = json.loads((SRC / "pko" / f"{cycle}.json").read_text())
        for view in cycle_data["treemapViews"]:
            measure = view["lens"]["measure"]
            if measure not in ("expenditure", "appropriation", "proposed"):
                continue
            payload = build_pko(cycle_data, view)
            metric = "approved" if measure == "appropriation" else measure
            name = f"budget-pko-{metric}-{payload['meta']['year']}"
            check_tree(payload, name)
            supersede_pko_payload(pko_payloads, f"{metric}-{payload['meta']['year']}", payload)

    for key, view in supplement["views"].items():
        if view.get("standalone"):
            assert key.startswith("approved-") and key not in pko_payloads, key
            year = int(key.removeprefix("approved-"))
            pko_payloads[key] = build_approved_summary(year, view, supplement["documents"])
        else:
            attach_supplement(pko_payloads[key], view, supplement["documents"])

    assert set(pko_payloads) == set(supplement["views"]), "Missing peacekeeping reconciliation controls"
    check_pko_item_labels(pko_payloads)
    for key, payload in pko_payloads.items():
        name = f"budget-pko-{key}"
        check_tree(payload, name)
        (OUT / f"{name}.json").write_text(json.dumps(payload, indent=2))
        print(f"{name}: {len(payload['nodes'])} nodes, ${payload['meta']['total'] / 1e9:.2f}B")



if __name__ == "__main__":
    args = sys.argv[1:]
    if "--producer-dir" in args:
        # The programme-budget-data checkout that holds the PDF page sidecars
        # (default: the sibling checkout ../programme-budget-data).
        index = args.index("--producer-dir")
        PROGRAMME_BUDGET_DATA = Path(args[index + 1])
        assert PROGRAMME_BUDGET_DATA.is_dir(), f"no such directory: {PROGRAMME_BUDGET_DATA}"
        del args[index:index + 2]
    if "--local-financial" in args:
        prepare_local_financial()
    elif "--release" in args:
        prepare(Path(args[args.index("--release") + 1]), link="--link" in args)
    else:
        export(pdf_page_index=PDF_PAGE_INDEX_OFF_FLAG not in args)
