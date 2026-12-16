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
# Printed cells are rounded to USD thousands; totals add rounded parts.
TOLERANCE = {"total_revenue": 3000, "total_expenses": 3000}
CELL_TOLERANCE = 500
KEY = ["organization", "year", "measure"]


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
        tolerance = TOLERANCE.get(item.measure, CELL_TOLERANCE)
        if value is None or abs(value - item.printed_usd) > tolerance:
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


if __name__ == "__main__":
    result = check()
    print(f"CEB printed-control check: {len(pd.read_csv(PRINTED))} printed cells; "
          f"{len(result)} reviewed differences, none unlisted")
    sys.exit(0)
