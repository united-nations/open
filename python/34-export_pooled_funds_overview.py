"""Export the pooled funds overview: the overlap of the two portfolios.

Run after 28-export_mptf.py and 33-export_ocha.py. The script combines no
financial totals across sources. It reports, side by side:

- MPTF Office deposits and OCHA paid contributions, with the deposits to the
  reviewed funds that both sources report (data/pooled-funds/portfolio-overlap.json).
"""
from __future__ import annotations

from decimal import Decimal
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/data/pooled-funds-overview.json"
OVERLAP = ROOT / "data/pooled-funds/portfolio-overlap.json"
# While the MPTF Office administered the shared funds, its deposits match OCHA
# paid contributions within $200 per fund-year, in both directions, except the
# reviewed differences in OVERLAP. After that, deposits must not exceed paid.
TOLERANCE = Decimal("200")


def money(value) -> Decimal:
    if value is None:
        raise ValueError("Missing amount where a complete total is required")
    return Decimal(str(value))


def number(value: Decimal | None):
    return None if value is None else float(round(value, 2))


def portfolio_rows(mptf: dict, ocha: dict, overlap: dict[str, str], administered_through: int = 2022,
                   reviewed: dict[tuple[int, str], tuple[Decimal, Decimal]] | None = None) -> list[dict]:
    """Annual totals for both portfolios with the deposits that both report."""
    reviewed = reviewed or {}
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
                if deposits is None:
                    continue
                if paid is None or money(deposits) > money(paid) + TOLERANCE:
                    raise ValueError(f"{year} {mptf_id}: MPTF deposits {deposits} exceed OCHA paid {paid} for {ocha_id}")
                if year <= administered_through and abs(money(deposits) - money(paid)) > TOLERANCE:
                    if reviewed.get((year, mptf_id)) != (money(deposits), money(paid)):
                        raise ValueError(f"{year} {mptf_id}: MPTF deposits {deposits} differ from OCHA paid {paid} "
                                         f"by more than {TOLERANCE}; review and list it in {OVERLAP.name}")
        rows.append({
            "year": year,
            "mptfDeposits": number(money(annual["totals"]["deposits"])),
            "ochaPaid": number(money(ocha_year["totals"]["paid"])) if ocha_year else None,
            "sharedDeposits": number(shared),
        })
    for year in sorted(set(ocha_years) - {row["year"] for row in rows}):
        rows.append({"year": year, "mptfDeposits": None, "ochaPaid": number(money(ocha_years[year]["totals"]["paid"])), "sharedDeposits": None})
    return sorted(rows, key=lambda row: row["year"])



def main():
    mptf = json.loads((ROOT / "public/data/pooled-funds.json").read_text())
    ocha = json.loads((ROOT / "public/data/ocha-funds.json").read_text())
    reviewed_overlap = json.loads(OVERLAP.read_text())
    overlap = reviewed_overlap["funds"]
    reviewed = {(row["year"], row["fund"]): (money(row["mptfDeposits"]), money(row["ochaPaid"]))
                for row in reviewed_overlap.get("reviewedDifferences", [])}
    payload = {
        "meta": {
            "mptfSnapshotAt": mptf["meta"]["snapshotAt"],
            "ochaSnapshotAt": ocha["meta"]["snapshotAt"],
            "sharedFunds": overlap,
        },
        "portfolios": portfolio_rows(mptf, ocha, overlap, reviewed_overlap["administeredByMptfThrough"], reviewed),
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Pooled funds overview: {len(payload['portfolios'])} portfolio years")


if __name__ == "__main__":
    main()
