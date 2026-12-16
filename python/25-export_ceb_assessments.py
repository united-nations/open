"""Export the CEB assessments and receipts workbook independently of revenue."""
import argparse
from collections import defaultdict
from hashlib import sha256
from io import BytesIO
import csv
import json
import math
from pathlib import Path

from openpyxl import load_workbook
import requests

from utils import clean_donor_name, normalize_entity, repair_mojibake

OUT = Path("public/data")
# Reviewed identities of blank-name rows (see the file's note).
IDENTIFIER_MAPPINGS = Path("data/ceb-assessments-identifier-mappings.json")
REVENUE = Path("data/ceb/raw/revenue_by_financing_instruments_and_government_contributors.csv")
SOURCE = (
    "https://unsceb.org/assets/media/pages/Assessments-voted-assessments-received-"
    "for-current-year-and-prior-years-assessments-received-2020-2025.xlsx"
)
HEADER = (
    "ENTITY CODE", "CALENDAR YEAR", "CONTRIBUTOR TYPE", "PERCENTAGE ASSESSMENT",
    "CONTRIBUTOR IDENTIFIER", "CONTRIBUTOR NAME", "USD ASSESSMENTS AMOUNT",
    "USD AMOUNT RECEIVED FROM CURRENT YEAR'S ASSESSMENTS",
    "USD AMOUNT RECEIVED FROM PRIOR YEARS' ASSESSMENTS",
)


def load_identifier_mappings(digest: str) -> dict[int, dict]:
    """Reviewed mappings by sheet row; fails if the source or a cited row changed."""
    reviewed = json.loads(IDENTIFIER_MAPPINGS.read_text(encoding="utf-8"))
    if reviewed["workbookSha256"] != digest:
        raise ValueError(
            f"CEB assessments workbook changed (sha256 {digest}); "
            f"review {IDENTIFIER_MAPPINGS} again"
        )
    with REVENUE.open(encoding="utf-8", newline="") as handle:
        revenue = list(csv.reader(handle))
    mappings = {}
    for mapping in reviewed["rows"]:
        cited = mapping["revenueRow"]
        line = revenue[cited["line"] - 1] if cited["line"] <= len(revenue) else None
        if line is None or (
            line[0] != mapping["category"] or line[1] != cited["contributor"]
            or line[2] != str(cited["year"]) or line[3] != cited["entity"]
            or line[7] != cited["code"] or float(line[8]) != cited["amount"]
        ):
            raise ValueError(f"{IDENTIFIER_MAPPINGS}: cited revenue row changed: {cited}")
        mappings[mapping["sheetRow"]] = mapping
    return mappings


def export(workbook_bytes: bytes) -> None:
    mappings = load_identifier_mappings(sha256(workbook_bytes).hexdigest())
    mapped_sources = {(m["category"], m["sourceIdentifier"]) for m in mappings.values()}
    applied = []
    workbook = load_workbook(BytesIO(workbook_bytes), read_only=True, data_only=True)
    try:
        sheet = workbook["Data"].values
        if next(sheet) != HEADER:
            raise ValueError("Unexpected CEB assessment workbook columns")
        observations = []
        names = defaultdict(dict)
        for row_number, row in enumerate(sheet, start=2):
            entity, year, category, rate, identifier, name, assessed, current, prior = row
            amounts = (assessed, current, prior)
            if all(value is None for value in amounts) and not (
                entity and (identifier or name)
            ):
                continue
            if not entity or not isinstance(year, int) or not (identifier or name):
                raise ValueError(f"Missing observation identity at row {row_number}")
            if any(value is not None and (
                not isinstance(value, (int, float)) or not math.isfinite(value)
            ) for value in amounts):
                raise ValueError(f"Unexpected assessment amount at row {row_number}")
            key = (category, identifier or name)
            mapping = mappings.get(row_number)
            if mapping:
                if (entity, year, category, rate, identifier, name or None, assessed) != (
                    mapping["entity"], mapping["year"], mapping["category"],
                    mapping["percentageAssessment"], mapping["sourceIdentifier"],
                    None, mapping["assessed"],
                ):
                    raise ValueError(f"{IDENTIFIER_MAPPINGS}: sheet row {row_number} changed: {row}")
                key = (category, mapping["identifier"])
                applied.append(row_number)
            elif key in mapped_sources:
                raise ValueError(
                    f"Sheet row {row_number}: identifier {identifier} is not reviewed "
                    f"in {IDENTIFIER_MAPPINGS}: {row}"
                )
            if name:
                # Older workbook rows carry mis-decoded names ("TÃ¼rkiye").
                names[key][year] = clean_donor_name(repair_mojibake(name))
            observations.append((year, key, entity, amounts))
    finally:
        workbook.close()

    if not observations:
        raise ValueError("No assessment observations found")
    if sorted(applied) != sorted(mappings):
        raise ValueError(f"{IDENTIFIER_MAPPINGS}: rows not found: {sorted(set(mappings) - set(applied))}")

    years = defaultdict(lambda: defaultdict(list))
    source_codes = defaultdict(lambda: defaultdict(dict))
    for year, key, entity, amounts in observations:
        years[year][key].append([normalize_entity(entity), *amounts])
        source_codes[year][key].setdefault(normalize_entity(entity), set()).add(str(entity))

    digest = sha256(workbook_bytes).hexdigest()
    for year, contributors in sorted(years.items()):
        records = []
        for key, rows in sorted(contributors.items()):
            labels = names[key]
            name = labels[max(labels)] if labels else f"Unnamed contributor ({key[1]})"
            records.append({
                "id": ":".join(key),
                "name": name,
                "aliases": sorted(set(labels.values()) - {name}),
                "rows": sorted(rows, key=lambda row: row[0]),
                # CEB entity codes as the workbook prints them.
                "sourceCodes": {entity: sorted(codes) for entity, codes in sorted(source_codes[year][key].items())},
            })
        path = OUT / f"ceb-assessments-{year}.json"
        path.write_text(
            json.dumps(
                {"year": year, "source": SOURCE, "sha256": digest, "contributors": records},
                ensure_ascii=False, separators=(",", ":"), allow_nan=False,
            ) + "\n",
            encoding="utf-8",
        )
        print(f"{path}: {len(records)} contributors, {sum(len(r['rows']) for r in records)} observations")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workbook", type=Path, help="Use a local copy of the published workbook")
    args = parser.parse_args()
    if args.workbook:
        content = args.workbook.read_bytes()
    else:
        response = requests.get(SOURCE, timeout=60)
        response.raise_for_status()
        content = response.content
    export(content)
