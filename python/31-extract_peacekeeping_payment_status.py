"""Extract the partial peacekeeping payment status from the October briefings.

Source: "Improving the financial situation of the United Nations", the
Controller's October presentations (https://www.un.org/en/ga/contributions/
financial.shtml). They do not publish a complete per-state peacekeeping table.
Three slides give partial data, and this script keeps exactly that:

1. "Peacekeeping Assessments: Fully paid at <date>: N Member States" - the
   states that owed nothing for peacekeeping at the snapshot.
2. "Unpaid Peacekeeping Assessments" - the largest debtors by name, then
   "Other Member States" and the total, for this and the previous snapshot,
   in US$ millions rounded to the million.
3. "Unpaid Peacekeeping Assessments by Operation" - per mission, unpaid
   amounts for prior periods and for the current period, in US$ millions.

Everything else (the amount owed by a state in "Other Member States") is
unknown and stays unknown. Output: public/data/peacekeeping-payment-status-
{year}.json, data only. Every check raises:
- the fully-paid list has exactly the number of states in the slide title;
- named debtors + Other = Total (within rounding), for both snapshots;
- per mission, prior + current = total; missions add up to the subtotal; the
  subtotal plus closed missions equals the total;
- the per-mission total agrees with the debtor table total (within rounding).

PDF decks start in 2020; 2018 and 2019 are PowerPoint files with a different
layout and are not covered yet. Downloads share the step-24 cache.
"""
from __future__ import annotations

import hashlib
import importlib.util
import json
import re
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

import pymupdf
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from utils import parse_accounting_amount

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/data"
RAW = ROOT / "data/regular-budget-outstanding/raw"
BASE = "https://www.un.org/en/ga/contributions/"
USER_AGENT = {"User-Agent": "UN Transparency Portal data pipeline"}

spec = importlib.util.spec_from_file_location(
    "regular_outstanding", Path(__file__).with_name("24-export_regular_budget_outstanding.py"))
outstanding = importlib.util.module_from_spec(spec)
spec.loader.exec_module(outstanding)

SOURCES = {
    2020: "Presentation October 2020.pdf",
    2021: "Presentation October 2021.pdf",
    2022: "Presentation_October_2022.pdf",
    2023: "Presentation October 2023.pdf",
    2024: "Presentation October 2024.pdf",
    2025: "Presentation October 2025.pdf",
    2026: "Presentation October 2026.pdf",
}
# Slide amounts are rounded: debtor table to $1m, mission table to $0.1m.
DEBTOR_TOLERANCE = 2.0
MISSION_ROW_TOLERANCE = 0.15
MISSION_SUM_TOLERANCE = 0.6
CROSS_TABLE_TOLERANCE = 0.6
NUMBER = re.compile(r"^\(?-?[0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9])?\)?$")
DASHES = {"-", "–", "—"}
DATE = re.compile(r"^(\d{1,2})-([A-Za-z]{3})-(\d{2})$")
SPOKEN_DATE = re.compile(r"(\d{1,2}) ([A-Z][a-z]+) (\d{4})")


def normalize(value: str) -> str:
    return outstanding.normalize(value)


def iso(day: str, month: str, year: str) -> str:
    return datetime.strptime(f"{day} {month} {year}", "%d %B %Y").date().isoformat()


def short_iso(token: str) -> str:
    day, month, year = DATE.match(token).groups()
    return datetime.strptime(f"{day} {month} {year}", "%d %b %y").date().isoformat()


def merge_dates(row: list[tuple[float, str]]) -> list[tuple[float, str]]:
    """Join "30 Sep 2019" (three words) into the "30-Sep-19" form."""
    merged, i = [], 0
    while i < len(row):
        part = [t for _, t in row[i:i + 3]]
        if (len(part) == 3 and re.fullmatch(r"\d{1,2}", part[0])
                and re.fullmatch(r"[A-Z][a-z]{2}", part[1]) and re.fullmatch(r"\d{4}", part[2])):
            merged.append(((row[i][0] + row[i + 2][0]) / 2, f"{part[0]}-{part[1]}-{part[2][2:]}"))
            i += 3
        else:
            merged.append(row[i])
            i += 1
    return merged


def to_number(token: str) -> float | None:
    # Shared parser: parentheses are negative (they were dropped before, C-29);
    # a dash in these presentations is no figure.
    value = parse_accounting_amount(token, dash="unknown")
    return None if value is None else float(value)


def positioned_rows(page: pymupdf.Page, tolerance: float = 3.0
                    ) -> list[tuple[float, list[tuple[float, str]]]]:
    """Words grouped into visual rows (by vertical centre), each left to right.

    Several decks store slides as portrait pages rotated by 90 degrees; word
    boxes are turned into the displayed orientation first.
    """
    words = []
    for x0, y0, x1, y1, text, *rest in page.get_text("words"):
        box = pymupdf.Rect(x0, y0, x1, y1) * page.rotation_matrix
        words.append((box.x0, box.y0, box.x1, box.y1, text))
    words.sort(key=lambda w: ((w[1] + w[3]) / 2, w[0]))
    rows: list[tuple[float, list[tuple[float, str]]]] = []
    for x0, y0, x1, y1, text, *_ in words:
        centre = (y0 + y1) / 2
        if rows and abs(rows[-1][0] - centre) <= tolerance:
            rows[-1][1].append(((x0 + x1) / 2, text))
        else:
            rows.append((centre, [((x0 + x1) / 2, text)]))
    return [(y, sorted(items)) for y, items in rows]


def rows_of(page: pymupdf.Page) -> list[list[tuple[float, str]]]:
    return [items for _, items in positioned_rows(page)]


def footnote_texts(text: str) -> dict[str, str]:
    """Footnotes printed on a slide, by marker ("*", "**")."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    notes: dict[str, str] = {}
    for i, line in enumerate(lines):
        match = re.match(r"^(\*+)\s*([A-Za-z$].*)$", line)
        if not match:
            continue
        body = [match[2]]
        for following in lines[i + 1:]:
            if not following[:1].islower():
                break
            body.append(following)
        if match[1] in notes:
            raise ValueError(f"Two footnotes with marker {match[1]!r}")
        notes[match[1]] = " ".join(body)
    return notes


def strip_marker(label: str) -> tuple[str, str]:
    match = re.match(r"^(.*?)\s*(\*+)$", label)
    return (match[1], match[2]) if match else (label, "")


def split_row(row: list[tuple[float, str]]) -> tuple[str, list[tuple[float, float | None]]]:
    label = " ".join(t for _, t in row if not (NUMBER.match(t) or t in DASHES))
    values = [(x, to_number(t)) for x, t in row if NUMBER.match(t) or t in DASHES]
    return label.strip(), values


def find_page(document: pymupdf.Document, pattern: str) -> tuple[int, str]:
    matches = [(i, p.get_text()) for i, p in enumerate(document)
               if re.search(pattern, re.sub(r"\s+", " ", p.get_text()), re.I)]
    if len(matches) != 1:
        raise ValueError(f"Expected one slide for /{pattern}/, found {[m[0] + 1 for m in matches]}")
    return matches[0]


def name_matcher(year: int):
    roster_file = OUT / f"regular-budget-contributors-{min(year, 2026)}.json"
    roster = [row["name"] for row in json.loads(roster_file.read_text())["contributors"]]
    # Shared Member State spellings (python/utils.py) through step 24.
    aliases = outstanding.country_aliases(roster)
    return roster, aliases


def canonical_name(label: str, aliases: dict[str, str]) -> str:
    key = normalize(label.rstrip("*"))
    if key not in aliases:
        raise ValueError(f"Unknown Member State label: {label!r}")
    return aliases[key]


def fully_paid(document: pymupdf.Document, aliases: dict[str, str]) -> dict:
    index, text = find_page(document, r"Peacekeeping Assessments\s*Fully paid at")
    flat = re.sub(r"\s+", " ", text)
    title = re.search(rf"Fully paid at {SPOKEN_DATE.pattern}: (\d+) Member States", flat)
    if not title:
        raise ValueError("Fully-paid title not found")
    count = int(title[4])
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    names, i = [], 0
    while i < len(lines):
        # A name can wrap over up to three lines; prefer the longest match.
        for span in (3, 2, 1):
            key = normalize(" ".join(lines[i:i + span]))
            if i + span <= len(lines) and key in aliases:
                names.append(aliases[key])
                i += span
                break
        else:
            i += 1
    if len(names) != len(set(names)):
        raise ValueError(f"Duplicate fully-paid names: {names}")
    if len(names) != count:
        raise ValueError(f"Fully-paid list has {len(names)} names, title says {count}")
    return {"as_of": iso(title[1], title[2], title[3]), "title_count": count,
            "page": index + 1, "member_states": sorted(names)}


def debtor_table(document: pymupdf.Document, aliases: dict[str, str]) -> dict:
    index, text = find_page(document, r"Chart \d+ ?[-–] Unpaid Peacekeeping Assessments \(US\$ millions\)")
    rows = [(y, merge_dates(row)) for y, row in positioned_rows(document[index])]
    headers = [k for k, (_, row) in enumerate(rows) if sum(bool(DATE.match(t)) for _, t in row) == 2]
    if len(headers) != 1:
        raise ValueError(f"Debtor table on page {index + 1}: expected one header row with two "
                         f"dates (dd-Mon-yy), found {len(headers)}")
    start = headers[0]
    header_y, header = rows[start]
    columns = sorted((x, short_iso(t)) for x, t in header if DATE.match(t))
    if columns[0][1] > columns[1][1]:
        columns.reverse()  # 2025 prints the current snapshot first
    # Footnote markers sit just right of a value or a column date; slide chrome
    # (navigation, titles) sits further right on some decks.
    marker_zone, right = max(c[0] for c in columns) + 100, max(c[0] for c in columns) + 60
    markers = [(y, x, t) for y, row in rows for x, t in row if re.fullmatch(r"\*+", t) and x <= marker_zone]
    rows = [(y, [(x, t) for x, t in row if x <= right and not re.fullmatch(r"\*+", t)]) for y, row in rows]
    anchors = [(header_y, None)] + [(y, k) for k, (y, row) in enumerate(rows) if k > start and split_row(row)[1]]
    row_markers: dict[int, str] = {}
    column_markers: dict[str, str] = {}
    for y, x, marker in markers:
        _, target = min(anchors, key=lambda anchor: abs(anchor[0] - y))
        if target is None:
            column_markers[min(columns, key=lambda c: abs(c[0] - x))[1]] = marker
        else:
            row_markers[target] = marker
    items = []
    for k, (_, row) in enumerate(rows[start + 1:], start + 1):
        label, values = split_row(row)
        if label.startswith("*") or (not label and not values):
            continue  # footnote text
        label, marker = strip_marker(label)
        items.append((label, values, marker or row_markers.get(k, "")))
    merged, i = [], 0
    while i < len(items):
        label, values, marker = items[i]
        following = items[i + 1] if i + 1 < len(items) else ("", [], "")
        both = marker or following[2]
        if values and not label and following[0] and not following[1]:
            merged.append((following[0], values, both))  # values printed above the label
            i += 2
        elif label and not values and following[1] and not following[0]:
            merged.append((label, following[1], both))  # values printed below the label
            i += 2
        elif label and not values and following[1] and normalize(f"{label} {following[0]}") in aliases:
            merged.append((f"{label} {following[0]}", following[1], both))  # wrapped name
            i += 2
        elif label and not values and merged and normalize(f"{merged[-1][0]} {label}") in aliases:
            previous = merged[-1]
            merged[-1] = (f"{previous[0]} {label}", previous[1], previous[2] or marker)  # wrapped name
            i += 1
        else:
            merged.append((label, values, marker))
            i += 1
    notes = footnote_texts(text)

    def note(marker: str) -> dict:
        if not marker:
            return {}
        if marker not in notes:
            raise ValueError(f"Debtor table on page {index + 1}: no footnote text for {marker!r}")
        return {"footnote": notes[marker]}

    named, other, total = [], None, None
    for label, values, marker in merged:
        if not values:
            if normalize(label) in aliases:
                raise ValueError(f"Debtor {label!r} has no values")
            continue  # slide text, not a row
        if len(values) != 2:
            raise ValueError(f"Debtor row {label!r} has {len(values)} values")
        by_x = {min(columns, key=lambda c: abs(c[0] - x))[1]: v for x, v in values}
        if len(by_x) != 2:
            raise ValueError(f"Debtor row {label!r} does not align with the columns")
        record = {"previous": by_x[columns[0][1]], "current": by_x[columns[1][1]], **note(marker)}
        key = normalize(label)
        if key == "other member states":
            other = record
        elif key == "total":
            total = record
            break
        else:
            named.append({"name": canonical_name(label, aliases), **record})
    if other is None or total is None:
        raise ValueError("Debtor table lacks Other Member States or Total")
    for column in ("previous", "current"):
        listed = sum(row[column] or 0 for row in named) + other[column]
        if abs(listed - total[column]) > DEBTOR_TOLERANCE:
            raise ValueError(f"Debtor table {column}: {listed} != total {total[column]}")
    column_notes = {("current" if date == columns[1][1] else "previous"): note(marker)["footnote"]
                    for date, marker in column_markers.items()}
    return {"page": index + 1, "unit": "USD millions", "rounding": "1 million",
            "previous_as_of": columns[0][1], "as_of": columns[1][1],
            **({"column_footnotes": column_notes} if column_notes else {}),
            "named": named, "other_member_states": other, "total": total}


def mission_table(document: pymupdf.Document) -> dict:
    index, text = find_page(document, r"Unpaid Peacekeeping Assessments by\s*Operation")
    rows = rows_of(document[index])
    header_x = {}
    for row in rows:
        for x, t in row:
            if t.lower() == "prior" or (t == "periods" and "prior" not in header_x):
                header_x.setdefault("prior", x)
            if t in {"Total", "TOTAL"} and not split_row(row)[1]:
                header_x["total"] = x
        if "prior" in header_x and "total" in header_x:
            header_rows = rows.index(row)
            break
    else:
        raise ValueError("Mission table header not found")
    header_years = [x for r in rows[max(0, header_rows - 3):header_rows + 1]
                    for x, t in r if re.fullmatch(r"\d{4}(?:/\d{2})?", t)]
    # Slide chrome (navigation) sits right of the table on some decks.
    right = max(header_x["prior"], header_x["total"], *header_years) + 60
    rows = [[(x, t) for x, t in row if x <= right] for row in rows]
    header_text = " ".join(t for r in rows[max(0, header_rows - 3):header_rows + 1] for _, t in r)
    current_label = re.findall(r"(?<!\d)(\d{4}(?:/\d{2})?)(?!\s*(?:and|/))", header_text)

    def column(x: float) -> str:
        if abs(x - header_x["prior"]) < 30:
            return "prior_periods"
        if abs(x - header_x["total"]) < 30:
            return "total"
        return "current_period"

    notes = footnote_texts(text)
    used: set[str] = set()
    missions, subtotal, closed, total = [], None, None, None
    for row in rows[header_rows + 1:]:
        label, values = split_row(row)
        if not values or not label:
            continue
        record = {"prior_periods": None, "current_period": None, "total": None}
        for x, value in values:
            key = column(x)
            if record[key] is not None:
                raise ValueError(f"Mission row {label!r}: two values in {key}")
            record[key] = value
        for key in record:
            record[key] = record[key] or 0.0
        if abs(record["prior_periods"] + record["current_period"] - record["total"]) > MISSION_ROW_TOLERANCE:
            raise ValueError(f"Mission row {label!r} does not add up: {record}")
        clean, marker = strip_marker(label)
        if clean.lower() == "subtotal":
            subtotal = record
        elif clean.lower() == "closed missions":
            closed = record
        elif clean.lower() == "total":
            total = record
            break
        elif re.fullmatch(r"[A-Z]{4,8}", clean):
            mission = {"mission": clean, "closing": False, **record}
            if marker:
                if marker not in notes:
                    raise ValueError(f"Mission {clean}: no footnote text for {marker!r}")
                used.add(marker)
                # The decks use "*" for "Closing Mission" (2022 UNAMID, 2025 MINUSMA).
                mission["footnote"] = notes[marker]
                mission["closing"] = normalize(notes[marker]) == "closing mission"
            missions.append(mission)
        else:
            raise ValueError(f"Unexpected mission row {label!r}")
    if not (missions and subtotal and closed and total):
        raise ValueError("Mission table incomplete")
    for key in ("prior_periods", "current_period", "total"):
        if abs(sum(m[key] for m in missions) - subtotal[key]) > MISSION_SUM_TOLERANCE:
            raise ValueError(f"Missions do not add up to the subtotal ({key})")
        if abs(subtotal[key] + closed[key] - total[key]) > MISSION_ROW_TOLERANCE:
            raise ValueError(f"Subtotal + closed missions != total ({key})")
    return {"page": index + 1, "unit": "USD millions", "rounding": "0.1 million",
            "current_period_label": current_label[-1] if current_label else None,
            **({"table_footnotes": [notes[k] for k in sorted(set(notes) - used)]}
               if set(notes) - used else {}),
            "active_missions": missions, "subtotal": subtotal,
            "closed_missions": closed, "total": total}


def extract(year: int) -> dict:
    filename = SOURCES[year]
    cache = RAW / filename
    url = BASE + quote(filename)
    if not cache.exists():
        RAW.mkdir(parents=True, exist_ok=True)
        response = requests.get(url, headers=USER_AGENT, timeout=90)
        response.raise_for_status()
        cache.write_bytes(response.content)
    content = cache.read_bytes()
    document = pymupdf.open(stream=content, filetype="pdf")
    _, aliases = name_matcher(year)
    paid = fully_paid(document, aliases)
    debtors = debtor_table(document, aliases)
    missions = mission_table(document)
    if paid["as_of"] != debtors["as_of"]:
        raise ValueError(f"{year}: fully-paid date {paid['as_of']} != debtor table date {debtors['as_of']}")
    if abs(missions["total"]["total"] - debtors["total"]["current"]) > CROSS_TABLE_TOLERANCE:
        raise ValueError(f"{year}: mission total {missions['total']['total']} != debtor total {debtors['total']['current']}")
    overlap = set(paid["member_states"]) & {row["name"] for row in debtors["named"] if row["current"]}
    if overlap:
        raise ValueError(f"{year}: listed as fully paid and as debtor: {overlap}")
    return {
        "meta": {
            "year": year, "as_of": paid["as_of"], "partial": True,
            "title": "Peacekeeping assessments: payment status (partial)",
            "coverage_note": (
                "Partial. The source names the fully paid Member States and the largest "
                "debtors only. The amount owed by each state in \"Other Member States\" "
                "is not published."),
            "amounts_note": (
                "Unpaid assessments after payments and credits, not cash received. In the "
                "debtor table, null means the state was not named in that column (its "
                "amount is inside \"Other Member States\"); a dash in a mission row is 0."),
            "source": {"label": f"Improving the financial situation of the United Nations, October {year}",
                       "url": url, "format": "pdf",
                       "sha256": hashlib.sha256(content).hexdigest()},
        },
        "fully_paid": paid,
        "unpaid_by_member_state": debtors,
        "unpaid_by_operation": missions,
    }


def export() -> None:
    for year in SOURCES:
        payload = extract(year)
        (OUT / f"peacekeeping-payment-status-{year}.json").write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
        d, m = payload["unpaid_by_member_state"], payload["unpaid_by_operation"]
        print(f"{year} ({payload['meta']['as_of']}): {payload['fully_paid']['title_count']} fully paid; "
              f"{len(d['named'])} named debtors + other = {d['total']['current']:,.0f}m; "
              f"{len(m['active_missions'])} missions, total {m['total']['total']:,.1f}m")


if __name__ == "__main__":
    export()
