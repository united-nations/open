"""Build checks: Secretariat overview input rows against printed controls.

Three checks, each per year (run by 11-export_secretariat_json.py and by
python/tests/test_secretariat_controls.py):

* regular_budget_section: Regular assessed rows summed by budget section ==
  the section's regular-budget expenditure in the programme budget that the
  rows cite (public/data/budget-ppb-expenditure-{year}.json, whose sections
  add up to the Introduction total), within $1,000.
* peacekeeping_component: mission, UNLB/UNGSC and RSCE rows == printed
  expenditure by peacekeeping component in the consolidated overview report;
  support-account rows summed == the printed support-account expenditure
  (data/peacekeeping-overview-controls.json), within $1.
* trust_fund_expenses: voluntary rows of one named trust fund == the fund's
  "Total expenses" in the audited trust-fund schedules
  (data/trust-fund-schedules/stage2/statement-facts.csv). The annual-report
  rows use a slightly different measure, so only material differences count:
  more than $1 million, or the overview higher than the schedule by more than
  $1,000.

A difference that is not listed in data/secretariat-overview-reviewed-
differences.json fails the build; so does a listed difference that changed or
no longer exists.
"""
from __future__ import annotations

import json
from collections import defaultdict
from pathlib import Path

import pandas as pd

from secretariat_expenses import load_secretariat_expenses
from trust_fund_entity_crosswalk import normalize_fund_name

ROOT = Path(__file__).resolve().parents[1]
REVIEWED = ROOT / "data/secretariat-overview-reviewed-differences.json"
PKO_CONTROLS = ROOT / "data/peacekeeping-overview-controls.json"
MISSION_REFERENCES = {"A/74/736", "A/75/786", "A/76/717", "A/77/779", "A/78/726", "A/79/788", "A/80/643"}
SUPPORT_REFERENCES = {"A/74/743", "A/75/656", "A/76/596", "A/77/631", "A/78/638", "A/79/680", "A/80/631"}
SECTION_TOLERANCE = 1_000
FUND_MATERIAL = 1_000_000
FUND_OVER = 1_000


def regular_budget_section_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    out = {}
    regular = frame[frame.SOURCE_TYPE == "Regular assessed"]
    for year in sorted(regular.YEAR.unique()):
        ppb = json.loads((ROOT / f"public/data/budget-ppb-expenditure-{year}.json").read_text())
        printed = {n["code"]: n["values"].get("regular_budget", 0) for n in ppb["nodes"] if n["tier"] == "section"}
        rows = regular[regular.YEAR == year]
        reported = rows.groupby(rows.SECTION_ID.astype(str)).AMOUNT.sum().to_dict()
        for section in sorted(set(printed) | set(reported)):
            difference = reported.get(section, 0) - (printed.get(section) or 0)
            if abs(difference) > SECTION_TOLERANCE:
                out[("regular_budget_section", int(year), section)] = round(difference)
    return out


def peacekeeping_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    from utils import normalize_entity
    controls = {c["year"]: c for c in json.loads(PKO_CONTROLS.read_text())["years"]}
    assessed = frame[frame.SOURCE_TYPE == "Other Assessed"]
    out = {}
    for year in sorted(assessed.YEAR.unique()):
        rows = assessed[assessed.YEAR == year]
        missions = rows[rows.REFERENCE.isin(MISSION_REFERENCES)]
        support = rows[rows.REFERENCE.isin(SUPPORT_REFERENCES)]
        if missions.empty and support.empty:
            continue
        control = controls[int(year)]
        if set(missions.REFERENCE) - {control["symbol"]}:
            raise ValueError(f"{year}: mission rows cite {sorted(set(missions.REFERENCE))}, control {control['symbol']}")
        printed = {c["code"]: c["expenditure"] for c in control["components"]}
        reported = missions.groupby(missions.ENTITY.map(normalize_entity)).AMOUNT.sum().to_dict()
        reported = {("UNLB" if code == "UNGSC Brindisi" else code): amount for code, amount in reported.items()}
        reported["SUPPORT_ACCOUNT"] = support.AMOUNT.sum()
        for code in sorted(set(printed) | set(reported)):
            difference = reported.get(code, 0) - printed.get(code, 0)
            if abs(difference) > 1:
                out[("peacekeeping_component", int(year), code)] = round(difference)
    return out


def trust_fund_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    arrangements = json.loads((ROOT / "data/secretariat-funding-arrangements.json").read_text())
    facts = pd.read_csv(ROOT / "data/trust-fund-schedules/stage2/statement-facts.csv")
    expenses = facts[(facts.line_item == "Total expenses") & (facts.calendar_year == facts.period_year)]
    printed = expenses.groupby(["calendar_year", "fund_code"]).amount_usd.first().to_dict()
    last_year = int(facts.calendar_year.max())
    voluntary = frame[frame.SOURCE_TYPE == "Voluntary"]
    sums: dict[tuple, float] = defaultdict(float)
    for row in voluntary.itertuples():
        arrangement = arrangements.get(normalize_fund_name("" if pd.isna(row.NOTE) else row.NOTE), {})
        codes = tuple(arrangement.get("fund_codes", []))
        if codes and int(row.YEAR) <= last_year:
            sums[(int(row.YEAR), row.ENTITY, codes)] += row.AMOUNT
    out = {}
    for (year, entity, codes), amount in sorted(sums.items()):
        difference = amount - sum(printed.get((year, code), 0) for code in codes)
        if abs(difference) > FUND_MATERIAL or difference > FUND_OVER:
            out[("trust_fund_expenses", year, f"{entity}:{'+'.join(codes)}")] = round(difference)
    return out


def overview_differences(frame: pd.DataFrame | None = None) -> dict[tuple, int]:
    frame = load_secretariat_expenses() if frame is None else frame
    return {**regular_budget_section_differences(frame), **peacekeeping_differences(frame),
            **trust_fund_differences(frame)}


def unexplained(differences: dict[tuple, int], reviewed: list[dict]) -> list[str]:
    listed = {(r["check"], r["year"], r["key"]): r for r in reviewed}
    if len(listed) != len(reviewed):
        raise ValueError("Duplicate reviewed differences")
    problems = []
    for key, difference in sorted(differences.items()):
        entry = listed.get(key)
        if entry is None:
            problems.append(f"unreviewed difference {key}: {difference:,}")
        elif abs(entry["difference"] - difference) > 1:
            problems.append(f"changed difference {key}: {difference:,}, reviewed {entry['difference']:,}")
    for key in sorted(set(listed) - set(differences)):
        problems.append(f"reviewed difference no longer present {key}; remove it from {REVIEWED.name}")
    return problems


def check_overview_controls(frame: pd.DataFrame | None = None) -> None:
    reviewed = json.loads(REVIEWED.read_text())["differences"]
    problems = unexplained(overview_differences(frame), reviewed)
    if problems:
        raise ValueError("Secretariat overview rows disagree with printed controls:\n  " + "\n  ".join(problems))


if __name__ == "__main__":
    for key, value in sorted(overview_differences().items()):
        print(key, f"{value:,}")
