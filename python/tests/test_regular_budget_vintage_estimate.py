"""The regular-budget vintage estimate must follow the oldest-first rule exactly."""

import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "vintage_estimate", ROOT / "python/30-export_regular_budget_vintage_estimate.py")
vintage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(vintage)

YEARS = vintage.SNAPSHOT_YEARS


class SettleOldestFirstTest(unittest.TestCase):
    def test_payment_clears_oldest_first(self):
        balances, credit = vintage.settle_oldest_first({"a": 10, "b": 20, "c": 30}, 25)
        self.assertEqual(balances, {"a": 0, "b": 5, "c": 30})
        self.assertEqual(credit, 0)

    def test_overpayment_is_kept_as_unapplied_credit(self):
        balances, credit = vintage.settle_oldest_first({"a": 10, "b": 20}, 45)
        self.assertEqual(balances, {"a": 0, "b": 0})
        self.assertEqual(credit, 15)

    def test_carried_credit_settles_the_next_assessment(self):
        balances, credit = vintage.advance({"a": 0}, 15, "b", 40, 0)
        self.assertEqual(balances, {"a": 0, "b": 25})
        self.assertEqual(credit, 0)

    def test_negative_inputs_fail(self):
        with self.assertRaises(ValueError):
            vintage.settle_oldest_first({"a": 10}, -1)
        with self.assertRaises(ValueError):
            vintage.advance({"a": 10}, 0, "a", 5, 0)


class EstimateStateTest(unittest.TestCase):
    def series(self, outstanding, assessment=100):
        return dict(zip(YEARS, outstanding)), {y: assessment for y in YEARS[1:]}

    def test_open_balance_is_the_newest_assessments(self):
        outstanding, assessments = self.series([50, 120, 180, 30, 0, 100, 150, 250, 260])
        rows = vintage.estimate_state(outstanding, assessments)
        self.assertEqual(rows[0]["by_vintage"], {vintage.EARLIER: 50})
        # 2019: 50 + 100 - 120 = 30 settled, all on the 2018-or-earlier bucket.
        self.assertEqual(rows[1]["by_vintage"], {vintage.EARLIER: 20, "2019": 100})
        self.assertEqual(rows[1]["settled"], {vintage.EARLIER: 30, "2019": 0})
        # 2020: 120 + 100 - 180 = 40 settled: 20 earlier, then 20 of 2019.
        self.assertEqual(rows[2]["by_vintage"], {vintage.EARLIER: 0, "2019": 80, "2020": 100})
        # 2025 (250) holds all of 2025, all of 2024 and 50 of 2023.
        self.assertEqual(rows[7]["by_vintage"]["2023"], 50)
        for row in rows:
            self.assertEqual(sum(row["by_vintage"].values()), row["outstanding"])

    def test_unexplained_increase_fails(self):
        outstanding, assessments = self.series([0, 150, 0, 0, 0, 0, 0, 0, 0])
        with self.assertRaisesRegex(ValueError, "rose by more than the assessment"):
            vintage.estimate_state(outstanding, assessments)

    def test_honour_roll_conflict_fails(self):
        outstanding, assessments = self.series([0, 10, 0, 0, 0, 0, 0, 0, 0])
        rows = vintage.estimate_state(outstanding, assessments)
        as_of = {y: f"{y}-09-30" for y in YEARS}
        paid = {y: f"{y}-02-01" for y in YEARS[1:]}
        with self.assertRaisesRegex(ValueError, "honour roll"):
            vintage.check_honour_roll("X", rows, assessments, paid, as_of)
        paid[2019] = None
        with self.assertRaisesRegex(ValueError, "honour roll says"):
            vintage.check_honour_roll("X", rows, assessments, {**paid, 2019: "2019-11-01", 2020: None}, as_of)


    def test_forward_honour_roll_check(self):
        # Paid 2019 in full after the 2019 snapshot: nothing up to 2019 may be
        # open at the 2020 snapshot.
        as_of = {y: f"{y}-09-30" for y in YEARS}
        paid = {y: None for y in YEARS[1:]}
        paid[2019] = "2019-11-15"
        assessments = {y: 100 for y in YEARS[1:]}
        consistent = vintage.estimate_state(dict(zip(YEARS, [0, 100, 100, 100, 100, 100, 100, 100, 100])),
                                            assessments)
        checks = vintage.check_honour_roll("X", consistent, assessments, paid, as_of)
        self.assertEqual(checks["forward"], 1)
        conflicting = vintage.estimate_state(dict(zip(YEARS, [0, 100, 150, 150, 150, 150, 150, 150, 150])),
                                             assessments)
        with self.assertRaisesRegex(ValueError, "paid 2019 in full on 2019-11-15"):
            vintage.check_honour_roll("X", conflicting, assessments, paid, as_of)


class PublishedEstimateTest(unittest.TestCase):
    def test_hand_checked_united_states_2020(self):
        data = json.loads((ROOT / "public/data/regular-budget-vintage-estimate.json").read_text())
        usa = next(c for c in data["contributors"] if c["name"] == "United States of America")
        row = next(r for r in usa["snapshots"] if r["year"] == 2020)
        self.assertEqual(row["by_vintage"].get("2019"), 411_011_577)
        self.assertEqual(row["by_vintage"].get(vintage.EARLIER, 0), 0)

    def test_reviewed_published_total_difference_is_recorded(self):
        checks = json.loads((ROOT / "public/data/regular-budget-vintage-estimate.json").read_text())["meta"]["checks"]
        self.assertEqual(list(checks["reviewed_published_total_differences"]), ["2021"])
        self.assertEqual(checks["reviewed_published_total_differences"]["2021"]["difference"], -732_202)
        self.assertEqual(checks["honour_roll_forward_checks"], 107)

    def test_committed_file_is_current_and_reconciles(self):
        built = vintage.build()
        committed = json.loads((ROOT / "public/data/regular-budget-vintage-estimate.json").read_text())
        self.assertEqual(built, committed)
        self.assertIs(committed["meta"]["estimate"], True)
        for snapshot in committed["snapshots"]:
            source = json.loads(
                (ROOT / f"public/data/regular-budget-outstanding-{snapshot['year']}.json").read_text())
            self.assertEqual(sum(snapshot["by_vintage"].values()), source["meta"]["total_outstanding"])
            balances = {row["name"]: row["outstanding_amount"] for row in source["contributors"]}
            for state in committed["contributors"]:
                row = next(r for r in state["snapshots"] if r["year"] == snapshot["year"])
                self.assertEqual(sum(row["by_vintage"].values()), balances[state["name"]])


if __name__ == "__main__":
    unittest.main()
