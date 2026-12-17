"""Reproduce ITC CHF conversions in ARWO notes; fail on any row that does not.

Run from any directory: uv run python python/reconcile_arwo_chf_rates.py
``check()`` is a blocking step of 11-export_secretariat_json.py: every ITC row
with a rate note must equal the note's SwF amount divided by the note's rate
(within source rounding), and the rate must be the reviewed ITC rate of the
expenditure year in data/itc-chf-expenditure-rates.json (owner decision B3:
the rate that the budget document applies to that year's expenditure). A row
that keeps an earlier rate (for example the following year's budget rate) fails.
Reviewed source-rate evidence: docs/research/arwo-chf-conversion.md.
"""
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
import csv
import json
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "python"))
from ppb_chf_layout import itc_rate  # noqa: E402

NOTE = re.compile(r"^([\d ]+(?:\.\d+)?) SwF (\d+\.\d+) to \$1\.00$")


def cents(amount):
    return format(amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP), "f")


def reconcile():
    controls = {
        row["expenditureYear"]: Decimal(row["amountChf"])
        for row in json.loads((ROOT / "data/ppb-chf-source-controls.json").read_text())
    }
    annual = json.loads((ROOT / "data/un-chf-operational-rates.json").read_text())
    results = []
    for path in sorted((ROOT / "data").glob("un-secretariat-expenses*.csv")):
        with path.open(newline="") as source:
            for row in csv.DictReader(source):
                if row["ENTITY"] != "ITC" or row["SOURCE_TYPE"] != "Voluntary":
                    continue
                year = int(row["YEAR"])
                match = NOTE.fullmatch(row["NOTE"])
                if not match:
                    results.append({"expenditureYear": year, "status": "no_rate_in_source_note"})
                    continue
                chf = Decimal(match[1].replace(" ", "")) * 1000
                rate = Decimal(match[2])
                source_rate = itc_rate(year)
                if controls[year] != chf:
                    raise ValueError(f"ARWO note and reviewed PPB CHF control differ: {year}")
                reported = Decimal(row["AMOUNT"])
                converted = chf / rate
                # Source rounding: below one dollar (2021: the input is 0.64 above).
                if abs(reported - converted) < Decimal("1"):
                    status = "division_matches_within_source_rounding"
                elif abs(reported - chf * rate) < Decimal("1"):
                    status = "multiplication_matches_within_source_rounding"
                else:
                    status = "does_not_match_stated_amount_and_rate"
                results.append({
                    "expenditureYear": year,
                    "amountChf": str(chf),
                    "chfPerUsd": str(rate),
                    "reviewedChfPerUsd": source_rate['chfPerUsd'],
                    "rateRule": source_rate['rule'],
                    "rateSource": source_rate['symbol'],
                    "rateSourceLocation": source_rate['location'],
                    "rateSourceUrl": source_rate['url'],
                    "usdUsingStatedRate": cents(converted),
                    "sourceUsd": str(reported),
                    "sourceMinusStatedConversionUsd": cents(reported - converted),
                    "portalAnnualAverageUsd": cents(chf * Decimal(annual["annualUsdPerChf"][str(year)])),
                    "status": status,
                })
    return sorted(results, key=lambda row: row["expenditureYear"])


def check():
    """Raise unless every converted ITC row reproduces its note."""
    results = reconcile()
    problems = [
        row for row in results
        if row["status"] not in {"division_matches_within_source_rounding", "no_rate_in_source_note"}
        or ("reviewedChfPerUsd" in row and Decimal(row["chfPerUsd"]) != Decimal(row["reviewedChfPerUsd"]))
    ]
    if problems:
        raise ValueError("ITC CHF conversion does not reproduce the row note: "
                         + json.dumps(problems, indent=2))
    # Rows without a rate note must be the reviewed USD-basis years.
    unconverted = {row["expenditureYear"] for row in results if row["status"] == "no_rate_in_source_note"}
    if unconverted != REVIEWED_USD_ROWS:
        raise ValueError(f"ITC rows without a rate note: {sorted(unconverted)}; reviewed {sorted(REVIEWED_USD_ROWS)}")
    return results


# Every ITC row is converted from the budget document's Swiss francs (owner
# decision: 2019 and 2020 too, as in the programme budget).
REVIEWED_USD_ROWS: set[int] = set()


if __name__ == "__main__":
    print(json.dumps(check(), indent=2))
