"""Build check: published CEB figures against the latest printed CEB report.

data/ceb/printed-controls.csv holds the latest printing of each organization
x year cell of Table 2 (revenue by financing type; Tables 2C and 4 where they
are the later printing of the same cell) and Table 3A (expenses), in USD.
Every published figure that differs from its printed cell by more than the
rounding tolerance must be listed, with both values, in
data/ceb/printed-control-differences.csv (reviewed; DECISIONS C7). An unlisted
difference, a listed difference with other values, or a listed row that no
longer differs fails loudly. The lists are internal review records: the site
and the downloads show no notes on them.

Run: uv run python python/ceb_printed_controls.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from utils import normalize_entity  # noqa: E402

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
    path = ROOT / "data/ceb/fused/withheld_contributions.csv"
    if data == DATA and path.exists():
        rows = pd.read_csv(path)
        rows = rows[(rows.donor_type == "Government") & (rows.rev_type == "R03")]
        for (year, name, organization), group in rows.groupby(["year", "donor_name", "entity"]):
            withheld[(int(year), name, normalize_entity(organization))] = len(group)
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


if __name__ == "__main__":
    result = check()
    detail = check_detail()
    print(f"CEB printed detail check: {len(pd.read_csv(DETAIL_PRINTED))} printed T2A cells; "
          f"{len(detail)} reviewed differences, none unlisted")
    print(f"CEB printed-control check: {len(pd.read_csv(PRINTED))} printed cells; "
          f"{len(result)} reviewed differences, none unlisted")
    sys.exit(0)
