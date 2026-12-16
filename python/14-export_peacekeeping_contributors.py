"""Export Member State assessments for UN peacekeeping operations.

The Committee on Contributions publishes one assessment circular per mission
and peacekeeping cycle.  Each circular contains one or more 193-state tables:
ordinary assessments, credits from prior-period balances, and occasionally
additional assessments.  This exporter discovers the official circulars from
the Committee page, reads the tables from the source PDFs, applies credits as
negative ledger components, and aggregates the printed rows by Member State
and mission.

Outputs are keyed by the first year of the July-June cycle, matching the
portal's ``budget-pko-{year}.json`` convention:

    public/data/peacekeeping-contributors-2022.json  # 2022/23
    public/data/peacekeeping-contributors-2023.json  # 2023/24
    public/data/peacekeeping-contributors-2024.json  # 2024/25
    public/data/peacekeeping-contributors-2025.json  # 2025/26

The exported amount is the sum of the circulars' rightmost ``Net assessment``
column after subtracting ``Net credit`` sections.  For the United States, that
printed amount retains the share of staff-assessment credits reserved for tax
refunds, exactly as the circular's Member State row does.
"""

from __future__ import annotations

import json
import os
import re
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlencode

import pymupdf
import requests
from bs4 import BeautifulSoup, NavigableString

from utils import MEMBER_STATE_NAMES, member_state_name, parse_accounting_amount

OUT = Path("public/data")
USER_AGENT = {"User-Agent": "UN Transparency Portal data pipeline"}

ASSESSMENTS_PAGE_URL = "https://www.un.org/en/ga/contributions/peacekeeping.shtml"
PRIOR_ASSESSMENTS_PAGE_URL = "https://www.un.org/en/ga/contributions/prior.shtml"
DOCUMENT_API_URL = "https://documents.un.org/api/symbol/access"

CYCLES = {
    2022: "1 July 2022 to 30 June 2023",
    2023: "1 July 2023 to 30 June 2024",
    2024: "1 July 2024 to 30 June 2025",
    2025: "1 July 2025 to 30 June 2026",
}

HISTORICAL_MISSIONS = {
    "MINURSO",
    "MINUSCA",
    "MINUSMA",
    "MONUSCO",
    "UNDOF",
    "UNFICYP",
    "UNIFIL",
    "UNISFA",
    "UNMIK",
    "UNMISS",
    "UNSOS",
}

EXPECTED_MISSIONS = {
    2022: HISTORICAL_MISSIONS,
    2023: HISTORICAL_MISSIONS,
    2024: HISTORICAL_MISSIONS,
    2025: {
        "MINURSO",
        "MINUSCA",
        "MONUSCO",
        "UNDOF",
        "UNFICYP",
        "UNIFIL",
        "UNISFA",
        "UNMIK",
        "UNMISS",
        "UNSOH",
        "UNSOS",
    },
}

MISSION_NAME_OVERRIDES = {
    # The prior-year HTML label accidentally omits "Stabilization" even though
    # the linked statement PDFs print the mission's full official name.
    "MINUSCA": (
        "United Nations Multidimensional Integrated Stabilization Mission "
        "in the Central African Republic"
    ),
}

WRAPPED_COUNTRY_PREFIXES = {
    "Democratic People's Republic of",
    "Türkiyeb",
    "United Kingdom of Great Britain",
    "United Kingdom of Great Britain and",
    # 2025/26 credit tables (ST/ADM/SER.B/1091) wrap before "Ireland".
    "United Kingdom of Great Britain and Northern",
}


@dataclass(frozen=True)
class StatementDocument:
    period: str
    symbol: str
    url: str


@dataclass(frozen=True)
class Circular:
    cycle_year: int
    period: str
    mission_code: str
    mission_name: str
    symbol: str
    statement_documents: tuple[StatementDocument, ...] = ()

    @property
    def url(self) -> str:
        # PK-04: a mission read from Umoja statements (only while its
        # circular is not issued) links to its first statement PDF, not to
        # the index page that lists them.
        if self.statement_documents:
            return self.statement_documents[0].url
        query = urlencode({"l": "en", "s": self.symbol, "t": "pdf"})
        return f"{DOCUMENT_API_URL}?{query}"


def fetch(url: str, **kwargs) -> requests.Response:
    response = requests.get(url, headers=USER_AGENT, timeout=90, **kwargs)
    response.raise_for_status()
    return response


# Optional directory of already downloaded circulars, named like
# ST_ADM_SER_B_1058.pdf. Read-only; a missing file is fetched as before.
SOURCE_DIR = Path(os.environ["PK_SOURCE_DIR"]) if os.environ.get("PK_SOURCE_DIR") else None


def circular_pdf(symbol: str) -> bytes:
    if SOURCE_DIR is not None:
        local = SOURCE_DIR / (re.sub(r"[/.]", "_", symbol) + ".pdf")
        if local.exists():
            return local.read_bytes()
    return fetch(DOCUMENT_API_URL, params={"l": "en", "s": symbol, "t": "pdf"}).content


# Reviewed source-error corrections (DECISIONS C1, option a). Each entry names
# a printed row by circular, section, PDF page and printed name, and gives the
# Member State whose rates the row carries. Only listed rows change.
CORRECTIONS_PATH = Path("data/peacekeeping-source-corrections.json")


def load_corrections() -> dict[tuple[str, str, int, str], dict]:
    if not CORRECTIONS_PATH.exists():
        return {}
    entries = json.loads(CORRECTIONS_PATH.read_text(encoding="utf-8"))["corrections"]
    result = {}
    for entry in entries:
        key = (entry["symbol"], entry["section"], int(entry["pdf_page"]), entry["printed_name"])
        if key in result:
            raise ValueError(f"Duplicate peacekeeping source correction: {key}")
        if entry["corrected_name"] not in MEMBER_STATE_NAMES:
            raise ValueError(f"Correction target is not a Member State: {entry}")
        result[key] = entry
    return result


CORRECTIONS = load_corrections()


def load_accepted_rate_variants() -> set[tuple[str, str, int, str]]:
    """Reviewed rows whose printed peacekeeping rate differs from the same
    state's usual printed rate only in the last printed digit (rounding). The
    regular-budget rate still must match the scale; amounts are not changed."""
    if not CORRECTIONS_PATH.exists():
        return set()
    entries = json.loads(CORRECTIONS_PATH.read_text(encoding="utf-8")).get("accepted_rate_variants", [])
    return {(entry["symbol"], entry["section"], int(entry["pdf_page"]), entry["name"]) for entry in entries}


ACCEPTED_RATE_VARIANTS = load_accepted_rate_variants()
# Reviewed rows with a wrong printed peacekeeping rate but the right name and
# amount (the amount equals the usual rate's share of the section total).
PRINTED_RATE_ERRORS = {
    (entry["symbol"], entry["section"], int(entry["pdf_page"]), entry["name"])
    for entry in (json.loads(CORRECTIONS_PATH.read_text(encoding="utf-8")).get("printed_rate_errors", [])
                  if CORRECTIONS_PATH.exists() else [])
}


def apply_corrections(symbol: str, section: dict) -> list[dict]:
    """Reassign listed rows; every listed row must exist exactly as printed."""
    applied = []
    for row in section["rows"]:
        entry = CORRECTIONS.get((symbol, section["heading"], row.get("pdf_page"), row["name"]))
        if entry:
            applied.append({**entry, "gross": row["gross"], "net": row["net"]})
            row["name"] = entry["corrected_name"]
            row["source_correction"] = True
    return applied


_ROSTER_RATES: dict[int, dict[str, float]] = {}


def roster_rates(year: int) -> dict[str, float]:
    """Regular-budget scale rate per Member State for one calendar year."""
    if year not in _ROSTER_RATES:
        roster = json.loads((OUT / f"regular-budget-contributors-{year}.json").read_text())
        _ROSTER_RATES[year] = {row["name"]: float(row["assessment_rate"]) for row in roster["contributors"]}
    return _ROSTER_RATES[year]


def rate_rows(symbol: str, sections: list[dict]) -> list[dict]:
    """Printed rate pair of every row, with the scale year its section uses.

    Assessment sections use the scale of the year in which their period
    starts; credit sections return a closed period's balance on the scale of
    the year in which that period ended (the last year printed in the label).
    """
    rows = []
    for section in sections:
        years = re.findall(r"\b(20\d\d)\b", section["label"])
        if not years:
            raise ValueError(f"{symbol} section {section['heading']} label has no year: {section['label']}")
        scale_year = int(years[0] if section["kind"] == "assessment" else years[-1])
        for row in section["rows"]:
            if row["regular_budget_rate"] is None:
                continue
            rows.append({"symbol": symbol, "section": section["heading"], "kind": section["kind"],
                         "scale_year": scale_year, "pdf_page": row.get("pdf_page"), "name": row["name"],
                         "pair": (row["regular_budget_rate"], row["peacekeeping_rate"])})
    return rows


def check_row_rates(rows: list[dict]) -> None:
    """Every printed row must carry its own Member State's rates (review C-04).

    1. The printed regular-budget rate equals the scale rate of the
       section's scale year (regular-budget-contributors-{year}.json).
    2. The (regular-budget, peacekeeping) rate pair equals the pair that the
       other circulars of the cycle print most often for that state, kind of
       section and scale year. A shifted or swapped row carries a
       neighbour's pair and fails, also when two states share one scale rate.
    Fails loudly with each row's location; reviewed rows go in CORRECTIONS_PATH.
    """
    problems = []
    groups: dict[tuple, Counter] = defaultdict(Counter)
    for row in rows:
        groups[(row["name"], row["kind"], row["scale_year"])][row["pair"]] += 1
    for row in rows:
        expected = roster_rates(row["scale_year"])[row["name"]]
        usual, count = groups[(row["name"], row["kind"], row["scale_year"])].most_common(1)[0]
        key = (row["symbol"], row["section"], row["pdf_page"], row["name"])
        rounding = row["pair"][0] == usual[0] and (
            (key in ACCEPTED_RATE_VARIANTS and abs(row["pair"][1] - usual[1]) <= 0.0005)
            or key in PRINTED_RATE_ERRORS)
        if abs(row["pair"][0] - expected) > 0.0005 or (row["pair"] != usual and count > 1 and not rounding):
            problems.append({key: row[key] for key in ("symbol", "section", "pdf_page", "name", "pair")}
                            | {"scale_rate": expected, "usual_pair": usual})
    if problems:
        raise ValueError(
            f"{len(problems)} rows carry another Member State's rates: {problems}. Review the source "
            f"and list each row in {CORRECTIONS_PATH}."
        )


def compact(value: str) -> str:
    return " ".join(value.split())


def canonical_country(value: str) -> str:
    """Roster name through the shared Member State map (python/utils.py).

    Footnote letters printed after a name ("Türkiyeb", "Netherlands (Kingdom
    of the)c", "Bolivia a/") are dropped only when the rest is a Member State.
    Other labels (wrapped prefixes, totals) are returned unchanged.
    """
    name = compact(value).replace("\u2019", "'").replace("*", "")
    name = re.sub(r"\s+[a-z]/$", "", name)
    if name.startswith("Netherlands (Kingdom of"):
        # Printed wrapped over two lines, sometimes with a footnote letter.
        name = "Netherlands (Kingdom of the)"
    state = member_state_name(name)
    if state is None and re.search(r"[a-z]$", name):
        state = member_state_name(name[:-1])
    return state or name


def mission_code(heading: str) -> str:
    match = re.search(r"\(([A-Z]+)\)\s*$", heading)
    if not match:
        raise ValueError(f"Mission heading has no terminal acronym: {heading!r}")
    return match.group(1)


def discover_prior_circulars() -> list[Circular]:
    """Discover the 2025/26 statement PDFs from the prior-year index.

    Only used for missions whose 2025/26 circular is not yet listed on the
    main assessment index (see ``discover_circulars``).
    """
    soup = BeautifulSoup(fetch(PRIOR_ASSESSMENTS_PAGE_URL).text, "html.parser")
    heading = next(
        (
            item
            for item in soup.find_all("h5")
            if compact(item.get_text(" ", strip=True)) == "Peacekeeping Operations"
        ),
        None,
    )
    mission_list = heading.find_next_sibling("ul") if heading else None
    if mission_list is None:
        raise ValueError("Prior assessment index has no peacekeeping mission list")

    circulars: list[Circular] = []
    for item in mission_list.find_all("li"):
        # The source HTML has several unclosed outer <li> elements. Reading
        # only direct text nodes identifies each mission reliably without
        # accidentally attaching later missions' statement links.
        label = compact(
            " ".join(
                str(child) for child in item.contents if isinstance(child, NavigableString)
            )
        )
        match = re.search(
            r"Assessment of Member States' contributions for the\s+financing of\s+"
            r"(?:the\s+)?(.+?)\s+\(([A-Z]+)\)\s*$",
            label,
        )
        if not match:
            continue
        name, code = match.groups()
        statement_list = item.find("ul", recursive=False)
        if statement_list is None:
            raise ValueError(f"{code} has no statement-document list")

        documents: list[StatementDocument] = []
        for link in statement_list.find_all("a"):
            parent_text = compact(link.parent.get_text(" ", strip=True))
            symbol_match = re.search(r"ST/ADM/SER\.B/\d+", parent_text, re.IGNORECASE)
            if not symbol_match:
                raise ValueError(f"{code} statement link has no circular symbol")
            documents.append(
                StatementDocument(
                    period=compact(link.get_text(" ", strip=True)),
                    symbol=symbol_match.group(0).upper(),
                    url=requests.utils.requote_uri(
                        requests.compat.urljoin(PRIOR_ASSESSMENTS_PAGE_URL, link["href"])
                    ),
                )
            )

        symbols = {document.symbol for document in documents}
        if len(symbols) != 1:
            raise ValueError(f"{code} statement links disagree on symbol: {sorted(symbols)}")
        circulars.append(
            Circular(
                cycle_year=2025,
                period=CYCLES[2025],
                mission_code=code,
                mission_name=MISSION_NAME_OVERRIDES.get(code, name),
                symbol=symbols.pop(),
                statement_documents=tuple(documents),
            )
        )
    return circulars


def discover_circulars() -> dict[int, list[Circular]]:
    """Discover the target cycles from the official assessment index."""
    soup = BeautifulSoup(fetch(ASSESSMENTS_PAGE_URL).text, "html.parser")
    by_period = {period: year for year, period in CYCLES.items()}
    result: dict[int, list[Circular]] = {year: [] for year in CYCLES}

    for heading in soup.find_all("h5"):
        name = compact(heading.get_text(" ", strip=True))
        table = heading.find_next_sibling("table")
        if table is None:
            continue
        try:
            code = mission_code(name)
        except ValueError:
            continue

        for row in table.find_all("tr"):
            cells = [compact(cell.get_text(" ", strip=True)) for cell in row.find_all("td")]
            if len(cells) != 2 or cells[0] not in by_period:
                continue
            symbol_match = re.search(r"ST/ADM/SER\.B/\d+", cells[1], re.IGNORECASE)
            if not symbol_match:
                raise ValueError(f"{name} {cells[0]} has no assessment symbol")
            year = by_period[cells[0]]
            result[year].append(
                Circular(
                    cycle_year=year,
                    period=cells[0],
                    mission_code=code,
                    mission_name=re.sub(r"\s*\([A-Z]+\)\s*$", "", name),
                    symbol=symbol_match.group(0).upper(),
                )
            )

    # The issued 2025/26 circulars replace the provisional Umoja statements
    # with the same symbol (same Member State amounts). A mission without an
    # issued circular keeps its statements and their own symbol.
    issued = {circular.mission_code: circular for circular in result[2025]}
    for statement in discover_prior_circulars():
        circular = issued.get(statement.mission_code)
        if circular is None:
            result[2025].append(statement)
        elif circular.symbol != statement.symbol:
            raise ValueError(
                f"2025 {statement.mission_code}: circular {circular.symbol} and "
                f"statements {statement.symbol} disagree"
            )

    for year, circulars in result.items():
        codes = [circular.mission_code for circular in circulars]
        symbols = [circular.symbol for circular in circulars]
        expected = EXPECTED_MISSIONS[year]
        if set(codes) != expected:
            missing = sorted(expected - set(codes))
            extra = sorted(set(codes) - expected)
            raise ValueError(f"{year} mission index mismatch; missing={missing}, extra={extra}")
        if len(codes) != len(set(codes)):
            raise ValueError(f"{year} mission index contains duplicate mission codes")
        if len(symbols) != len(set(symbols)):
            raise ValueError(f"{year} mission index contains duplicate document symbols")

    return result


def group_words_by_line(page: pymupdf.Page) -> list[list[tuple]]:
    """Return PDF words grouped by their visual baseline."""
    groups: list[list[tuple]] = []
    baselines: list[float] = []
    for word in sorted(page.get_text("words"), key=lambda item: (item[1], item[0])):
        if not groups or abs(baselines[-1] - word[1]) > 0.8:
            groups.append([word])
            baselines.append(word[1])
        else:
            groups[-1].append(word)
    return [sorted(words, key=lambda item: item[0]) for words in groups]


def parse_integer_words(words: list[tuple]) -> int | None:
    """Parse one visually separated integer, including accounting parentheses."""
    text = "".join(word[4] for word in sorted(words, key=lambda item: item[0]))
    if not text.strip():
        return None
    # Circular tables: a dash is no printed figure (credit rows omit zeros).
    return parse_accounting_amount(text, dash="unknown")


def parse_summary_totals(document: pymupdf.Document) -> dict[str, int] | None:
    """Read the final gross/net assessment totals from the section-I summary."""
    for page in document[:3]:
        if "Summary of assessments" not in page.get_text():
            continue
        for words in group_words_by_line(page):
            if not words or words[0][4] != "Total" or words[0][0] >= 100:
                continue
            # Layouts differ (UNFICYP adds voluntary Cyprus/Greece columns).
            # Numeric tokens within one amount are at most 16 points apart;
            # adjacent amount columns are at least 19 points apart. The final
            # two visual groups are always gross and net assessment.
            numbers = sorted(
                [word for word in words[1:] if re.fullmatch(r"[\d,]+", word[4])],
                key=lambda word: word[0],
            )
            groups: list[list[tuple]] = []
            for word in numbers:
                if not groups or word[0] - groups[-1][-1][0] > 18:
                    groups.append([word])
                else:
                    groups[-1].append(word)
            if len(groups) < 2:
                continue
            gross = parse_integer_words(groups[-2])
            net = parse_integer_words(groups[-1])
            if gross is not None and net is not None:
                return {"gross": gross, "net_before_us_tax_credit": net}
    return None


def parse_member_row(words: list[tuple]) -> dict | None:
    """Parse one Member State row using the stable visual column bands."""
    rate_words = [word for word in words if 220 <= word[0] < 300]
    share_words = [word for word in words if 300 <= word[0] < 365]
    if len(rate_words) != 1 or len(share_words) != 1:
        return None
    if not re.fullmatch(r"\d+\.\d{2,3}", rate_words[0][4]):
        return None
    if not re.fullmatch(r"\d+\.\d{3,4}", share_words[0][4]):
        return None

    name = canonical_country(" ".join(word[4] for word in words if word[0] < 220))
    if not name or name in {"Subtotal", "Total"}:
        return None
    gross = parse_integer_words([word for word in words if 365 <= word[0] < 440])
    net = parse_integer_words([word for word in words if word[0] >= 500])
    if gross is None or net is None:
        return None

    return {
        "name": name,
        "regular_budget_rate": float(rate_words[0][4]),
        "peacekeeping_rate": float(share_words[0][4]),
        "gross": gross,
        "net": net,
        "basis": "printed_member_state_row",
    }


def parse_section_total(words: list[tuple]) -> dict | None:
    """Parse the final total row of one Member State table."""
    label = compact(" ".join(word[4] for word in words if word[0] < 220))
    if label != "Total":
        return None
    gross = parse_integer_words([word for word in words if 365 <= word[0] < 440])
    net = parse_integer_words([word for word in words if word[0] >= 500])
    if gross is None or net is None:
        return None
    regular_rate = "".join(word[4] for word in words if 220 <= word[0] < 300)
    peacekeeping_rate = "".join(word[4] for word in words if 300 <= word[0] < 365)
    return {
        "regular_budget_rate": (
            float(regular_rate) if re.fullmatch(r"\d+\.\d+", regular_rate) else None
        ),
        "peacekeeping_rate": (
            float(peacekeeping_rate)
            if re.fullmatch(r"\d+\.\d+", peacekeeping_rate)
            else None
        ),
        "gross": gross,
        "net": net,
    }


def parse_statement_amount(value: str) -> int | None:
    """Parse a monetary token in the compact Umoja statement layout."""
    token = value.strip()
    if token not in {"-", "–", "—"} and not re.fullmatch(r"\(?[\d,]+\)?", token):
        return None  # Not an amount token (a name or a rate).
    # Umoja statements print a dash for a nil amount.
    return parse_accounting_amount(token, dash="zero")


def parse_statement_member_row(words: list[tuple]) -> dict | None:
    """Parse one row from the 2025/26 Umoja assessment statements.

    The 20 source PDFs use several horizontal layouts, so their semantic token
    order is more stable than fixed x-coordinate bands: country, level, three
    percentage fields, then gross/staff/net amounts. The United States row
    replaces its staff amount with an ``a/`` footnote marker, hence gross and
    net are selected as the first and last monetary tokens.
    """
    tokens = [word[4] for word in words]
    level_index = next(
        (
            index
            for index, token in enumerate(tokens)
            if re.fullmatch(r"[A-J](?:\d)?", token)
        ),
        None,
    )
    if level_index is None or level_index == 0:
        return None

    rate_indexes = [
        index
        for index, token in enumerate(tokens[level_index + 1 :], level_index + 1)
        if re.fullmatch(r"\d+\.\d+", token)
    ]
    if len(rate_indexes) != 3 or rate_indexes != list(
        range(rate_indexes[0], rate_indexes[0] + 3)
    ):
        return None

    amounts = [
        parsed
        for token in tokens[rate_indexes[-1] + 1 :]
        if (parsed := parse_statement_amount(token)) is not None
    ]
    if len(amounts) < 2:
        return None
    return {
        "name": canonical_country(" ".join(tokens[:level_index])),
        "regular_budget_rate": float(tokens[rate_indexes[0]]),
        "peacekeeping_rate": float(tokens[rate_indexes[2]]),
        "gross": amounts[0],
        "net": amounts[-1],
        "basis": "printed_member_state_row",
    }


def parse_statement_total(words: list[tuple]) -> dict | None:
    """Parse a statement's final unlabelled gross/staff/net total row."""
    tokens = [word[4] for word in words]
    if any(re.fullmatch(r"[A-J](?:\d)?", token) for token in tokens):
        return None
    if any(re.fullmatch(r"\d+\.\d+", token) for token in tokens):
        return None
    amounts = [
        parsed
        for token in tokens
        if (parsed := parse_statement_amount(token)) is not None
    ]
    if len(amounts) != 3:
        return None
    return {"gross": amounts[0], "net": amounts[-1]}


def parse_statement_document(
    circular: Circular, source: StatementDocument, heading_offset: int
) -> list[dict]:
    """Parse every assessment/credit statement in one linked 2025/26 PDF."""
    response = fetch(source.url)
    document = pymupdf.open(stream=response.content, filetype="pdf")
    first_page = compact(document[0].get_text())
    # Several source sheets leave the Mission field blank, omit the acronym,
    # or use a slightly different expansion of it. The document ID is printed
    # consistently and is also repeated beside every link on the source index.
    if circular.symbol not in first_page:
        raise ValueError(
            f"{source.url} title does not match {circular.mission_code} {circular.symbol}"
        )

    sections: list[dict] = []
    current: dict | None = None
    for page_number, page in enumerate(document, 1):
        page_text = compact(page.get_text())
        if "Mission:" in page_text:
            mandate_text = page_text.split("Mandate:", 1)[-1].split("Rates:", 1)[0]
            dates = re.findall(r"\d{1,2}-[A-Za-z]{3}-\d{4}", mandate_text)
            if not dates:
                raise ValueError(f"{source.url} page {page_number} has no mandate date")
            # Credit sheets describe only the historical balance cutoff rather
            # than a from/to assessment range. Keep that semantic fallback in
            # addition to the heading because not every rendered sheet exposes
            # the heading consistently to text extraction.
            kind = (
                "credit"
                if "CREDIT FROM" in page_text or len(dates) == 1
                else "assessment"
            )
            statement_period = " to ".join(dates)
            current = {
                "heading": chr(ord("A") + heading_offset + len(sections)),
                "label": (
                    f"Credit at {statement_period}"
                    if kind == "credit"
                    else f"Assessment for {statement_period}"
                ),
                "kind": kind,
                "rows": [],
                "pages": [],
                "source_total": None,
                "source_period": source.period,
                "statement_period": statement_period,
                "source_url": source.url,
            }
            sections.append(current)

        if current is None:
            raise ValueError(f"{source.url} page {page_number} precedes its statement header")
        current["pages"].append(page_number)
        for words in group_words_by_line(page):
            row = parse_statement_member_row(words)
            if row:
                row["pdf_page"] = page_number
                current["rows"].append(row)
                continue
            source_total = parse_statement_total(words)
            if source_total:
                current["source_total"] = source_total

    for section in sections:
        section["source_file_page_count"] = len(document)
    return sections


def parse_statement_circular(circular: Circular) -> dict:
    """Parse and aggregate the prior page's 2025/26 statement PDFs."""
    sections: list[dict] = []
    for source in circular.statement_documents:
        sections.extend(parse_statement_document(circular, source, len(sections)))
    corrections = [entry for section in sections for entry in apply_corrections(circular.symbol, section)]
    printed_rates = rate_rows(circular.symbol, sections)

    reference_names: set[str] | None = None
    signed_by_country: dict[str, dict[str, int]] = defaultdict(
        lambda: {"gross": 0, "net": 0}
    )
    section_output: list[dict] = []
    assessment_periods: set[str] = set()
    for section in sections:
        rows = section.pop("rows")
        names = [row["name"] for row in rows]
        duplicates = sorted(name for name, count in Counter(names).items() if count > 1)
        if duplicates:
            raise ValueError(
                f"{circular.symbol} {section['source_period']} duplicates {duplicates}"
            )
        name_set = set(names)
        if section["kind"] == "assessment":
            if len(rows) != 193:
                raise ValueError(
                    f"{circular.symbol} {section['statement_period']}: expected 193 "
                    f"states, found {len(rows)}"
                )
            if section["statement_period"] in assessment_periods:
                raise ValueError(
                    f"{circular.symbol} duplicates assessment period "
                    f"{section['statement_period']}"
                )
            assessment_periods.add(section["statement_period"])
            if reference_names is None:
                reference_names = name_set
            elif name_set != reference_names:
                raise ValueError(
                    f"{circular.symbol} assessment country set differs for "
                    f"{section['statement_period']}"
                )
        elif reference_names is not None and not name_set.issubset(reference_names):
            raise ValueError(
                f"{circular.symbol} credit contains unknown states: "
                f"{sorted(name_set - reference_names)}"
            )

        regular_rate_total = sum(row["regular_budget_rate"] for row in rows)
        peacekeeping_rate_total = sum(row["peacekeeping_rate"] for row in rows)
        if len(rows) == 193:
            if abs(regular_rate_total - 100) > 0.001:
                raise ValueError(
                    f"{circular.symbol} {section['statement_period']} regular rates "
                    f"total {regular_rate_total}"
                )
            if abs(peacekeeping_rate_total - 100) > 0.001:
                raise ValueError(
                    f"{circular.symbol} {section['statement_period']} peacekeeping "
                    f"rates total {peacekeeping_rate_total}"
                )

        source_total = section["source_total"]
        if source_total is None:
            raise ValueError(
                f"{circular.symbol} {section['statement_period']} has no total row"
            )
        row_gross = sum(row["gross"] for row in rows)
        row_net = sum(row["net"] for row in rows)
        if row_gross != source_total["gross"] or row_net != source_total["net"]:
            raise ValueError(
                f"{circular.symbol} {section['statement_period']} row sum does not "
                f"match source total: rows=({row_gross}, {row_net}), "
                f"source={source_total}"
            )

        sign = -1 if section["kind"] == "credit" else 1
        for row in rows:
            signed_by_country[row["name"]]["gross"] += sign * row["gross"]
            signed_by_country[row["name"]]["net"] += sign * row["net"]
        section_output.append(
            {
                **section,
                "member_pages": {row["name"]: row["pdf_page"] for row in rows if row.get("pdf_page")},
                "member_amounts": {
                    row["name"]: {"gross": row["gross"], "net": row["net"]}
                    for row in rows
                },
                "sign": sign,
                "contributor_count": len(rows),
                "omitted_zero_credit_rows": (
                    193 - len(rows) if section["kind"] == "credit" else 0
                ),
                "rates_complete": True,
                "regular_budget_rate_total": round(regular_rate_total, 4),
                "peacekeeping_rate_total": round(peacekeeping_rate_total, 4),
                "rate_total_matches_printed": True,
                "rate_anomalies": [],
                "unitemized_in_source": None,
                "gross": sign * row_gross,
                "net": sign * row_net,
            }
        )

    if reference_names is None:
        raise ValueError(f"{circular.symbol} contains no assessment statements")
    missing_contributors = reference_names - set(signed_by_country)
    if missing_contributors:
        raise ValueError(
            f"{circular.symbol} has no ledger entries for {sorted(missing_contributors)}"
        )
    contributors = {
        name: {"gross": values["gross"], "net": values["net"]}
        for name, values in signed_by_country.items()
    }
    gross = sum(value["gross"] for value in contributors.values())
    net = sum(value["net"] for value in contributors.values())
    return {
        "mission_code": circular.mission_code,
        "mission_name": circular.mission_name,
        "symbol": circular.symbol,
        "url": circular.url,
        "page_count": sum(
            section["source_file_page_count"]
            for section in section_output
            if section["pages"][0] == 1
        ),
        # The statements print no circular summary: the net total before the
        # United States tax credit is not printed. Their section totals
        # (checked above) equal the row sums, which include that credit.
        "summary": {"gross": gross, "net_before_us_tax_credit": None},
        "sections": section_output,
        "statement_documents": [
            {"period": source.period, "symbol": source.symbol, "url": source.url}
            for source in circular.statement_documents
        ],
        "contributors": contributors,
        "source_corrections": corrections,
        "printed_rates": printed_rates,
        # The statements have no separate summary: their total is the row sum.
        "gross_matches_summary": True,
    }


def parse_circular(circular: Circular) -> dict:
    """Parse and validate every signed Member State table in one circular."""
    if circular.statement_documents:
        return parse_statement_circular(circular)
    document = pymupdf.open(stream=circular_pdf(circular.symbol), filetype="pdf")
    first_page = compact(document[0].get_text())
    if circular.mission_code not in first_page or circular.period not in first_page:
        raise ValueError(f"{circular.symbol} title does not match {circular.mission_code} {circular.period}")

    sections: list[dict] = []
    current: dict | None = None
    for page_number, page in enumerate(document, 1):
        page_text = compact(page.get_text())
        section_match = re.search(
            r"\b([A-Z])\.\s+((?:Assessment|Credit).+?)\s+Regular budget scale",
            page_text,
        )
        if section_match:
            heading, label = section_match.groups()
            current = {
                "heading": heading,
                "label": label,
                "kind": "credit" if label.startswith("Credit") else "assessment",
                "rows": [],
                "pages": [],
                "source_total": None,
            }
            sections.append(current)

        if current is None or "Regular budget scale" not in page_text:
            continue
        if "Net assessment" not in page_text and "Net credit" not in page_text:
            continue
        current["pages"].append(page_number)
        pending_name: list[str] = []
        raised_name: list[tuple] = []
        for words in group_words_by_line(page):
            source_total = parse_section_total(words)
            if source_total:
                current["source_total"] = source_total
                continue
            # A footnote letter after a name ("Naurub" in ST/ADM/SER.B/1086
            # and 1090) can lift the name above the baseline of its figures.
            # Join that name-only line with the next line only when the next
            # line has figures and no name of its own.
            if raised_name and not any(word[0] < 220 for word in words):
                words = raised_name + words
            raised_name = []
            row = parse_member_row(words)
            if row is None and pending_name and current["kind"] == "credit":
                # In some sparse credit tables the wrapped United Kingdom row
                # prints its rates on neither visual line, but still prints
                # the three monetary columns on the continuation line.
                gross = parse_integer_words(
                    [word for word in words if 365 <= word[0] < 440]
                )
                net = parse_integer_words([word for word in words if word[0] >= 500])
                if gross is not None and net is not None:
                    continuation_name = [word[4] for word in words if word[0] < 220]
                    row = {
                        "name": canonical_country(
                            " ".join([*pending_name, *continuation_name])
                        ),
                        "regular_budget_rate": None,
                        "peacekeeping_rate": None,
                        "gross": gross,
                        "net": net,
                        "basis": "printed_member_state_row",
                    }
                    pending_name = []
            if row:
                if pending_name:
                    row["name"] = canonical_country(
                        " ".join([*pending_name, row["name"]])
                    )
                    pending_name = []
                row["pdf_page"] = page_number
                current["rows"].append(row)
                continue

            # The United Kingdom wraps after "and" in this narrow column in
            # some templates. Preserve a name-only line and prepend it to the
            # following numeric row. Table headers and footnotes are excluded.
            name_words = [word[4] for word in words if word[0] < 220]
            name_text = compact(" ".join(name_words))
            normalized_prefix = name_text.replace("\u2019", "'")
            if normalized_prefix in WRAPPED_COUNTRY_PREFIXES:
                pending_name = name_words
            elif (
                name_words
                and len(name_words) == len(words)
                and canonical_country(name_text) in MEMBER_STATE_NAMES
            ):
                raised_name = words

    if not sections:
        raise ValueError(f"{circular.symbol} contains no Member State tables")
    corrections = [entry for section in sections for entry in apply_corrections(circular.symbol, section)]
    printed_rates = rate_rows(circular.symbol, sections)

    reference_names: set[str] | None = None
    signed_by_country: dict[str, dict[str, int]] = defaultdict(lambda: {"gross": 0, "net": 0})
    section_output: list[dict] = []
    for section in sections:
        rows = section.pop("rows")
        names = [row["name"] for row in rows]
        duplicates = sorted(name for name, count in Counter(names).items() if count > 1)
        if duplicates:
            raise ValueError(f"{circular.symbol} section {section['heading']} duplicates {duplicates}")
        name_set = set(names)
        unitemized: dict | None = None
        if reference_names is None and len(rows) != 193:
            raise ValueError(
                f"{circular.symbol} first section: expected 193 states, found {len(rows)}"
            )
        if reference_names is None:
            reference_names = name_set
        elif not name_set.issubset(reference_names):
            extra = sorted(name_set - reference_names)
            raise ValueError(
                f"{circular.symbol} section {section['heading']} has unknown states: {extra}"
            )
        elif section["kind"] == "assessment" and name_set != reference_names:
            missing = sorted(reference_names - name_set)
            if len(missing) != 1 or section["source_total"] is None:
                raise ValueError(
                    f"{circular.symbol} assessment section {section['heading']} "
                    f"omits states: {missing}"
                )
            # The printed total includes a Member State that has no printed
            # row (ST/ADM/SER.B/1044, section E, omits Zimbabwe). Its amount is
            # not printed, so it is not attributed to that Member State: the
            # difference stays a section balance, "not itemized in the source".
            unitemized_gross = section["source_total"]["gross"] - sum(
                row["gross"] for row in rows
            )
            unitemized_net = section["source_total"]["net"] - sum(
                row["net"] for row in rows
            )
            if unitemized_gross <= 0 or unitemized_net <= 0:
                raise ValueError(
                    f"{circular.symbol} section {section['heading']} omits "
                    f"{missing[0]} but its printed total leaves no positive balance: "
                    f"gross={unitemized_gross}, net={unitemized_net}"
                )
            unitemized = {
                "gross": unitemized_gross,
                "net": unitemized_net,
                "member_states_without_row": missing,
            }

        complete_rates = all(
            row["regular_budget_rate"] is not None
            and row["peacekeeping_rate"] is not None
            for row in rows
        )
        regular_rate_total = sum(
            row["regular_budget_rate"] or 0 for row in rows
        )
        peacekeeping_rate_total = sum(
            row["peacekeeping_rate"] or 0 for row in rows
        )
        rate_anomalies: list[dict] = []
        if len(rows) == 193 and complete_rates:
            if abs(regular_rate_total - 100) > 0.001:
                raise ValueError(
                    f"{circular.symbol} section {section['heading']} regular rates do not total 100%"
                )
            if abs(peacekeeping_rate_total - 100) > 0.01:
                # Keep a source-level inconsistency visible without changing
                # the printed assessment amounts. ST/ADM/SER.B/1065, section
                # B, for example prints 27.8908% for the United States even
                # though its $2,715,387 row is 26.9493% of the section total.
                # The printed total still says 100.0000% and all dollar rows
                # reconcile, so the percentage is metadata, not an input to
                # the exported assessment amount.
                for row in rows:
                    implied_rate = 100 * row["gross"] / section["source_total"]["gross"]
                    difference = row["peacekeeping_rate"] - implied_rate
                    if abs(difference) > 0.02:
                        rate_anomalies.append(
                            {
                                "contributor": row["name"],
                                "printed_peacekeeping_rate": row["peacekeeping_rate"],
                                "implied_rate_from_gross_amount": round(implied_rate, 4),
                                "difference_percentage_points": round(difference, 4),
                            }
                        )
                if not rate_anomalies:
                    raise ValueError(
                        f"{circular.symbol} section {section['heading']} peacekeeping "
                        f"rates total {peacekeeping_rate_total}, but no row explains the mismatch"
                    )

        sign = -1 if section["kind"] == "credit" else 1
        for row in rows:
            signed_by_country[row["name"]]["gross"] += sign * row["gross"]
            signed_by_country[row["name"]]["net"] += sign * row["net"]

        signed_section_gross = sign * (
            sum(row["gross"] for row in rows) + (unitemized["gross"] if unitemized else 0)
        )
        signed_section_net = sign * (
            sum(row["net"] for row in rows) + (unitemized["net"] if unitemized else 0)
        )
        if section["source_total"] is None:
            raise ValueError(
                f"{circular.symbol} section {section['heading']} has no parseable total row"
            )
        if (
            abs(signed_section_gross) != section["source_total"]["gross"]
            or abs(signed_section_net) != section["source_total"]["net"]
        ):
            raise ValueError(
                f"{circular.symbol} section {section['heading']} row sum does not "
                f"match its printed total: rows=({abs(signed_section_gross)}, "
                f"{abs(signed_section_net)}), source={section['source_total']}"
            )

        section_output.append(
            {
                **section,
                "member_pages": {row["name"]: row["pdf_page"] for row in rows if row.get("pdf_page")},
                "member_amounts": {
                    row["name"]: {"gross": row["gross"], "net": row["net"]}
                    for row in rows
                },
                "sign": sign,
                "contributor_count": len(rows),
                "omitted_zero_credit_rows": (
                    193 - len(rows) if section["kind"] == "credit" else 0
                ),
                "rates_complete": complete_rates,
                "regular_budget_rate_total": round(regular_rate_total, 4),
                "peacekeeping_rate_total": round(peacekeeping_rate_total, 4),
                "rate_total_matches_printed": not rate_anomalies,
                "rate_anomalies": rate_anomalies,
                "unitemized_in_source": unitemized,
                "gross": signed_section_gross,
                "net": signed_section_net,
            }
        )

    contributors = {
        name: {"gross": values["gross"], "net": values["net"]}
        for name, values in signed_by_country.items()
    }
    unitemized_sections = [
        section for section in section_output if section["unitemized_in_source"]
    ]
    parsed_gross = sum(value["gross"] for value in contributors.values()) + sum(
        section["sign"] * section["unitemized_in_source"]["gross"]
        for section in unitemized_sections
    )
    summary = parse_summary_totals(document)
    if summary is None:
        raise ValueError(f"{circular.symbol} has no parseable section-I total row")
    if parsed_gross != summary["gross"]:
        raise ValueError(
            f"{circular.symbol} gross total mismatch: rows={parsed_gross}, "
            f"summary={summary['gross']}, sections="
            f"{[(item['heading'], item['gross']) for item in section_output]}"
        )

    parsed_net = sum(value["net"] for value in contributors.values()) + sum(
        section["sign"] * section["unitemized_in_source"]["net"]
        for section in unitemized_sections
    )
    check_summary_net(circular.symbol, summary, parsed_net, printed_rates)

    return {
        "mission_code": circular.mission_code,
        "mission_name": circular.mission_name,
        "symbol": circular.symbol,
        "url": circular.url,
        "page_count": len(document),
        "summary": summary,
        "sections": section_output,
        "contributors": contributors,
        "source_corrections": corrections,
        "printed_rates": printed_rates,
        "gross_matches_summary": parsed_gross == summary["gross"],
    }


US_NAME = "United States of America"


def check_summary_net(
    symbol: str, summary: dict, parsed_net: int, printed_rates: list[dict]
) -> None:
    """Compare the printed summary net total with the signed row sum.

    The rows' net sum (with any printed section balance without a row)
    exceeds the printed net by the United States share of the staff
    assessment, which the United States row retains for tax refunds. That share is the United States peacekeeping rate applied to
    the printed staff assessment (gross minus net); fail if it is not.
    """
    printed_net = summary["net_before_us_tax_credit"]
    staff = summary["gross"] - printed_net
    retained = parsed_net - printed_net
    us_rates = {
        row["pair"][1]
        for row in printed_rates
        if row["name"] == US_NAME and row["kind"] == "assessment"
    }
    if staff <= 0 or not us_rates:
        raise ValueError(f"{symbol}: no staff assessment or no United States rate: {summary}")
    share = retained / staff
    if not any(abs(share - rate / 100) <= 0.01 for rate in us_rates):
        raise ValueError(
            f"{symbol}: Member State net rows exceed the printed net total by "
            f"{retained:,} ({share:.4f} of the staff assessment), not the United "
            f"States rate {sorted(us_rates)}"
        )


def rows_per_assessment_section(parsed: list[dict]) -> int:
    counts = {
        section["contributor_count"]
        for item in parsed
        for section in item["sections"]
        if section["kind"] == "assessment" and not section.get("unitemized_in_source")
    }
    if counts != {193}:
        raise ValueError(f"Assessment sections do not all print 193 Member States: {sorted(counts)}")
    return 193


def export_cycle(cycle_year: int, circulars: list[Circular]) -> dict:
    parsed = [parse_circular(circular) for circular in circulars]
    check_row_rates([row for item in parsed for row in item.pop("printed_rates")])
    country_sets = [set(item["contributors"]) for item in parsed]
    for item, countries in zip(parsed[1:], country_sets[1:], strict=True):
        if countries != country_sets[0]:
            raise ValueError(
                f"{cycle_year} Member State set differs for {item['mission_code']}; "
                f"missing={sorted(country_sets[0] - countries)}, "
                f"extra={sorted(countries - country_sets[0])}"
            )

    if country_sets[0] != MEMBER_STATE_NAMES:
        raise ValueError(
            f"{cycle_year} names differ from the Member State roster: "
            f"{sorted(country_sets[0] ^ MEMBER_STATE_NAMES)}"
        )

    by_country: dict[str, dict] = {}
    for name in sorted(country_sets[0]):
        missions = []
        for item in sorted(parsed, key=lambda value: value["mission_code"]):
            amount = item["contributors"][name]
            sections_without_row = [
                section["heading"]
                for section in item["sections"]
                if section.get("unitemized_in_source")
                and name in section["unitemized_in_source"]["member_states_without_row"]
            ]
            missions.append(
                {
                    "code": item["mission_code"],
                    "name": item["mission_name"],
                    "gross_assessment": amount["gross"],
                    "net_assessment": amount["net"],
                    "source_symbol": item["symbol"],
                    "source_url": item["url"],
                    **(
                        {"sections_without_row": sections_without_row}
                        if sections_without_row
                        else {}
                    ),
                    **(
                        {"source_corrections": corrected}
                        if (corrected := [
                            {key: entry[key] for key in ("section", "pdf_page", "printed_name", "gross", "net", "note")}
                            for entry in item["source_corrections"]
                            if entry["corrected_name"] == name
                        ])
                        else {}
                    ),
                    **(
                        {
                            "source_statement_urls": [
                                source["url"] for source in item["statement_documents"]
                            ]
                        }
                        if item.get("statement_documents")
                        else {}
                    ),
                }
            )
        gross = sum(mission["gross_assessment"] for mission in missions)
        net = sum(mission["net_assessment"] for mission in missions)
        by_country[name] = {
            "name": name,
            "gross_assessment": gross,
            "net_assessment": net,
            "tax_equalization_adjustment": net - gross,
            "missions": missions,
        }

    contributors = sorted(
        by_country.values(), key=lambda item: (-item["net_assessment"], item["name"])
    )
    total_gross = sum(item["gross_assessment"] for item in contributors)
    total_net = sum(item["net_assessment"] for item in contributors)
    section_count = sum(len(item["sections"]) for item in parsed)
    source_file_count = sum(
        len(item.get("statement_documents", [])) or 1 for item in parsed
    )
    rate_anomalies = [
        {
            "mission_code": item["mission_code"],
            "symbol": item["symbol"],
            "section": section["heading"],
            **anomaly,
        }
        for item in parsed
        for section in item["sections"]
        for anomaly in section["rate_anomalies"]
    ]
    unitemized = [
        {
            "mission_code": item["mission_code"],
            "symbol": item["symbol"],
            "section": section["heading"],
            "gross": section["sign"] * section["unitemized_in_source"]["gross"],
            "net": section["sign"] * section["unitemized_in_source"]["net"],
            "member_states_without_row": section["unitemized_in_source"][
                "member_states_without_row"
            ],
            "pages": section["pages"],
        }
        for item in parsed
        for section in item["sections"]
        if section.get("unitemized_in_source")
    ]
    total_gross += sum(item["gross"] for item in unitemized)
    total_net += sum(item["net"] for item in unitemized)

    payload = {
        "meta": {
            "stream": "pko-contributors",
            "title": "Peacekeeping assessed contributions",
            "cycle_year": cycle_year,
            "fiscal_year": CYCLES[cycle_year].replace("1 July ", "").replace(
                " to 30 June ", "/"
            ),
            "fiscal_year_end": cycle_year + 1,
            "period": CYCLES[cycle_year],
            "currency": "USD",
            "measure": "net_assessment",
            "total_gross_assessment": total_gross,
            "total_net_assessment": total_net,
            "source_page": ASSESSMENTS_PAGE_URL,
            "scope": (
                (
                    "Mission assessment documents indexed by the Committee on "
                    "Contributions; credits are subtracted and split-period "
                    "assessments are included."
                )
                if cycle_year == 2025
                else (
                    "Mission assessment circulars indexed by the Committee on "
                    "Contributions; credits are subtracted and additional "
                    "assessments are included."
                )
            ),
            "coverage": {
                "missions": len(parsed),
                "contributors": len(contributors),
                "table_sections": section_count,
                **({"source_files": source_file_count} if cycle_year == 2025 else {}),
            },
            "verification": {
                # Computed from the parsed sections (the parser also fails
                # loudly when an assessment section does not have 193 rows).
                "member_states_per_section": rows_per_assessment_section(parsed),
                "country_sets_consistent": all(countries == country_sets[0] for countries in country_sets),
                "rates_total_100_percent": not rate_anomalies,
                "gross_rows_match_source_summary": all(item["gross_matches_summary"] for item in parsed),
                "row_rates_match_member_state": True,
                "source_corrections": [
                    {"mission_code": item["mission_code"], "symbol": item["symbol"],
                     **{key: entry[key] for key in ("section", "pdf_page", "printed_name", "corrected_name", "gross", "net", "note")}}
                    for item in parsed
                    for entry in item["source_corrections"]
                ],
                "mission_documents": len(parsed),
                "source_rate_anomalies": rate_anomalies,
                "unitemized_in_source": unitemized,
            },
            "source_documents": [
                {
                    "mission_code": item["mission_code"],
                    "mission_name": item["mission_name"],
                    "symbol": item["symbol"],
                    "url": item["url"],
                    "page_count": item["page_count"],
                    "summary": item["summary"],
                    "sections": item["sections"],
                    **(
                        {"statement_documents": item["statement_documents"]}
                        if item.get("statement_documents")
                        else {}
                    ),
                }
                for item in sorted(parsed, key=lambda value: value["mission_code"])
            ],
        },
        "contributors": contributors,
    }

    OUT.mkdir(parents=True, exist_ok=True)
    output = OUT / f"peacekeeping-contributors-{cycle_year}.json"
    output.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
    return payload


def published_circulars() -> dict[int, list[Circular]]:
    """The circular list recorded in the published files (no index fetch).

    Rebuilds exactly the documents of the last discovery, so a re-export
    reads the same sources; use the default discovery to pick up new ones.
    """
    result: dict[int, list[Circular]] = {}
    for year, period in CYCLES.items():
        meta = json.loads((OUT / f"peacekeeping-contributors-{year}.json").read_text())["meta"]
        result[year] = [
            Circular(
                cycle_year=year,
                period=period,
                mission_code=item["mission_code"],
                mission_name=item["mission_name"],
                symbol=item["symbol"],
                statement_documents=tuple(
                    StatementDocument(period=doc["period"], symbol=doc["symbol"], url=doc["url"])
                    for doc in item.get("statement_documents", [])
                ),
            )
            for item in meta["source_documents"]
        ]
    return result


def main() -> None:
    import sys
    discovered = published_circulars() if "--published-index" in sys.argv else discover_circulars()
    for year, circulars in discovered.items():
        payload = export_cycle(year, circulars)
        coverage = payload["meta"]["coverage"]
        print(
            f"{year}: {coverage['missions']} missions, "
            f"{coverage['table_sections']} table sections, "
            f"{coverage['contributors']} contributors, "
            f"net ${payload['meta']['total_net_assessment']:,}"
        )


if __name__ == "__main__":
    main()
