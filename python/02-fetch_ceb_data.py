import requests
import hashlib
import json
import io
import math
import sys
from pathlib import Path
from datetime import datetime
import pandas as pd
import shutil
from ceb_data import normalize_frame, select_geographic_totals, select_sdg_expenses, revenue_controls
from utils import normalize_entity

ceb = Path("data/ceb")
raw = ceb / "raw"
raw.mkdir(parents=True, exist_ok=True)
clean = ceb / "clean"
clean.mkdir(parents=True, exist_ok=True)

# Minimum established coverage; newer release years are discovered per dataset.
FIRST_YEARS = {
    "revenue.csv": 2011, "revenue_sub_agency.csv": 2011,
    "revenue_by_financing_instruments_and_government_contributors.csv": 2018,
    "revenue_government_donors.csv": 2013, "revenue_non_gov_donors.csv": 2013,
    "revenue_contrib_type.csv": 2021, "expenses_sub_agency.csv": 2011,
    "expenses_by_country_region_sub_agency.csv": 2013, "expenses_sdgs.csv": 2018,
}

ceb_files = [
    "revenue.csv", # Revenue
    "revenue_sub_agency.csv", # Revenue by Entity
    "revenue_by_financing_instruments_and_government_contributors.csv", # Revenue by Financing Instruments (including sub-types) and Government Contributors
    "revenue_government_donors.csv", # Revenue By Government Donors
    "revenue_non_gov_donors.csv", # Revenue By Non-Government Donors
    "revenue_contrib_type.csv", # Revenue By Contributor Type
    "expenses_sub_agency.csv", # Expenses
    "expenses_by_country_region_sub_agency.csv", # Expenses By Geographic Location
    "expenses_sdgs.csv", # Expenses By SDG
]

def fetch_files():
    url = "https://unsceb.org/assets/data/FS/"
    snapshot = raw / "snapshots" / datetime.now().strftime("%Y%m%dT%H%M%S%f")
    snapshot.mkdir(parents=True)
    manifest = []
    for file in ceb_files:
        f = requests.get(url + file, timeout=90)
        f.raise_for_status()
        encoding = "utf-8"
        try:
            frame = pd.read_csv(io.BytesIO(f.content), encoding=encoding)
        except UnicodeDecodeError:
            encoding = "cp1252"
            frame = pd.read_csv(io.BytesIO(f.content), encoding=encoding)
        if not any(str(column).strip().lower() == "calendar year" or str(column).strip().lower() == "calendar_year" for column in frame.columns):
            raise ValueError(f"Unexpected CSV schema: {file}")
        (snapshot / file).write_bytes(f.content)
        manifest.append({"file": file, "url": f.url, "sha256": hashlib.sha256(f.content).hexdigest(), "rows": len(frame), "encoding": encoding})
        (snapshot / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"Downloaded immutable candidate snapshot to {snapshot}; reconcile before promoting to raw/ and clean/.")

CORRECTIONS = ceb / "reviewed-source-corrections.json"


PRINT_ROUNDING = 500  # printed cells are in thousands of US dollars


def implied_rate_interval(rows: list[dict]) -> tuple[float, float]:
    """Rates (units per USD) at which every printed row is reproduced within the print rounding."""
    low, high = 0.0, float("inf")
    for row in rows:
        if abs(row["printed_usd"]) <= PRINT_ROUNDING:
            continue  # a cell of USD 500 or less does not bound the rate
        a, b = sorted((row["raw_amount"] / (row["printed_usd"] + PRINT_ROUNDING),
                       row["raw_amount"] / (row["printed_usd"] - PRINT_ROUNDING)))
        low, high = max(low, a), min(high, b)
    if low > high:
        raise ValueError("No single rate reproduces the printed rows")
    return low, high


def convert_currency_rows(item: dict, frame: pd.DataFrame, selected: pd.Series) -> None:
    """Apply a reviewed currency conversion (in place); fail on any change of rows, rates or print."""
    name = item["id"]
    found = {entity: {"rows": int(len(rows)), "sum": round(float(rows.amount.sum()), 2)}
             for entity, rows in frame[selected].groupby("entity")}
    if found != item["expected"]:
        raise ValueError(f"Reviewed correction {name}: raw rows changed: {found} != {item['expected']}")
    if set(item["currencies"]) != set(item["expected"]) or set(item["currencies"].values()) != set(item["rates"]):
        raise ValueError(f"Reviewed correction {name}: currencies and rates do not cover the scope")
    for currency, spec in item["rates"].items():
        printed = [row for row in item["rows"]
                   if item["currencies"][row["entity"]] == currency and row["printed_usd"] is not None]
        low, high = implied_rate_interval(printed)
        three_decimals = [k / 1000 for k in range(math.ceil(low * 1000), math.floor(high * 1000) + 1)]
        if (len(printed) != spec["printed_rows"] or [round(low, 6), round(high, 6)] != spec["consistent_interval"]
                or three_decimals != [spec["per_usd"]]):
            raise ValueError(f"Reviewed correction {name}: {currency} rate {spec['per_usd']} is not the only three-decimal "
                             f"rate that reproduces the print ({len(printed)} rows, interval {low:.6f}-{high:.6f})")
    listed = pd.Series(False, index=frame.index)
    for row in item["rows"]:
        hit = (selected & (frame.entity == row["entity"]) & (frame.government_donor == row["government_donor"])
               & (frame.rev_type == row["rev_type"]) & ((frame.amount - row["raw_amount"]).abs() < 0.01))
        if hit.sum() != 1 or int(frame.index[hit][0]) + 2 != row["source_row"]:
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} matches {int(hit.sum())} rows")
        if listed[hit].any():
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} is listed twice")
        listed |= hit
        if row["currency"] != item["currencies"][row["entity"]]:
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} has another currency")
        converted = round(row["raw_amount"] / item["rates"][row["currency"]]["per_usd"], 2)
        if abs(converted - row["corrected_amount"]) > 0.005:
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} converts to {converted}, "
                             f"not {row['corrected_amount']}")
        if row["printed_usd"] is not None and abs(converted - row["printed_usd"]) > PRINT_ROUNDING:
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} converts to {converted}, "
                             f"printed {row['printed_usd']}")
        if row.get("printed_dash") and abs(converted) >= PRINT_ROUNDING:
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} converts to {converted}, printed dash")
        if not row.get("source" if row["printed_usd"] is not None or row.get("printed_dash") else "reason"):
            raise ValueError(f"Reviewed correction {name}: row {row['source_row']} has no citation or reason")
        frame.loc[hit, "amount"] = converted
    if (listed != selected).any():
        raise ValueError(f"Reviewed correction {name}: {int((selected & ~listed).sum())} rows not listed")


def apply_reviewed_corrections(fn: str, frame: pd.DataFrame, corrections: list[dict]) -> tuple[pd.DataFrame, list[dict]]:
    """Apply the reviewed corrections of clear raw errors; fail on any mismatch.

    set_amount: one row, with the recorded raw amount, gets the printed amount.
    set_donor: one row, with the recorded raw amount, gets the government
    contributor that the printed table gives for that amount (the amount stays).
    set_amount_rows: every row in the scope is listed, with its raw amount and
    either its printed amount or null (unknown); the scope's row count and sum
    per entity must still match.
    withhold_row: one row, with the recorded raw amount, becomes unknown
    (blank). Rows are not deleted, so source_row numbers stay those of the raw file.
    withhold_detail: the matched rows become unknown (blank), with the
    recorded row count and sum per entity, so a changed raw file fails here.
    convert_currency_rows: every row in the scope is listed, with its raw amount
    in the organization's currency; each gets raw / rate (units per US dollar).
    The rates must be the only three-decimal rates that reproduce every printed
    cell within USD 500, each converted amount must equal the recorded one, and
    each printed row must reproduce its printed value.
    """
    applied = []
    frame = frame.copy()
    for item in (c for c in corrections if c["file"] == fn):
        match = item["match"]
        selected = pd.Series(True, index=frame.index)
        for column, value in match.items():
            if column == "rev_type_not":
                selected &= frame["rev_type"] != value
            elif isinstance(value, list):
                selected &= frame[column].isin(value)
            else:
                selected &= frame[column] == value
        if item["action"] in {"set_amount", "set_donor", "withhold_row"}:
            selected &= (frame.amount - item["raw_amount"]).abs() < 0.01
            if selected.sum() != 1:
                raise ValueError(f"Reviewed correction {item['id']} matches {int(selected.sum())} rows in {fn}, not 1")
            if item["action"] == "set_amount":
                frame.loc[selected, "amount"] = item["corrected_amount"]
            elif item["action"] == "set_donor":
                if int(frame.index[selected][0]) + 2 != item["source_row"]:
                    raise ValueError(f"Reviewed correction {item['id']}: raw row moved from {item['source_row']}")
                frame.loc[selected, "government_donor"] = item["corrected_donor"]
            else:
                frame.loc[selected, "amount"] = float("nan")
        elif item["action"] == "set_amount_rows":
            # Every row in the scope is listed once: printed value or unknown.
            entity_column = "entity" if "entity" in frame else "agency"
            found = {entity: {"rows": int(len(rows)), "sum": round(float(rows.amount.sum()), 2)}
                     for entity, rows in frame[selected].groupby(entity_column)}
            if found != item["expected"]:
                raise ValueError(f"Reviewed correction {item['id']}: raw rows changed: {found} != {item['expected']}")
            listed, withheld = pd.Series(False, index=frame.index), pd.Series(False, index=frame.index)
            for row in item["rows"]:
                hit = (selected & (frame[entity_column] == row["entity"])
                       & (frame.government_donor == row["government_donor"]) & (frame.rev_type == row["rev_type"])
                       & ((frame.amount - row["raw_amount"]).abs() < 0.01))
                if hit.sum() != 1 or int(frame.index[hit][0]) + 2 != row["source_row"]:
                    raise ValueError(f"Reviewed correction {item['id']}: row {row['source_row']} matches {int(hit.sum())} rows")
                listed |= hit
                if row["corrected_amount"] is None:
                    withheld |= hit
                else:
                    frame.loc[hit, "amount"] = row["corrected_amount"]
            if (listed != selected).any():
                raise ValueError(f"Reviewed correction {item['id']}: {int((selected & ~listed).sum())} rows not listed")
            frame.loc[withheld, "amount"] = float("nan")
            selected = withheld
        elif item["action"] == "convert_currency_rows":
            convert_currency_rows(item, frame, selected)
        elif item["action"] == "withhold_detail":
            entity_column = "entity" if "entity" in frame else "agency"
            found = {entity: {"rows": int(len(rows)), "sum": round(float(rows.amount.sum()), 2)}
                     for entity, rows in frame[selected].groupby(entity_column)}
            if found != item["expected"]:
                raise ValueError(f"Reviewed correction {item['id']}: raw rows changed: {found} != {item['expected']}")
            frame.loc[selected, "amount"] = float("nan")
        else:
            raise ValueError(f"Unknown correction action: {item['action']}")
        record = {"id": item["id"], "file": fn, "action": item["action"], "rows": int(selected.sum()),
                  "source": item["source"]}
        if item["action"] == "set_amount_rows":
            record["correctedRows"] = sum(row["corrected_amount"] is not None for row in item["rows"])
        elif item["action"] == "convert_currency_rows":
            record["convertedRows"] = int(selected.sum())
        if item["action"] not in {"set_amount", "set_donor", "convert_currency_rows"}:
            # Withheld rows stay unknown, not deleted: later steps list them
            # (by raw CSV row) apart from source blanks.
            record["csvRows"] = [int(i) + 2 for i in frame.index[selected]]
        applied.append(record)
    return frame, applied


def clean_and_validate(source=raw):
    dfs = {}
    register = Path("public/data/ceb-source.json")
    previous = json.loads(register.read_text()) if register.exists() else None
    previous_years = {entry['file']: set(entry['years']) for entry in previous['files']} if previous else {}
    provenance = {"retrievedAt": datetime.now().date().isoformat(), "files": [],
                  "notes": ["Missing donor amounts are unknown, not zero. Known amounts are reconciled to entity/instrument controls; differences remain Unattributed.",
                            "Geographic totals select E06, excluding overlapping E06A/B/C components.",
                            "SDG expenses include EXP accrual expenses and BUD/legacy BUG budgetary-basis expenditure; original financial-information codes are retained."],
                  "nonReporting": {}, "reviewedCorrections": []}
    corrections = json.loads(CORRECTIONS.read_text(encoding="utf-8"))["corrections"]
    for fn in ceb_files:
        payload = (source / fn).read_bytes()
        try:
            frame = pd.read_csv(io.BytesIO(payload), encoding="utf-8")
        except UnicodeDecodeError:
            frame = pd.read_csv(io.BytesIO(payload), encoding="cp1252")
        frame = normalize_frame(frame)
        raw_blanks = set(frame.index[frame.amount.isna()])
        frame, applied = apply_reviewed_corrections(fn, frame, corrections)
        provenance["reviewedCorrections"].extend(applied)
        coverage = sorted(int(y) for y in frame.calendar_year.unique())
        required = set(range(FIRST_YEARS[fn], 2025)) | previous_years.get(fn, set())
        if not required.issubset(coverage):
            raise ValueError(f"Lost historical coverage in {fn}: {required - set(coverage)}")
        if fn == "expenses_sub_agency.csv" and frame.amount.isna().any():
            raise ValueError(f"Missing authoritative control amount in {fn}")
        # Source blanks only; withheld rows are listed under reviewedCorrections.
        missing = frame[frame.amount.isna() & frame.index.isin(raw_blanks)]
        provenance["files"].append({"file": fn, "url": "https://unsceb.org/assets/data/FS/" + fn,
            "sha256": hashlib.sha256(payload).hexdigest(), "rows": len(frame), "years": coverage,
            "missingAmounts": [{"csvRow": int(i) + 2, **row.drop(labels="amount").dropna().to_dict()}
                               for i, row in missing.iterrows()]})
        dfs[fn] = frame
    controls = dfs["revenue.csv"]
    detail = dfs["revenue_sub_agency.csv"]
    # CEB's published 2025 non-submission note applies only while the release
    # actually omits ITC; a later completed report must clear the UI disclosure.
    if 2025 in set(controls.calendar_year) and 'ITC' not in set(controls.loc[controls.calendar_year == 2025, 'agency']):
        provenance["nonReporting"]["2025"] = ["ITC"]
    for frame in (controls, detail):
        frame["agency"] = frame.agency.map(normalize_entity)
    keys = ["calendar_year", "agency", "rev_type"]
    expected = detail.groupby(keys).amount.sum(min_count=1)
    reported = controls.groupby(keys).amount.sum(min_count=1)
    differences = reported.subtract(expected).dropna()
    provenance["revenuePresentationDifferences"] = [
        {"year": int(year), "entity": entity, "instrument": instrument, "difference": float(amount)}
        for (year, entity, instrument), amount in differences.items() if abs(amount) > 0.01]
    revenue_controls(controls)
    select_geographic_totals(dfs["expenses_by_country_region_sub_agency.csv"])
    select_sdg_expenses(dfs["expenses_sdgs.csv"])
    unapplied = {item["id"] for item in corrections} - {item["id"] for item in provenance["reviewedCorrections"]}
    if unapplied:
        raise ValueError(f"Reviewed corrections not applied: {sorted(unapplied)}")
    withheld = [{"file": item["file"], "source_row": row, "correction_id": item["id"]}
                for item in provenance["reviewedCorrections"] for row in item.get("csvRows", [])]
    pd.DataFrame(withheld, columns=["file", "source_row", "correction_id"]).to_csv(clean / "withheld_rows.csv", index=False)
    for item in provenance["reviewedCorrections"]:
        item.pop("csvRows", None)
    for fn, frame in dfs.items():
        frame.to_csv(clean / fn, index=False)
        if source != raw:
            shutil.copyfile(source / fn, raw / fn)
    # Small, published provenance register; raw blanks remain untouched in the archive.
    if previous:
        hashes = lambda metadata: {entry['file']: entry['sha256'] for entry in metadata['files']}
        if hashes(previous) == hashes(provenance):
            provenance['retrievedAt'] = previous['retrievedAt']
    register.write_text(json.dumps(provenance, indent=2, allow_nan=False) + "\n")
    print("CEB source promoted; coverage:", {fn: int(df.calendar_year.max()) for fn, df in dfs.items()})



if __name__ == "__main__":
    if "--fetch-snapshot" in sys.argv:
        fetch_files()
    else:
        source = Path(sys.argv[sys.argv.index("--snapshot") + 1]) if "--snapshot" in sys.argv else raw
        clean_and_validate(source)
