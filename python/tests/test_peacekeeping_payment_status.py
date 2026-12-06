"""Partial peacekeeping payment status: parsing helpers and published invariants."""

import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "pk_payment_status", ROOT / "python/31-extract_peacekeeping_payment_status.py")
status = importlib.util.module_from_spec(spec)
spec.loader.exec_module(status)


class HelperTest(unittest.TestCase):
    def test_spoken_dates_join_into_short_form(self):
        row = [(10, "Member"), (20, "State"), (100, "30"), (110, "Sep"), (120, "2019")]
        self.assertEqual(status.merge_dates(row)[-1], (110, "30-Sep-19"))
        self.assertEqual(status.short_iso("8-Oct-21"), "2021-10-08")

    def test_row_split_keeps_dashes_as_missing(self):
        label, values = status.split_row([(1, "China"), (50, "-"), (90, "1,736")])
        self.assertEqual(label, "China")
        self.assertEqual(values, [(50, None), (90, 1736.0)])
        self.assertEqual(status.to_number("2,664.0"), 2664.0)


class PublishedFilesTest(unittest.TestCase):
    def files(self):
        paths = sorted((ROOT / "public/data").glob("peacekeeping-payment-status-*.json"))
        self.assertEqual([int(p.stem[-4:]) for p in paths], list(status.SOURCES))
        return [json.loads(p.read_text()) for p in paths]

    def test_partial_and_sourced(self):
        for data in self.files():
            self.assertIs(data["meta"]["partial"], True)
            self.assertTrue(data["meta"]["source"]["url"].startswith(status.BASE))

    def test_fully_paid_count_matches_title(self):
        for data in self.files():
            paid = data["fully_paid"]
            self.assertEqual(len(paid["member_states"]), paid["title_count"])
            self.assertEqual(len(set(paid["member_states"])), paid["title_count"])

    def test_named_debtors_plus_other_equal_total(self):
        for data in self.files():
            table = data["unpaid_by_member_state"]
            for column in ("previous", "current"):
                listed = sum(r[column] or 0 for r in table["named"]) + table["other_member_states"][column]
                self.assertLessEqual(abs(listed - table["total"][column]), status.DEBTOR_TOLERANCE)

    def test_missions_add_up(self):
        for data in self.files():
            table = data["unpaid_by_operation"]
            for key in ("prior_periods", "current_period", "total"):
                missions = sum(m[key] for m in table["active_missions"])
                self.assertLessEqual(abs(missions - table["subtotal"][key]), status.MISSION_SUM_TOLERANCE)
                self.assertLessEqual(
                    abs(table["subtotal"][key] + table["closed_missions"][key] - table["total"][key]),
                    status.MISSION_ROW_TOLERANCE)
            self.assertLessEqual(
                abs(table["total"]["total"] - data["unpaid_by_member_state"]["total"]["current"]),
                status.CROSS_TABLE_TOLERANCE)

    def test_consecutive_decks_agree_on_shared_snapshots(self):
        files = {d["meta"]["year"]: d for d in self.files()}
        for year in list(files)[1:]:
            table = files[year]["unpaid_by_member_state"]
            earlier = files[year - 1]["unpaid_by_member_state"]
            if table["previous_as_of"] == earlier["as_of"]:
                self.assertEqual(table["total"]["previous"], earlier["total"]["current"], year)


if __name__ == "__main__":
    unittest.main()
