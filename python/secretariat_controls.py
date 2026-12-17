"""Build checks: Secretariat overview input rows against printed controls.

Three checks, each per year (run by 11-export_secretariat_json.py and by
python/tests/test_secretariat_controls.py):

* regular_budget_section: Regular assessed rows summed by budget section ==
  the section's regular-budget expenditure printed in the Introduction to the
  programme budget two years later (data/regular-budget-introduction-
  controls.json: one DOCX table per year, with the PDF page of each row),
  within $1,000. The section fascicles (budget-ppb-expenditure-{year}.json)
  are not the control: some fascicle totals differ from the Introduction.
* peacekeeping_component: mission, UNLB/UNGSC and RSCE rows == printed
  expenditure by peacekeeping component in the consolidated overview report;
  support-account rows summed == the printed support-account expenditure
  (data/peacekeeping-overview-controls.json), within $1.
* trust_fund_expenses: voluntary rows of one named trust fund == the fund's
  "Total expenses" in the audited trust-fund schedules (one measure for all
  fund-years: never Total expenses less Other revenue)
  (data/trust-fund-schedules/stage2/statement-facts.csv), within $1,000.
* mptf_fund_expenses: voluntary rows of a Multi-Partner Trust Fund Office fund
  == the fund's "Total expenses" in the MPTF schedule of the same volume
  (mptf-statement-facts.csv), within $1,000.
* entity_statement_expenses: the voluntary row of UNEP, UNODC or UN-Habitat
  == expenses outside the regular budget in the entity's audited statement
  (data/trust-fund-source-candidates/stage2/derived-xb-controls.csv; for
  2019-2022 historical-research/entity-controls.csv), where that control
  exists, within $1,000.
* voluntary_without_control: every other voluntary row (no fund code and no
  printed control above). ITC rows converted from Swiss francs are checked by
  reconcile_arwo_chf_rates.py and are not listed here. Each remaining row must
  be listed with a reason.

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
FUND_TOLERANCE = 1_000
# Annual-report fund names -> MPTF schedule fund names (one fund, several spellings).
MPTF_FUNDS = {
    "MPTF - Peacebuilding Fund": "UN Peacebuilding Fund",
    "MPTF - Human Rights and Humanitarian Affairs": "Common Humanitarian Fund",
    "MPTF - Humananitarian Funds": "Common Humanitarian Fund",
    "MPTF - COVID-19": "UN COVID-19 Response & Recovery Fund",
    "MPTF - UN COVID-19 Multi Partner Trust Fund": "UN COVID-19 Response & Recovery Fund",
    "MPTF - Haiti Cholera Response Fund": "UN Haiti Cholera Response Fund",
    "MPTF - Digital Cooperation Fund": "Digital Cooperation Fund",
    "Spotlight Initiative 2.0 Trust Fund": "Spotlight Initiative 2.0 Fund",
    "MPTF on Migration": "UN MPTF on Migration",
}


INTRODUCTION_CONTROLS = ROOT / "data/regular-budget-introduction-controls.json"


def regular_budget_section_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    out = {}
    controls = json.loads(INTRODUCTION_CONTROLS.read_text())["years"]
    regular = frame[frame.SOURCE_TYPE == "Regular assessed"]
    for year in sorted(regular.YEAR.unique()):
        printed = {code: row["amount"] for code, row in controls[str(int(year))]["sections"].items()}
        rows = regular[regular.YEAR == year]
        reported = rows.groupby(rows.SECTION_ID.astype(str)).AMOUNT.sum().to_dict()
        for section in sorted(set(printed) | set(reported)):
            difference = reported.get(section, 0) - (printed.get(section) or 0)
            if abs(difference) > SECTION_TOLERANCE:
                out[("regular_budget_section", int(year), section)] = round(difference)
    return out


# Review F11: the printed RSCE peacekeeping expenditure is inclusive of the
# share charged to the programme budget, section 3 (A/77/779, p. 71, note a;
# A/78/726, p. 3, note b; A/79/788, p. 53, note a). The overview keeps that
# share as the RSCE regular-budget row and removes it from the peacekeeping row
# (data/secretariat-expenses-reviewed-corrections.json), so it is counted once.
RSCE_PROGRAMME_BUDGET_SHARE = {2019: 595_500, 2020: 1_424_400, 2021: 1_412_400, 2022: 1_820_200,
                               2023: 2_141_100, 2024: 2_128_800, 2025: 2_298_800}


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
        share = RSCE_PROGRAMME_BUDGET_SHARE[int(year)]
        budget_share = frame[(frame.YEAR == year) & (frame.SOURCE_TYPE == "Regular assessed")
                             & (frame.ENTITY.map(normalize_entity) == "RSCE")].AMOUNT.sum()
        if abs(budget_share - share) > 1:
            raise ValueError(f"{year}: RSCE regular-budget rows {budget_share:,}, printed share {share:,}")
        reported["RSCE"] = reported.get("RSCE", 0) + share
        for code in sorted(set(printed) | set(reported)):
            difference = reported.get(code, 0) - printed.get(code, 0)
            if abs(difference) > 1:
                out[("peacekeeping_component", int(year), code)] = round(difference)
    return out


def _note(value) -> str:
    return "" if pd.isna(value) else str(value)


def _trust_fund_sums(frame: pd.DataFrame) -> tuple[dict[tuple, float], dict, dict]:
    """Voluntary rows summed by (year, entity, fund codes), with the printed
    current-period Total expenses and Other revenue by (year, fund code)."""
    arrangements = json.loads((ROOT / "data/secretariat-funding-arrangements.json").read_text())
    facts = pd.read_csv(ROOT / "data/trust-fund-schedules/stage2/statement-facts.csv")
    current = facts[facts.calendar_year == facts.period_year]
    printed = current[current.line_item == "Total expenses"].groupby(["calendar_year", "fund_code"]).amount_usd.first().to_dict()
    other = current[current.line_item == "Other revenue"].groupby(["calendar_year", "fund_code"]).amount_usd.first().to_dict()
    last_year = int(facts.calendar_year.max())
    voluntary = frame[frame.SOURCE_TYPE == "Voluntary"]
    sums: dict[tuple, float] = defaultdict(float)
    for row in voluntary.itertuples():
        arrangement = arrangements.get(normalize_fund_name(_note(row.NOTE)), {})
        codes = tuple(arrangement.get("fund_codes", []))
        if codes and int(row.YEAR) <= last_year:
            sums[(int(row.YEAR), row.ENTITY, codes)] += row.AMOUNT
    return sums, printed, other


def other_revenue_measure(frame: pd.DataFrame) -> list[str]:
    """Fund-years whose rows equal Total expenses less Other revenue.

    Owner decision: one measure, the schedule's Total expenses, for every
    fund-year. Within $5 of the other measure and more than $10 from Total
    expenses (2019 input rows are rounded to tens) counts as that measure.
    """
    sums, printed, other = _trust_fund_sums(frame)
    out = []
    for (year, entity, codes), amount in sorted(sums.items()):
        total = sum(printed.get((year, code), 0) for code in codes)
        revenue = sum(other.get((year, code), 0) for code in codes)
        if revenue and abs(amount - (total - revenue)) <= 5 and abs(amount - total) > 10:
            out.append(f"{year} {entity}:{'+'.join(codes)} uses Total expenses less Other revenue "
                       f"({amount:,.0f}); use Total expenses ({total:,.0f})")
    return out


def trust_fund_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    sums, printed, _ = _trust_fund_sums(frame)
    out = {}
    for (year, entity, codes), amount in sorted(sums.items()):
        difference = amount - sum(printed.get((year, code), 0) for code in codes)
        if abs(difference) > FUND_TOLERANCE:
            out[("trust_fund_expenses", year, f"{entity}:{'+'.join(codes)}")] = round(difference)
    return out


def mptf_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    facts = pd.read_csv(ROOT / "data/trust-fund-schedules/stage2/mptf-statement-facts.csv")
    expenses = facts[(facts.line_item == "Total expenses") & (facts.calendar_year == facts.period_year)]
    # One fund prints as "... & Recovery" and "... and Recovery" in different years.
    names = expenses.fund_name.str.replace(" and ", " & ", regex=False)
    printed = dict(zip(zip(expenses.calendar_year, names), expenses.amount_usd))
    if len(printed) != len(expenses):
        raise ValueError("Duplicate MPTF total-expense facts")
    voluntary = frame[frame.SOURCE_TYPE == "Voluntary"]
    sums: dict[tuple, float] = defaultdict(float)
    for row in voluntary.itertuples():
        fund = MPTF_FUNDS.get(_note(row.NOTE))
        if fund is not None:
            sums[(int(row.YEAR), fund)] += row.AMOUNT
    out = {}
    for (year, fund), amount in sorted(sums.items()):
        if (year, fund) not in printed:
            out[("mptf_fund_expenses", year, fund)] = round(amount)
            continue
        difference = amount - printed[(year, fund)]
        if abs(difference) > FUND_TOLERANCE:
            out[("mptf_fund_expenses", year, fund)] = round(difference)
    return out


ENTITY_STATEMENTS = {"UNEP", "UNODC", "UN-HABITAT"}


def entity_statement_controls() -> dict[tuple, int]:
    derived = pd.read_csv(ROOT / "data/trust-fund-source-candidates/stage2/derived-xb-controls.csv")
    derived = derived[(derived.metric == "audited_expenses_excluding_regular_budget") & ~derived.is_comparative]
    # 2019-2022: the same measure, read from the audited statements of each year
    # (historical-research/entity-controls.csv, with the page of each input).
    historical = pd.read_csv(ROOT / "data/trust-fund-source-candidates/historical-research/entity-controls.csv")
    historical = historical[(historical.measure == "audited_expenses_less_regular_budget")
                            & historical.reporting_entity.isin(ENTITY_STATEMENTS)]
    controls = {}
    for row in [*derived.itertuples(), *historical.itertuples()]:
        key = (row.reporting_entity, int(row.period_year))
        if controls.setdefault(key, int(row.amount_usd)) != int(row.amount_usd):
            raise ValueError(f"Two entity-statement controls for {key}")
    return controls


def entity_statement_differences(frame: pd.DataFrame) -> dict[tuple, int]:
    controls = entity_statement_controls()
    voluntary = frame[(frame.SOURCE_TYPE == "Voluntary") & frame.ENTITY.isin(ENTITY_STATEMENTS)]
    out = {}
    for (entity, year), rows in voluntary.groupby(["ENTITY", "YEAR"]):
        if (entity, int(year)) in controls:
            difference = rows.AMOUNT.sum() - controls[(entity, int(year))]
            if abs(difference) > FUND_TOLERANCE:
                out[("entity_statement_expenses", int(year), entity)] = round(difference)
    return out


def uncontrolled_voluntary(frame: pd.DataFrame) -> dict[tuple, int]:
    """Voluntary rows that no printed control above covers: amount per note."""
    from secretariat_ledger import CONVERTED_EXPENDITURE
    arrangements = json.loads((ROOT / "data/secretariat-funding-arrangements.json").read_text())
    entity_controls = entity_statement_controls()
    out: dict[tuple, float] = defaultdict(float)
    for row in frame[frame.SOURCE_TYPE == "Voluntary"].itertuples():
        note, year = _note(row.NOTE), int(row.YEAR)
        if arrangements.get(normalize_fund_name(note), {}).get("fund_codes"):
            continue
        if note in MPTF_FUNDS or (row.ENTITY, year) in entity_controls:
            continue
        if (row.ENTITY, year, "Voluntary") in CONVERTED_EXPENDITURE:
            continue
        out[("voluntary_without_control", year, f"{row.ENTITY}:{note}")] += row.AMOUNT
    return {key: round(value) for key, value in out.items()}


def overview_differences(frame: pd.DataFrame | None = None) -> dict[tuple, int]:
    frame = load_secretariat_expenses() if frame is None else frame
    return {**regular_budget_section_differences(frame), **peacekeeping_differences(frame),
            **trust_fund_differences(frame), **mptf_differences(frame),
            **entity_statement_differences(frame), **uncontrolled_voluntary(frame)}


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
    frame = load_secretariat_expenses() if frame is None else frame
    reviewed = json.loads(REVIEWED.read_text())["differences"]
    problems = unexplained(overview_differences(frame), reviewed) + other_revenue_measure(frame)
    if problems:
        raise ValueError("Secretariat overview rows disagree with printed controls:\n  " + "\n  ".join(problems))


if __name__ == "__main__":
    for key, value in sorted(overview_differences().items()):
        print(key, f"{value:,}")
