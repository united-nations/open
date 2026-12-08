"""Estimate regular-budget outstanding balances by assessment year (FIFO).

This is an ESTIMATE derived from published data, not a published table.

Inputs (all already in the repo):
- ``regular-budget-outstanding-{2018..2026}.json``: the complete autumn debtor
  list (step 24), one total balance per Member State, all assessment years
  together.
- ``regular-budget-contributors-{2019..2026}.json``: the annual assessment per
  Member State and the honour-roll date of full payment (step 13).

Rule: payments are credited to the oldest assessment first (financial
regulation 3.6; the Board of Auditors describes the same rule for peacekeeping
in A/80/5 (Vol. II), para. 180). Credits are applied the same way. Between two
snapshots, a state's balance changes by its new assessment minus what it
settled, so the settled amount is ``previous + assessment - current``. The
script applies that amount to the oldest open assessment years first.

Assessments before 2019 are not in the repo, so the 2018 snapshot balance stays
one bucket, "2018 or earlier", and later settlements reduce that bucket first.

Every check raises:
- each input list adds up to its file total, and that total agrees with the
  published headline within its stated tolerance (a reviewed difference with a
  reconciliation note in the input file is recorded, not hidden);
- a balance cannot rise by more than the new assessment;
- the honour roll agrees with the estimate: a state paid in full by the
  snapshot date owes nothing then; a state that owes nothing at the snapshot
  has paid in full by then; and a state that paid year Y in full after the
  Y snapshot has no year up to Y open at the Y+1 snapshot.
The vintages add up to each balance by construction (unit tests cover this).

Run after steps 13 and 24.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/data"
OUTPUT = OUT / "regular-budget-vintage-estimate.json"

SNAPSHOT_YEARS = list(range(2018, 2027))
FIRST_ASSESSMENT_YEAR = 2019
EARLIER = "2018_or_earlier"
SETTLED_LABEL = "settled (payments and credits)"

# Multi-year payment plans can settle arrears in another order than FIFO.
# Sources: Committee on Contributions, A/80/11 para. 88 and A/81/11 paras. 92
# and 103-104 (no plan was active in 2026).
PAYMENT_PLAN_NOTES = {
    "Somalia": (
        "Somalia paid its arrears under a multi-year payment plan and ended it "
        "early (A/80/11, para. 88). The split by year can differ from the plan."),
    "Sao Tome and Principe": (
        "Sao Tome and Principe has long-standing arrears; a multi-year payment "
        "plan from 2002 was not fully implemented (A/81/11). The split by year "
        "can differ from how the Secretariat applies its payments."),
}

Balances = dict[str, int]


def settle_oldest_first(balances: Balances, amount: int) -> tuple[Balances, int]:
    """Apply a settlement (payment or credit) to the oldest balances first.

    ``balances`` is ordered oldest to newest. Returns the new balances and the
    part of ``amount`` that no balance could absorb (an overpayment, kept as an
    unapplied credit).
    """
    if amount < 0:
        raise ValueError(f"Settlement cannot be negative: {amount}")
    result = {}
    for vintage, balance in balances.items():
        if balance < 0:
            raise ValueError(f"Negative balance for {vintage}: {balance}")
        applied = min(balance, amount)
        result[vintage] = balance - applied
        amount -= applied
    return result, amount


def advance(balances: Balances, credit: int, vintage: str, assessment: int,
            settled: int) -> tuple[Balances, int]:
    """Add one assessment, then apply the carried credit and the settlement."""
    if vintage in balances:
        raise ValueError(f"Assessment year {vintage} added twice")
    if assessment < 0:
        raise ValueError(f"Negative assessment for {vintage}: {assessment}")
    opened = {**balances, vintage: assessment}
    return settle_oldest_first(opened, credit + settled)


def estimate_state(outstanding: dict[int, int], assessments: dict[int, int]
                   ) -> list[dict]:
    """Chain one Member State's snapshots. Returns one row per snapshot year."""
    first = SNAPSHOT_YEARS[0]
    balances: Balances = {EARLIER: outstanding[first]}
    rows = [{"year": first, "outstanding": outstanding[first],
             "by_vintage": dict(balances), "settled": None}]
    for year in SNAPSHOT_YEARS[1:]:
        previous = balances
        settled = sum(previous.values()) + assessments[year] - outstanding[year]
        if settled < 0:
            raise ValueError(
                f"{year}: balance rose by more than the assessment "
                f"({sum(previous.values())} + {assessments[year]} < {outstanding[year]}); "
                "oldest-first allocation cannot explain it")
        balances, credit = advance(previous, 0, str(year), assessments[year], settled)
        # settled <= previous + assessment, so nothing is left over and the
        # vintages add up to the balance by construction.
        by_settlement = {v: previous.get(v, assessments[year]) - balances[v] for v in balances}
        rows.append({"year": year, "outstanding": outstanding[year],
                     "by_vintage": dict(balances), "settled": by_settlement})
    return rows


def check_honour_roll(name: str, rows: list[dict], assessments: dict[int, int],
                      paid_dates: dict[int, str | None], as_of: dict[int, str]) -> dict[str, int]:
    """Raise when the honour roll contradicts the estimate. Returns checks run."""
    by_year = {row["year"]: row for row in rows}
    checks = {"same_year": 0, "forward": 0}
    for year, row in by_year.items():
        if year < FIRST_ASSESSMENT_YEAR:
            continue
        date = paid_dates[year]
        paid_by_snapshot = date is not None and date <= as_of[year]
        if paid_by_snapshot and row["outstanding"] != 0:
            raise ValueError(f"{name} {year}: honour roll {date} but owes {row['outstanding']} at {as_of[year]}")
        if not paid_by_snapshot and assessments[year] > 0 and row["by_vintage"][str(year)] == 0:
            raise ValueError(f"{name} {year}: estimate settles {year} in full by {as_of[year]}, honour roll says {date}")
        checks["same_year"] += 1
        following = by_year.get(year + 1)
        if date is not None and not paid_by_snapshot and following is not None:
            # Paid year Y in full after the Y snapshot: under the oldest-first
            # rule nothing up to Y can still be open at the Y+1 snapshot.
            still_open = {v: a for v, a in following["by_vintage"].items()
                          if a and (v == EARLIER or int(v) <= year)}
            if still_open:
                raise ValueError(f"{name}: paid {year} in full on {date}, but at {as_of[year + 1]} "
                                 f"the estimate keeps {still_open} open")
            checks["forward"] += 1
    return checks


def read(path: Path) -> tuple[dict, dict]:
    content = path.read_bytes()
    return json.loads(content), {"file": str(path.relative_to(ROOT)),
                                 "sha256": hashlib.sha256(content).hexdigest()}


def nonzero(values: dict[str, int] | None) -> dict[str, int] | None:
    return None if values is None else {k: v for k, v in values.items() if v}


def build() -> dict:
    inputs, outstanding, as_of, totals, reviewed = [], {}, {}, {}, {}
    for year in SNAPSHOT_YEARS:
        data, ref = read(OUT / f"regular-budget-outstanding-{year}.json")
        inputs.append(ref)
        outstanding[year] = {row["name"]: row["outstanding_amount"] for row in data["contributors"]}
        as_of[year] = data["meta"]["as_of"]
        totals[year] = data["meta"]["total_outstanding"]
        if sum(outstanding[year].values()) != totals[year]:
            raise ValueError(f"{year}: input balances do not sum to total_outstanding")
        meta = data["meta"]
        difference = totals[year] - meta["reported_total"]
        if abs(difference) > meta["reported_total_tolerance"]:
            if not meta.get("reconciliation_note"):
                raise ValueError(f"{year}: list total {totals[year]} differs from the published "
                                 f"{meta['reported_total']} by {difference} (tolerance "
                                 f"{meta['reported_total_tolerance']})")
            reviewed[year] = {"list_total": totals[year], "reported_total": meta["reported_total"],
                              "difference": difference, "note": meta["reconciliation_note"]}
    assessments, paid_dates = {}, {}
    for year in SNAPSHOT_YEARS[1:]:
        data, ref = read(OUT / f"regular-budget-contributors-{year}.json")
        inputs.append(ref)
        assessments[year] = {row["name"]: row["assessment_amount"] for row in data["contributors"]}
        paid_dates[year] = {row["name"]: row["payment_date"] for row in data["contributors"]}
    names = sorted(outstanding[SNAPSHOT_YEARS[0]])
    for year in SNAPSHOT_YEARS:
        if sorted(outstanding[year]) != names:
            raise ValueError(f"{year}: outstanding roster differs")
    for year in SNAPSHOT_YEARS[1:]:
        if sorted(assessments[year]) != names:
            raise ValueError(f"{year}: assessment roster differs")

    vintages = [EARLIER, *(str(y) for y in SNAPSHOT_YEARS[1:])]
    contributors, honour_checks = [], {"same_year": 0, "forward": 0}
    by_year = {y: {v: 0 for v in vintages} for y in SNAPSHOT_YEARS}
    settled_by_year = {y: {v: 0 for v in vintages} for y in SNAPSHOT_YEARS[1:]}
    for name in names:
        state_assessments = {y: assessments[y][name] for y in SNAPSHOT_YEARS[1:]}
        rows = estimate_state({y: outstanding[y][name] for y in SNAPSHOT_YEARS}, state_assessments)
        for kind, count in check_honour_roll(
                name, rows, state_assessments, {y: paid_dates[y][name] for y in SNAPSHOT_YEARS[1:]},
                as_of).items():
            honour_checks[kind] += count
        for row in rows:
            for vintage, amount in row["by_vintage"].items():
                by_year[row["year"]][vintage] += amount
            for vintage, amount in (row["settled"] or {}).items():
                settled_by_year[row["year"]][vintage] += amount
        contributors.append({"name": name,
                             **({"payment_plan_note": PAYMENT_PLAN_NOTES[name]}
                                if name in PAYMENT_PLAN_NOTES else {}),
                             "snapshots": [
            {"year": row["year"], "outstanding": row["outstanding"],
             "by_vintage": nonzero(row["by_vintage"]),
             "settled_since_previous": nonzero(row["settled"])}
            for row in rows]})

    if set(PAYMENT_PLAN_NOTES) - set(names):
        raise ValueError(f"Payment-plan note for unknown states: {set(PAYMENT_PLAN_NOTES) - set(names)}")
    snapshots = []
    for year in SNAPSHOT_YEARS:
        open_vintages = [EARLIER, *(str(y) for y in SNAPSHOT_YEARS[1:] if y <= year)]
        settled = settled_by_year.get(year)
        snapshots.append({
            "year": year, "as_of": as_of[year], "total_outstanding": totals[year],
            "by_vintage": {v: by_year[year][v] for v in open_vintages},
            "settled_since_previous": None if settled is None else {v: settled[v] for v in open_vintages},
            "assessed_in_year": None if year == SNAPSHOT_YEARS[0] else sum(assessments[year].values()),
        })

    return {
        "meta": {
            "title": "Regular-budget outstanding contributions by assessment year",
            "estimate": True,
            "estimate_label": "Estimate",
            "currency": "USD",
            "snapshot_years": SNAPSHOT_YEARS,
            "vintages": vintages,
            "vintage_labels": {EARLIER: "2018 or earlier", **{str(y): str(y) for y in SNAPSHOT_YEARS[1:]}},
            "settled_label": SETTLED_LABEL,
            "method": (
                "Oldest-first (FIFO) allocation. For each Member State, the amount "
                f"{SETTLED_LABEL} between two autumn snapshots is the previous balance "
                "plus the new annual assessment minus the new balance. It is applied to "
                "the oldest open assessment year first. What remains open is the "
                "balance by assessment year."),
            "assumptions": [
                "Payments and credits settle the oldest assessment first (financial "
                "regulation 3.6). Approved multi-year payment plans can differ; the "
                "states concerned carry a payment_plan_note.",
                "Snapshots are at 30 September. The newest year includes amounts due "
                "but often paid in October–December; it is not arrears.",
                "Settled amounts include credits and adjustments, not only cash.",
                "Assessments before 2019 are not in the data set, so the 2018 balance "
                "is one bucket, \"2018 or earlier\".",
                "The annual assessment is the net regular-budget assessment from the "
                "assessment circular. A charge in the balance that is not in that "
                "amount (for example a Working Capital Fund advance) lowers the "
                "settled amount and keeps older years open longer than they are.",
                "Snapshots are the autumn debtor lists: 30 September, except "
                "4 October 2019 and 8 October 2021.",
            ],
            "checks": {
                "list_totals_within_published_tolerance": [
                    y for y in SNAPSHOT_YEARS if y not in reviewed],
                "reviewed_published_total_differences": {str(y): v for y, v in reviewed.items()},
                "no_balance_rises_by_more_than_its_assessment": True,
                "honour_roll_same_year_checks": honour_checks["same_year"],
                "honour_roll_forward_checks": honour_checks["forward"],
                "honour_roll_conflicts": 0,
            },
            "payment_plan_states": sorted(PAYMENT_PLAN_NOTES),
            "inputs": inputs,
            "sources": [
                {"label": "Improving the financial situation of the United Nations (October presentations)",
                 "url": "https://www.un.org/en/ga/contributions/financial.shtml"},
                {"label": "Honour roll", "url": "https://www.un.org/en/ga/contributions/honourroll.shtml"},
            ],
        },
        "snapshots": snapshots,
        "contributors": contributors,
    }


def export() -> None:
    payload = build()
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    for row in payload["snapshots"]:
        parts = ", ".join(f"{k}: {v / 1e6:,.1f}m" for k, v in row["by_vintage"].items() if v)
        print(f"{row['year']} ({row['as_of']}): {row['total_outstanding'] / 1e6:,.1f}m = {parts}")
    checks = payload["meta"]["checks"]
    print(f"Honour-roll checks passed: {checks['honour_roll_same_year_checks']} same-year, "
          f"{checks['honour_roll_forward_checks']} forward")


if __name__ == "__main__":
    export()
