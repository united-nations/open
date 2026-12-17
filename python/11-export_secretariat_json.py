"""Export the Secretariat overview (``secretariat-overview-{year}.json``).

Source: ``data/un-secretariat-expenses.csv`` (2019-2023) and the annual ARWO
extracts (2024-2025) made by ``10-extract_arwo_expenses.py``. Reviewed input
corrections are listed in ``data/secretariat-expenses-reviewed-corrections.json``.

The export fails when an input row disagrees with a printed control and the
difference is not in ``data/secretariat-overview-reviewed-differences.json``
(``secretariat_controls.py``), or when an ITC row does not reproduce the
Swiss-franc conversion in its note (``reconcile_arwo_chf_rates.py``).
Every record carries ``amountBasis``: what its amount measures.
"""

import json
from pathlib import Path

import pandas as pd

from domain_taxonomies import load_secretariat_taxonomies
from secretariat_entities import load_secretariat_entities
from secretariat_expenses import load_secretariat_expenses
from utils import normalize_entity
from reconcile_arwo_chf_rates import check as check_chf_conversions
from secretariat_controls import check_overview_controls
from secretariat_ledger import IRMCT, MISSION, SUPPORT, resolve_records, build_overview


OUT = Path("public/data")

PART_ID_FIXES = {"ViII": "VIII"}
PART_DESC_FIXES = {
    "Public information": "Global Communications",
    "Safety and Security": "Safety and security",
}

# Mission-account and support-account performance reports and IRMCT budget
# reports: one definition, in the ledger.
MISSION_ACCOUNT_REFERENCES = MISSION
SUPPORT_ACCOUNT_REFERENCES = SUPPORT
OTHER_ASSESSED_NON_PK_REFERENCES = IRMCT

SECRETARIAT_TAXONOMIES = load_secretariat_taxonomies()
SOURCE_KEYS = {
    source_label: source["key"]
    for source in SECRETARIAT_TAXONOMIES["funding_sources"]
    for source_label in source["source_labels"]
}

SECRETARIAT_ENTITIES = load_secretariat_entities()


def load() -> pd.DataFrame:
    df = load_secretariat_expenses().rename(
        columns={
            "PRIORITY_AREA": "priority_area",
            "PART_ID": "part_id",
            "PART_DESCRIPTION": "part_desc",
            "SECTION_ID": "section_id",
            "SECTION_DESCRIPTION": "section_desc",
            "ENTITY": "entity",
            "YEAR": "year",
            "FINANCIAL_YEAR": "financial_year",
            "AMOUNT": "amount",
            "SOURCE_TYPE": "source_type",
            "REFERENCE": "reference",
            "NOTE": "note",
        }
    )
    df["entity"] = df["entity"].apply(normalize_entity)
    df["part_id"] = df["part_id"].replace(PART_ID_FIXES)
    df["part_desc"] = df["part_desc"].replace(PART_DESC_FIXES)
    df["section_id"] = df["section_id"].astype(str)

    unexpected_sources = set(df["source_type"]) - set(SOURCE_KEYS)
    assert not unexpected_sources, f"Unexpected source types: {unexpected_sources}"

    other_assessed_refs = set(
        df.loc[df["source_type"] == "Other Assessed", "reference"]
    )
    classified_refs = (
        MISSION_ACCOUNT_REFERENCES
        | SUPPORT_ACCOUNT_REFERENCES
        | OTHER_ASSESSED_NON_PK_REFERENCES
    )
    assert other_assessed_refs == classified_refs, (
        "Every Other Assessed reference must be explicitly classified; "
        f"missing={other_assessed_refs - classified_refs}, "
        f"unused={classified_refs - other_assessed_refs}"
    )
    return df


def export() -> None:
    df = load()
    check_chf_conversions()
    check_overview_controls()
    records, taxonomy, snapshots = resolve_records()
    years = sorted(int(year) for year in df["year"].unique())
    print(f"Loaded {len(df)} rows, years {years[0]}-{years[-1]}")
    for year in years:
        overview = build_overview(year, [r for r in records if r["year"] == year], taxonomy, snapshots)
        (OUT / f"secretariat-overview-{year}.json").write_text(json.dumps(overview, indent=2))
        print(f"{year}: ${overview['meta']['total'] / 1e9:.2f}B in {len(overview['records'])} records")


if __name__ == "__main__":
    export()
