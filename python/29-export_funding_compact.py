"""Export framework benchmarks alongside independently calculated source series.

No expense-based allocation of revenue is made. CEB system-wide comparisons
and Gateway cash deposits are explicitly different bases from Compact scores.
Run after the CEB and MPTF snapshots have been refreshed. Offline and deterministic.
"""
from __future__ import annotations

from collections import defaultdict
from copy import deepcopy
from decimal import Decimal
import csv
import hashlib
import json
from pathlib import Path

from utils import clean_donor_name, normalize_entity, MEMBERSHIP_NAME_ALIASES

ROOT = Path(__file__).resolve().parents[1]
ZERO = Decimal(0)
MILLION = Decimal(1_000_000)
CORE = "Voluntary core (un-earmarked) contributions"
NONCORE = "Voluntary non-core (earmarked) contributions"


def amount(value):
    """Unknown is never silently promoted to a zero contribution."""
    if value is None or str(value).strip() in {"", "-"}:
        return None
    result = Decimal(str(value))
    if not result.is_finite():
        raise ValueError(f"Non-finite amount: {value}")
    return result


def total(values):
    values = list(values)
    return None if not values or any(v is None for v in values) else sum(values, ZERO)


def ratio(numerator, denominator):
    return None if numerator is None or denominator is None or denominator <= 0 else numerator / denominator * 100


def number(value):
    return None if value is None else float(value)


def member_key(name):
    name = clean_donor_name(name)
    return MEMBERSHIP_NAME_ALIASES.get(name, name)


def point(year, value, numerator=None, denominator=None, missing=0, **details):
    return {"year": year, "value": number(value), "numerator": number(numerator),
            "denominator": number(denominator), "missingAmounts": missing, **details}


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def government_series(rows, members, controls):
    """Only explicit recipient/year controls; preserve source C01 classification."""
    years = defaultdict(lambda: defaultdict(list))
    for row in rows:
        year = int(row["calendar_year"])
        entity = normalize_entity(row["entity"])
        if (year, entity) not in controls or row["contrib_type"] != "Government":
            continue
        if member_key(row["government_donor"]) not in members or row["rev_type"] not in {CORE, NONCORE}:
            continue
        years[year][member_key(row["government_donor"])].append((row["rev_type"], amount(row["amount"])))
    output = {key: [] for key in ["core-share", "core-member-states", "core-large-contributors"]}
    top_ten = {}
    for year, donors in sorted(years.items()):
        totals = {}
        missing = sum(value is None for records in donors.values() for _, value in records)
        for donor, records in donors.items():
            # An absent financing type for an otherwise reported donor is not an
            # absent annual report. Blank observations still poison that type.
            core = total(v for kind, v in records if kind == CORE) if any(kind == CORE for kind, _ in records) else ZERO
            noncore = total(v for kind, v in records if kind == NONCORE) if any(kind == NONCORE for kind, _ in records) else ZERO
            totals[donor] = (core, noncore)
        core_total = total(values[0] for values in totals.values())
        voluntary = total(None if c is None or n is None else c + n for c, n in totals.values())
        output["core-share"].append(point(year, ratio(core_total, voluntary), core_total, voluntary, missing, contributors=len(donors)))
        qualified = None if missing else sum(c + n > 0 and c >= Decimal("0.3") * (c + n) for c, n in totals.values())
        large = None if any(c is None for c, _ in totals.values()) else sum(c > 10 * MILLION for c, _ in totals.values())
        output["core-member-states"].append(point(year, qualified, missing=missing, contributors=len(donors)))
        output["core-large-contributors"].append(point(year, large, missing=sum(c is None for c, _ in totals.values()), contributors=len(donors)))
        ranked = sorted(((c, donor) for donor, (c, _) in totals.items() if c is not None), key=lambda pair: (-pair[0], pair[1]))
        top_ten[year] = (sum((c for c, _ in ranked[:10]), ZERO), [donor for _, donor in ranked[:10]])
    return output, top_ten


def financing_series(rows, members, controls):
    years = defaultdict(list)
    for row in rows:
        year = int(row["Calendar_Year"])
        if (year, normalize_entity(row["Entity"])) not in controls:
            continue
        if row["Contributor_Type"] != "C01" or member_key(row["Contributor_Name"]) not in members:
            continue
        if row["Revenue_Code"].startswith("R03"):
            years[year].append((row["Revenue_Code"], amount(row["USD_Amount"])))
    output = {"thematic-share": [], "pooled-share": []}
    for year, records in sorted(years.items()):
        denominator = total(value for _, value in records)
        for key, code in [("thematic-share", "R03B"), ("pooled-share", "R03A")]:
            subset = [value for kind, value in records if kind == code]
            numerator = total(subset) if subset else None
            output[key].append(point(year, ratio(numerator, denominator), numerator, denominator, sum(value is None for _, value in records)))
    return output


def growth_series(revenues, top_ten):
    years = defaultdict(list)
    for row in revenues:
        if row["rev_type"] == CORE:
            years[int(row["calendar_year"])].append(amount(row["amount"]))
    residuals = {year: total(values) - top_ten[year][0] for year, values in years.items()
                 if year in top_ten and total(values) is not None}
    base = residuals.get(2022)
    if base is None or base <= 0:
        raise ValueError("Missing or nonpositive 2022 growth comparator")
    return [point(year, (value / base - 1) * 100, value, base, excludedContributors=top_ten[year][1])
            for year, value in sorted(residuals.items())]


def non_government_series(rows):
    years = defaultdict(list)
    for row in rows:
        if row["rev_type"].startswith("R03"):
            years[int(row["calendar_year"])].append((row["contrib_type"], amount(row["amount"])))
    output = []
    for year, records in sorted(years.items()):
        classified = [(kind, value) for kind, value in records if kind != "C09"]
        numerator = total(value for kind, value in classified if kind != "C01")
        denominator = total(value for _, value in classified)
        output.append(point(year, ratio(numerator, denominator), numerator, denominator,
                            sum(value is None for _, value in classified),
                            unclassifiedAmount=number(total(value for kind, value in records if kind == "C09"))))
    return output


def decoded(path):
    data = json.loads(path.read_text())
    data = json.loads(data) if isinstance(data, str) else data
    if len(data["data"]) != int(data["total"][0]["totalItems"]):
        raise ValueError(f"Incomplete source pagination: {path}")
    return data


def gateway_series(raw, manifest):
    """Read original source rows, with source-classified feeder deposits separate."""
    output = {"joint-sdg-fund": [], "peacebuilding-fund": []}
    for path in sorted(raw.glob("contributors-*.json")):
        year = int(path.stem.split("-")[-1])
        source = decoded(path)
        control = decoded(raw / f"funds-{year}.json")
        date = next(entry["retrievedAt"] for entry in manifest if entry["year"] == year and entry["kind"] == "contributors")
        for key, code in [("joint-sdg-fund", "IPS00"), ("peacebuilding-fund", "PB000")]:
            rows = [row for row in source["data"] if row["PARENT_fund_code"] == code]
            if not rows:
                continue  # Fund not reported in this source/year, never zero-filled.
            gross = total(amount(row.get("DEPOSIT")) for row in rows)
            reported = next((amount(row["DEPOSIT"]) for row in control["data"] if row["PARENT_fund_code"] == code), None)
            if gross is None or reported is None or abs(gross - reported) > Decimal("0.005"):
                raise ValueError(f"Gateway fund control mismatch: {year}/{code}")
            feeder_rows = [row for row in rows if row["contributor_type"] == "MULTILATERAL_FEEDER_FUND"]
            feeder = total(amount(row.get("DEPOSIT")) for row in feeder_rows) if feeder_rows else ZERO
            deposits = None if feeder is None else gross - feeder
            output[key].append(point(year, deposits / MILLION if deposits is not None else None,
                                     deposits, MILLION, sum(amount(row.get("DEPOSIT")) is None for row in rows),
                                     grossDeposits=number(gross), feederDeposits=number(feeder),
                                     refunds=number(total(amount(row.get("donor_refund")) for row in rows)),
                                     sourceDate=date, contributors=len(rows)))
    return output


def export(root=ROOT, write=True):
    data = json.loads((root / "data/funding-compact/framework-reported.json").read_text())
    raw = root / "data/ceb/raw"
    revenues = read_csv(raw / "revenue.csv")
    controls = {(int(row["calendar_year"]), normalize_entity(row["agency"])) for row in revenues}
    members = {member_key(row["country"]) for row in read_csv(root / "data/ceb/member_states.csv") if row["status"] == "member"}
    if len(members) != 193:
        raise ValueError("Membership reference does not identify 193 Member States")
    series, top_ten = government_series(read_csv(raw / "revenue_government_donors.csv"), members, controls)
    series.update(financing_series(read_csv(raw / "revenue_by_financing_instruments_and_government_contributors.csv"), members, controls))
    series["core-growth"] = growth_series(revenues, top_ten)
    series["non-member-state-share"] = non_government_series(read_csv(raw / "revenue_contrib_type.csv"))
    manifest = json.loads((root / "data/mptf/source-manifest.json").read_text())
    series.update(gateway_series(root / "data/mptf/raw", manifest))
    ceb_date = json.loads((root / "public/data/ceb-source.json").read_text())["retrievedAt"]
    formulas = {
        "core-share": "100 × Member State voluntary core / Member State total voluntary contributions (R02 / (R02 + R03)).",
        "core-member-states": "Count Member States with positive voluntary contributions and core / total voluntary ≥ 30%.",
        "core-large-contributors": "Count Member States with annual voluntary core contributions strictly above USD 10 million.",
        "core-growth": "100 × ((all-entity core revenue − ten largest Member State core contributions) / the equivalent 2022 amount − 1). The top ten are ranked separately each year.",
        "thematic-share": "100 × Member State R03B contributions / Member State total R03 contributions.",
        "pooled-share": "100 × Member State R03A contributions / Member State total R03 contributions. This measures recipient-side revenue classified as pooled funding, not donor deposits into pooled funds.",
        "non-member-state-share": "100 × explicitly classified non-government non-core revenue / all classified non-core revenue. Government C01 and unknown contributor C09 are excluded from the numerator; C09 is excluded from the denominator.",
        "joint-sdg-fund": "Sum IPS00 source DEPOSIT rows, excluding source-classified MULTILATERAL_FEEDER_FUND deposits; divide by USD 1 million. Refunds stay separate.",
        "peacebuilding-fund": "Sum PB000 source DEPOSIT rows, excluding source-classified MULTILATERAL_FEEDER_FUND deposits; divide by USD 1 million. Refunds stay separate.",
    }
    titles = {"non-member-state-share": "Non-government non-core funding share"}
    for indicator in data["indicators"]:
        key = indicator["id"]
        if key not in series:
            continue
        cash = key in {"joint-sdg-fund", "peacebuilding-fund"}
        notes = (["Cash receipts can fall in a different year from pledged or recognized contributions. The Gateway does not separately identify the assessed component of Peacebuilding Fund deposits; this series is not a voluntary-only reconstruction."] if cash else [
            "All UN functions are included. The development/humanitarian revenue breakdown needed to reconstruct the official Compact score is not present in these CSVs; no expenditure shares are used to allocate revenue.",
            "These are independently calculated comparisons, not 2025 official Compact scores. A difference from the framework does not establish an error in either source.",
        ])
        if key == "pooled-share":
            notes.append("This recipient-side CEB financing code is not the Compact’s donor-side development pooled-fund deposit measure. They cannot be made equivalent by selecting the same organizations.")
        if key == "non-member-state-share":
            notes.append("Government contributors outside UN membership are not reclassified as non-government. Source blanks propagate to an unavailable annual ratio; unknown contributor amounts are not assigned to non-government contributors.")
        if key in {"core-share", "core-member-states", "core-large-contributors"}:
            notes.append("Named contributors are matched to the 193-member roster using the shared name and membership aliases. Only explicit government-source records enter Member State calculations.")
        indicator["calculation"] = {"relation": "cash-basis" if cash else "broader-scope",
            "title": titles.get(key, indicator["title"]), "label": "Gateway cash deposits" if cash else "CEB system-wide comparison",
            "formula": formulas[key], "notes": notes, "observations": series[key],
            "source": "gateway" if cash else "ceb", "sourceDate": None if cash else ceb_date}
    paths = [raw / name for name in ["revenue.csv", "revenue_government_donors.csv", "revenue_by_financing_instruments_and_government_contributors.csv", "revenue_contrib_type.csv"]]
    paths += [root / "data/ceb/member_states.csv", root / "data/funding-compact/framework-reported.json",
              root / "data/mptf/source-manifest.json", root / "public/data/ceb-source.json"]
    paths += sorted((root / "data/mptf/raw").glob("contributors-*.json")) + sorted((root / "data/mptf/raw").glob("funds-*.json"))
    data["inputs"] = [{"file": str(path.relative_to(root)), "sha256": hashlib.sha256(path.read_bytes()).hexdigest()} for path in paths]
    data["sources"].update({"ceb": {"title": "CEB source CSVs", "url": "https://unsceb.org/data-download/", "date": ceb_date},
                            "gateway": {"title": "MPTF Office Gateway source ledgers", "url": "https://mptf.undp.org/", "date": max(row["retrievedAt"] for row in manifest)[:10]}})
    data["meta"]["calculatedSeries"] = len(series)
    if write:
        (root / "public/data/funding-compact.json").write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n")
    return data


if __name__ == "__main__":
    result = export()
    print(f"Funding Compact: {len(result['indicators'])} reported measures; {result['meta']['calculatedSeries']} independently calculated source comparisons.")
