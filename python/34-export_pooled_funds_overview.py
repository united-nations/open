"""Export the pooled funds overview: portfolio overlap and CEB pooled revenue.

Run after 28-export_mptf.py and 33-export_ocha.py. The script combines no
financial totals across sources. It reports, side by side:

- MPTF Office deposits and OCHA paid contributions, with the deposits to the
  reviewed funds that both sources report (data/pooled-funds/portfolio-overlap.json).
- CEB revenue sub-types R03A (UN inter-agency pooled funds), R03B (single-agency
  thematic funds) and R03C (global vertical funds), as reported by the
  receiving organizations. CEB splits earmarked revenue into sub-types only
  from 2018; earlier years are unavailable, not zero.
"""
from __future__ import annotations

import csv
from decimal import Decimal
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/data/pooled-funds-overview.json"
OVERLAP = ROOT / "data/pooled-funds/portfolio-overlap.json"
CEB_REVENUE = ROOT / "data/ceb/clean/revenue.csv"
CEB_SUBTYPES = {"R03A": "interAgencyPooled", "R03B": "singleAgencyThematic", "R03C": "globalVertical"}
CEB_FIRST_SUBTYPE_YEAR = 2018
EARMARKED = "Voluntary non-core (earmarked) contributions"
# Shared deposits match OCHA paid contributions within $200 per fund-year (2019–2022).
TOLERANCE = Decimal("500")


def money(value) -> Decimal:
    if value is None:
        raise ValueError("Missing amount where a complete total is required")
    return Decimal(str(value))


def number(value: Decimal | None):
    return None if value is None else float(round(value, 2))


def portfolio_rows(mptf: dict, ocha: dict, overlap: dict[str, str]) -> list[dict]:
    """Annual totals for both portfolios with the deposits that both report."""
    secretariat = {
        fund_id
        for fund_id, fund in mptf["funds"].items()
        if fund.get("typology") == "UN Secretariat Fund" and fund.get("category") == "Humanitarian"
    }
    if secretariat != set(overlap):
        raise ValueError(f"Review the portfolio overlap list: MPTF humanitarian Secretariat funds {sorted(secretariat)} != reviewed {sorted(overlap)}")
    missing = set(overlap.values()) - set(ocha["funds"])
    if missing:
        raise ValueError(f"Overlap funds missing from OCHA registry: {sorted(missing)}")
    ocha_years = {annual["year"]: annual for annual in ocha["annual"]}
    rows = []
    for annual in mptf["annual"]:
        year = annual["year"]
        shared = sum(
            (money(annual["funds"][fund_id]["deposits"]) for fund_id in overlap if annual["funds"].get(fund_id, {}).get("deposits") is not None),
            Decimal(0),
        )
        ocha_year = ocha_years.get(year)
        if ocha_year:
            for mptf_id, ocha_id in overlap.items():
                deposits = annual["funds"].get(mptf_id, {}).get("deposits")
                paid = ocha_year["funds"].get(ocha_id, {}).get("paid")
                if deposits is not None and (paid is None or money(deposits) > money(paid) + TOLERANCE):
                    raise ValueError(f"{year} {mptf_id}: MPTF deposits {deposits} exceed OCHA paid {paid} for {ocha_id}")
        rows.append({
            "year": year,
            "mptfDeposits": number(money(annual["totals"]["deposits"])),
            "ochaPaid": number(money(ocha_year["totals"]["paid"])) if ocha_year else None,
            "sharedDeposits": number(shared),
        })
    for year in sorted(set(ocha_years) - {row["year"] for row in rows}):
        rows.append({"year": year, "mptfDeposits": None, "ochaPaid": number(money(ocha_years[year]["totals"]["paid"])), "sharedDeposits": None})
    return sorted(rows, key=lambda row: row["year"])


def ceb_rows(path: Path = CEB_REVENUE) -> list[dict]:
    """System totals of the pooled revenue sub-types, by year."""
    totals: dict[int, dict[str, Decimal]] = {}
    with path.open(newline="") as handle:
        for row in csv.DictReader(handle):
            if not row["amount"].strip():
                # Same rule as ceb_data.revenue_controls: a blank observation
                # stays unknown; it must not hide a pooled sub-type amount.
                if row["sub_type"].strip() in CEB_SUBTYPES:
                    raise ValueError(f"Blank CEB pooled revenue amount: {row}")
                continue
            year = int(row["calendar_year"])
            amount = Decimal(row["amount"])
            year_totals = totals.setdefault(year, {})
            year_totals["total"] = year_totals.get("total", Decimal(0)) + amount
            if row["rev_type"] == EARMARKED:
                year_totals["earmarked"] = year_totals.get("earmarked", Decimal(0)) + amount
                code = row["sub_type"].strip()
                if code in CEB_SUBTYPES:
                    key = CEB_SUBTYPES[code]
                    year_totals[key] = year_totals.get(key, Decimal(0)) + amount
                elif year >= CEB_FIRST_SUBTYPE_YEAR and code == "R03":
                    raise ValueError(f"{year}: earmarked revenue without a sub-type; sub-type totals would be incomplete")
    rows = []
    for year in sorted(y for y in totals if y >= CEB_FIRST_SUBTYPE_YEAR):
        values = totals[year]
        rows.append({
            "year": year,
            **{key: number(values.get(key, Decimal(0))) for key in CEB_SUBTYPES.values()},
            "earmarked": number(values["earmarked"]),
            "total": number(values["total"]),
        })
    return rows


def main():
    mptf = json.loads((ROOT / "public/data/pooled-funds.json").read_text())
    ocha = json.loads((ROOT / "public/data/ocha-funds.json").read_text())
    overlap = json.loads(OVERLAP.read_text())["funds"]
    payload = {
        "meta": {
            "mptfSnapshotAt": mptf["meta"]["snapshotAt"],
            "ochaSnapshotAt": ocha["meta"]["snapshotAt"],
            "sharedFunds": overlap,
        },
        "portfolios": portfolio_rows(mptf, ocha, overlap),
        "ceb": ceb_rows(),
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Pooled funds overview: {len(payload['portfolios'])} portfolio years, {len(payload['ceb'])} CEB years")


if __name__ == "__main__":
    main()
