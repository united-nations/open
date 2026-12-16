"""Build check: published CEB figures against the latest printed CEB report.

data/ceb/printed-controls.csv holds the latest printing of each organization
x year cell of Table 2 (revenue by financing type; Tables 2C and 4 where they
are the later printing of the same cell) and Table 3A (expenses), in USD.
Every published figure that differs from its printed cell by more than the
rounding tolerance must be listed, with both values, in
data/ceb/printed-control-differences.csv (reviewed; DECISIONS C7). An unlisted
difference, a listed difference with other values, or a listed row that no
longer differs fails loudly.

Run: uv run python python/ceb_printed_controls.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PRINTED = ROOT / "data/ceb/printed-controls.csv"
REVIEWED = ROOT / "data/ceb/printed-control-differences.csv"
DATA = ROOT / "public/data"
REVENUE_TYPES = {"assessed": "Assessed", "voluntary_unearmarked": "Voluntary un-earmarked",
                 "voluntary_earmarked": "Voluntary earmarked", "other_revenue": "Other"}
# Printed cells are in USD thousands. CEB rounds some cells and truncates
# others (cuts the last three digits), so a cell matches if the difference is
# within USD 500 either way or the printed value is the published value cut
# to thousands (|published| - |printed| from 0 to 999.99). Totals add rounded
# or cut parts: up to USD 3,000.
TOLERANCE = {"total_revenue": 3000, "total_expenses": 3000}
CELL_TOLERANCE = 500
TRUNCATION = 1000


def matches(measure: str, printed: float, value: float) -> bool:
    difference = value - printed
    if abs(difference) <= TOLERANCE.get(measure, CELL_TOLERANCE):
        return True
    cut = abs(value) - abs(printed)
    return (printed == 0 or (printed > 0) == (value > 0)) and 0 <= cut < TRUNCATION
KEY = ["organization", "year", "measure"]
DETAIL_PRINTED = ROOT / "data/ceb/printed-detail-controls.csv"
DETAIL_REVIEWED = ROOT / "data/ceb/printed-detail-differences.csv"
DETAIL_KEY = ["year", "contributor", "organization"]


def published_values(data: Path = DATA) -> dict[tuple[str, int, str], float]:
    values: dict[tuple[str, int, str], float] = {}
    for path in sorted(data.glob("entity-revenue-*.json")):
        year = int(path.stem.rsplit("-", 1)[1])
        for organization, row in json.loads(path.read_text()).items():
            by_type = row["by_type"]
            for measure, label in REVENUE_TYPES.items():
                values[(organization, year, measure)] = float(by_type.get(label, 0))
            values[(organization, year, "total_revenue")] = float(sum(by_type.values()))
    for path in sorted(data.glob("entity-spending-*.json")):
        year = int(path.stem.rsplit("-", 1)[1])
        for row in json.loads(path.read_text()):
            key = (row["entity"], year, "total_expenses")
            values[key] = values.get(key, 0.0) + float(row["amount"])
    return values


def find_differences(data: Path = DATA) -> pd.DataFrame:
    printed = pd.read_csv(PRINTED)
    published = published_values(data)
    rows = []
    for item in printed.itertuples(index=False):
        value = published.get((item.organization, int(item.year), item.measure))
        if value is None and item.printed_usd == 0:
            continue  # Not reported in either source.
        if value is None or not matches(item.measure, item.printed_usd, value):
            rows.append({"organization": item.organization, "year": int(item.year), "measure": item.measure,
                         "printed_usd": int(item.printed_usd), "published_usd": None if value is None else round(value, 2),
                         "report": item.report, "table": item.table, "page": int(item.page)})
    return pd.DataFrame(rows, columns=[*KEY, "printed_usd", "published_usd", "report", "table", "page"])


def check(data: Path = DATA) -> pd.DataFrame:
    differences = find_differences(data)
    reviewed = pd.read_csv(REVIEWED)
    if reviewed.duplicated(KEY).any():
        raise ValueError(f"Duplicate rows in {REVIEWED}")
    merged = differences.merge(reviewed, on=KEY, how="outer", suffixes=("", "_reviewed"), indicator=True)
    unlisted = merged[merged._merge == "left_only"]
    stale = merged[merged._merge == "right_only"]
    both = merged[merged._merge == "both"]
    same = lambda a, b: (pd.isna(a) and pd.isna(b)) or (not pd.isna(a) and not pd.isna(b) and abs(float(a) - float(b)) < 1)
    changed = both[[not (same(r.printed_usd, r.printed_usd_reviewed) and same(r.published_usd, r.published_usd_reviewed))
                    for r in both.itertuples()]]
    problems = []
    if len(unlisted):
        problems.append(f"{len(unlisted)} unlisted differences from the printed report:\n"
                        + unlisted[[*KEY, "printed_usd", "published_usd", "report", "page"]].to_string(index=False))
    if len(changed):
        problems.append(f"{len(changed)} listed differences have other values now:\n"
                        + changed[[*KEY, "printed_usd", "published_usd", "printed_usd_reviewed", "published_usd_reviewed"]].to_string(index=False))
    if len(stale):
        problems.append(f"{len(stale)} listed differences no longer differ; remove them from {REVIEWED.name}:\n"
                        + stale[KEY].to_string(index=False))
    if problems:
        raise ValueError("CEB printed-control check failed.\n" + "\n".join(problems))
    return differences


def published_detail(data: Path = DATA) -> tuple[dict, dict]:
    """Government earmarked revenue by contributor x organization, and withheld pairs."""
    values, withheld = {}, {}
    for path in sorted(data.glob("donors-*.json")):
        year = int(path.stem.rsplit("-", 1)[1])
        for name, donor in json.loads(path.read_text()).items():
            for organization, amounts in donor.get("categoryContributions", {}).get("Government", {}).items():
                if "Voluntary earmarked" in amounts:
                    values[(year, name, organization)] = float(amounts["Voluntary earmarked"])
            for item in donor.get("withheld", []):
                if item["type"] == "Voluntary earmarked":
                    withheld[(year, name, item["entity"])] = item["rows"]
    return values, withheld


def find_detail_differences(data: Path = DATA) -> pd.DataFrame:
    """Printed T2A cells (USD 50 million or more, 2013 onwards) against the published detail."""
    printed = pd.read_csv(DETAIL_PRINTED)
    values, withheld = published_detail(data)
    rows = []
    for item in printed.itertuples(index=False):
        key = (int(item.year), item.contributor, item.organization)
        value = values.get(key)
        if value is None or not matches("detail", item.printed_usd, value):
            rows.append({"year": key[0], "contributor": item.contributor, "organization": item.organization,
                         "printed_usd": int(item.printed_usd),
                         "published_usd": None if value is None else round(value, 2),
                         "withheld_rows": withheld.get(key, 0), "report": item.report})
    return pd.DataFrame(rows, columns=[*DETAIL_KEY, "printed_usd", "published_usd", "withheld_rows", "report"])


def compare(differences: pd.DataFrame, reviewed: pd.DataFrame, key: list[str], name: str) -> list[str]:
    if reviewed.duplicated(key).any():
        raise ValueError(f"Duplicate rows in {name}")
    merged = differences.merge(reviewed, on=key, how="outer", suffixes=("", "_reviewed"), indicator=True)
    same = lambda a, b: (pd.isna(a) and pd.isna(b)) or (not pd.isna(a) and not pd.isna(b) and abs(float(a) - float(b)) < 1)
    both = merged[merged._merge == "both"]
    changed = both[[not (same(r.printed_usd, r.printed_usd_reviewed) and same(r.published_usd, r.published_usd_reviewed))
                    for r in both.itertuples()]]
    problems = []
    for label, frame in (("unlisted differences", merged[merged._merge == "left_only"]),
                         ("listed differences with other values now", changed),
                         ("listed differences that no longer differ", merged[merged._merge == "right_only"])):
        if len(frame):
            problems.append(f"{name}: {len(frame)} {label}:\n" + frame[[*key, "printed_usd", "published_usd"]].to_string(index=False))
    return problems


def check_detail(data: Path = DATA) -> pd.DataFrame:
    differences = find_detail_differences(data)
    problems = compare(differences, pd.read_csv(DETAIL_REVIEWED), DETAIL_KEY, DETAIL_REVIEWED.name)
    if problems:
        raise ValueError("CEB printed detail check failed.\n" + "\n".join(problems))
    return differences


NOTES = DATA / "ceb-printed-differences.json"
MEASURE_LABELS = {"total_revenue": "Total revenue", "assessed": "Assessed contributions",
                  "voluntary_unearmarked": "Voluntary core (un-earmarked) contributions",
                  "voluntary_earmarked": "Voluntary earmarked contributions", "other_revenue": "Other revenue",
                  "total_expenses": "Total expenditure"}
# Public reason per reviewed class. small_print_difference (under USD 2,000)
# is not material and gets no note; withheld rows have their own note.
PUBLIC_REASONS = {
    "raw_ne_print:value": "The two CEB sources differ. The site shows the CEB data.",
    "raw_ne_print:restatement_not_applied": "The printed figure is a later restatement. The CEB data keep the earlier figure.",
    "raw_ne_print:category_split": "The CEB data split the revenue between financing types differently from the printed report. The organization total is the same. Which split is right is not known; the site shows the CEB data.",
    "raw_ne_print:scope_UNRISD_in_UN": "The CEB data include UNRISD in the UN Secretariat; the printed report shows UNRISD separately.",
    "stale_printed_control": "The printed total leaves out earmarked contributions that a later CEB report prints. The figure shown includes them.",
    "print_suspect": "The later printings are exactly ten times the first printing (A/67/215) for 2010 and 2011, and UNOPS 2011 revenue (USD 77.5 million) agrees with the CEB data. The site shows the CEB data.",
}
NO_NOTE = {"small_print_difference", "withheld_local_currency"}
# Organization-years that the printed tables show as a dash (control 0):
# the note says "prints no figure", not "prints USD 0.0 million".
NOT_PRINTED = {("ITC", 2025)}
# Reviewed reasons for single cases that the class text does not explain.
PUBLIC_OVERRIDES = {
    ("UNICEF", 2016): "UNICEF changed its revenue recognition in 2017 and the printed report restates 2016 (A/73/460, Table 2, note h). The CEB data keep the figures before the restatement.",
    ("ITC", 2025): "CEB’s notes then said that ITC did not submit data for 2025. CEB added ITC’s 2025 data to its data files on 20 November 2026. The site shows the CEB data.",
    ("UNFPA", 2024): "The CEB financing-instrument data give a lower amount, and a balance of USD -77.6 million under “Government (not itemized)” offsets the difference. The site shows the CEB government data.",
}


def money(value: float) -> str:
    return f"USD {value / 1e6:,.1f} million"


def export_notes(data: Path = DATA) -> dict:
    """Panel notes for every material reviewed difference (organization and contributor panels)."""
    organizations, contributors = {}, {}
    for row in pd.read_csv(REVIEWED).itertuples(index=False):
        if row[8] in NO_NOTE:
            continue
        reason = PUBLIC_OVERRIDES.get((row.organization, int(row.year)), PUBLIC_REASONS[row[8]])
        shown = "no figure" if pd.isna(row.published_usd) else money(row.published_usd)
        table = row.table
        printed = "no figure" if (row.organization, int(row.year)) in NOT_PRINTED else money(row.printed_usd)
        text = (f"{MEASURE_LABELS[row.measure]} {int(row.year)}: the CEB report {row.report} ({table}, page {int(row.page)}) "
                f"prints {printed}; the CEB data shown give {shown}. {reason}")
        organizations.setdefault(str(int(row.year)), {}).setdefault(row.organization, []).append(
            {"measure": row.measure, "printed": int(row.printed_usd),
             "shown": None if pd.isna(row.published_usd) else float(row.published_usd),
             "report": row.report, "table": table, "page": int(row.page), "class": row[8], "note": text})
    for row in pd.read_csv(DETAIL_REVIEWED).itertuples(index=False):
        if row[6] in NO_NOTE:
            continue
        reason = PUBLIC_OVERRIDES.get((row.organization, int(row.year)), PUBLIC_REASONS[row[6]])
        shown = "no figure" if pd.isna(row.published_usd) else money(row.published_usd)
        source = "CEB's Table 2A data" if row.report == "CEB T2A xlsx" else f"the CEB report {row.report} (Table 2A)"
        text = (f"Voluntary earmarked contributions from {row.contributor} to {row.organization} in {int(row.year)}: "
                f"{source} gives {money(row.printed_usd)}; the CEB data shown give {shown}. {reason}")
        entry = {"contributor": row.contributor, "organization": row.organization, "printed": int(row.printed_usd),
                 "shown": None if pd.isna(row.published_usd) else float(row.published_usd),
                 "report": row.report, "class": row[6], "note": text}
        contributors.setdefault(str(int(row.year)), {}).setdefault(row.contributor, []).append(entry)
        organizations.setdefault(str(int(row.year)), {}).setdefault(row.organization, []).append(
            {"measure": "contributor_detail", **{k: entry[k] for k in ("printed", "shown", "report", "class", "note")}})
    notes = {"description": "Reviewed differences between the CEB data shown and the printed CEB reports "
                            "(data/ceb/printed-control-differences.csv, printed-detail-differences.csv). "
                            "Differences under USD 2,000 have no note.",
             "organizations": organizations, "contributors": contributors}
    NOTES.write_text(json.dumps(notes, indent=1, ensure_ascii=False) + "\n")
    return notes


if __name__ == "__main__":
    result = check()
    detail = check_detail()
    print(f"CEB printed detail check: {len(pd.read_csv(DETAIL_PRINTED))} printed T2A cells; "
          f"{len(detail)} reviewed differences, none unlisted")
    print(f"CEB printed-control check: {len(pd.read_csv(PRINTED))} printed cells; "
          f"{len(result)} reviewed differences, none unlisted")
    sys.exit(0)
