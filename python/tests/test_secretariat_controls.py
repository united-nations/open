"""Overview input rows against printed controls, and the reviewed-corrections record."""
import csv
import io
import subprocess
import sys
import unittest
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import json  # noqa: E402

from secretariat_controls import check_overview_controls, entity_statement_controls, other_revenue_measure, overview_differences, unexplained  # noqa: E402
from secretariat_expenses import load_secretariat_expenses  # noqa: E402

# Last commit before the reviewed corrections (2026-12-16).
BEFORE = "fcc0acf"
FILES = ["data/un-secretariat-expenses.csv", "data/un-secretariat-expenses-2024.csv",
         "data/un-secretariat-expenses-2025.csv"]


def frame_at(revision: str) -> pd.DataFrame:
    frames = [pd.read_csv(io.StringIO(subprocess.check_output(
        ["git", "show", f"{revision}:{path}"], cwd=ROOT, text=True))) for path in FILES]
    return pd.concat(frames, ignore_index=True)


class OverviewControlTests(unittest.TestCase):
    def test_current_rows_pass(self):
        check_overview_controls()

    def test_uncorrected_rows_fail_and_name_the_reviewed_errors(self):
        try:
            old = frame_at(BEFORE)
        except subprocess.CalledProcessError:
            self.skipTest("history not available")
        with self.assertRaises(ValueError) as caught:
            check_overview_controls(old)
        message = str(caught.exception)
        for expected in ["('trust_fund_expenses', 2022, 'OCHA:DDN')",       # S-01
                         "('peacekeeping_component', 2025, 'UNMISS')",      # S-04
                         "('peacekeeping_component', 2025, 'SUPPORT_ACCOUNT')",
                         "('peacekeeping_component', 2020, 'OTHER')",       # S-10
                         "('regular_budget_section', 2020, '27')",          # S-06 Ebola
                         "('regular_budget_section', 2022, '29G')"]:        # S-15
            self.assertIn(expected, message)

    def test_rsce_programme_budget_share_is_counted_once(self):
        # Review F11: printed RSCE expenditure (e.g. A/78/726: 41,733,700 for
        # 2022/23) is inclusive of the section 3 share (2,141,100), which is
        # also the RSCE regular-budget row.
        from secretariat_controls import RSCE_PROGRAMME_BUDGET_SHARE
        frame = load_secretariat_expenses()
        rsce = frame[frame.ENTITY == "RSCE"]
        printed = {2019: 31_436_100, 2020: 35_375_900, 2021: 36_284_500, 2022: 39_751_400,
                   2023: 41_733_700, 2024: 43_533_200, 2025: 48_000_700}
        for year, expenditure in printed.items():
            rows = rsce[rsce.YEAR.astype(int) == year]
            self.assertAlmostEqual(rows.AMOUNT.sum(), expenditure, places=0)
            budget = rows[rows.SOURCE_TYPE == "Regular assessed"].AMOUNT.sum()
            self.assertAlmostEqual(budget, RSCE_PROGRAMME_BUDGET_SHARE[year], places=0)

    def test_regular_budget_control_is_the_printed_introduction(self):
        controls = json.loads((ROOT / "data/regular-budget-introduction-controls.json").read_text())["years"]
        self.assertEqual(sorted(controls), [str(y) for y in range(2019, 2026)])
        for year, table in controls.items():
            self.assertEqual(len(table["sections"]), 41, year)
            self.assertTrue(all(isinstance(s["pdfPage"], int) for s in table["sections"].values()), year)
        # Re-review: the overview equals the Introduction where the fascicle files differ.
        self.assertEqual(controls["2024"]["sections"]["3"]["amount"], 761_369_700)
        self.assertEqual(controls["2024"]["sections"]["30"]["amount"], 24_303_700)
        keys = {k for k in overview_differences() if k[0] == "regular_budget_section"}
        for year, section in [(2019, "28"), (2019, "33"), (2020, "29F"), (2020, "33"), (2022, "20"),
                              (2022, "24"), (2024, "3"), (2024, "30"), (2024, "21")]:
            self.assertNotIn(("regular_budget_section", year, section), keys)

    def test_small_trust_fund_differences_are_listed_not_ignored(self):
        key = ("trust_fund_expenses", 2024, "X:ABC")
        self.assertEqual(unexplained({key: -5_000}, []), [f"unreviewed difference {key}: -5,000"])
        reviewed = json.loads((ROOT / "data/secretariat-overview-reviewed-differences.json").read_text())["differences"]
        for entry in reviewed:
            self.assertTrue(entry["reason"] and entry["status"], entry)
            if entry["check"] != "voluntary_without_control":
                self.assertGreater(abs(entry["difference"]), 1_000, entry)
        # Owner decision: one measure. Trust-fund rows use the schedule's
        # "Total expenses"; no difference is accepted as another measure.
        self.assertFalse([e for e in reviewed if e["status"] == "reviewed_measure"])

    def test_no_fund_year_uses_total_expenses_less_other_revenue(self):
        self.assertEqual(other_revenue_measure(load_secretariat_expenses()), [])
        try:
            old = frame_at("8057aa7")
        except subprocess.CalledProcessError:
            self.skipTest("history not available")
        self.assertEqual(len(other_revenue_measure(old)), 429)

    def test_ocha_rows_equal_the_schedules(self):
        keys = {k[2] for k in overview_differences() if k[0] == "trust_fund_expenses"}
        self.assertFalse({k for k in keys if k.startswith("OCHA:")})

    def test_every_voluntary_row_has_a_control_or_a_listed_reason(self):
        listed = {(r["year"], r["key"]) for r in json.loads(
            (ROOT / "data/secretariat-overview-reviewed-differences.json").read_text())["differences"]
            if r["check"] == "voluntary_without_control"}
        found = {(k[1], k[2]) for k in overview_differences() if k[0] == "voluntary_without_control"}
        self.assertEqual(found, listed)
        # UNEP, UNODC and UN-Habitat have an audited-statement control in every year.
        self.assertFalse({k for k in found if k[1] in {"UNEP:", "UNODC:", "UN-HABITAT:"}})

    def test_separately_reported_entities_equal_their_statement_controls(self):
        controls = entity_statement_controls()
        self.assertEqual({(e, y) for e, y in controls if e in {"UNEP", "UNODC", "UN-HABITAT"}},
                         {(e, y) for e in ("UNEP", "UNODC", "UN-HABITAT") for y in range(2019, 2026)})
        # A/81/5/Add.7, p. 82: 829,265 - 26,645 thousand.
        self.assertEqual(controls[("UNEP", 2025)], 802_620_000)
        self.assertFalse([k for k in overview_differences() if k[0] == "entity_statement_expenses"])

    def test_peacekeeping_rows_equal_printed_expenditure(self):
        self.assertFalse([k for k in overview_differences() if k[0] == "peacekeeping_component"])


class CorrectionRecordTests(unittest.TestCase):
    def test_every_update_is_in_the_input_and_cites_a_source(self):
        frame = pd.concat([pd.read_csv(ROOT / path, dtype=str, keep_default_na=False) for path in FILES])
        with (ROOT / "data/secretariat-expenses-reviewed-corrections.csv").open() as handle:
            rows = list(csv.DictReader(handle))
        self.assertTrue(rows)
        # A later record of the same cell replaces an earlier one.
        latest = {}
        # A later ENTITY update moves a row: its earlier records name the old entity.
        moved = {}
        for row in rows:
            if row["action"] == "update":
                latest[(row["entity"], row["year"], row["source_type"], row["field"])] = row
            if row["action"] == "update" and row["field"] == "ENTITY":
                moved.setdefault((row["old"], row["year"], row["source_type"]), set()).add(row["new"])
        for row in rows:
            self.assertTrue(row["source_symbol"], row)
            self.assertTrue(row["page"], row)
            self.assertIn(row["base_revision"], {"fcc0acf", "e8ae6dc", "a05e073", "bc615f3", "c78e05d", "b9a3260", "8057aa7", "a14eae3", "d51e353", "1bc51cc"}, row)
            if row["action"] == "update" and latest[(row["entity"], row["year"], row["source_type"], row["field"])] is row:
                field = row["field"]
                entities = {row["new"]} if field == "ENTITY" else (
                    {row["entity"]} | moved.get((row["entity"], row["year"], row["source_type"]), set()))
                matches = frame[(frame.ENTITY.isin(entities)) & (frame.YEAR == row["year"])
                                & (frame[field] == row["new"])]
                self.assertTrue(len(matches), row)
            if row["action"] == "insert":
                # An added row: its amount, entity, year and source type are in the input.
                matches = frame[(frame.ENTITY == row["entity"]) & (frame.YEAR == row["year"])
                                & (frame.SOURCE_TYPE == row["source_type"]) & (frame.AMOUNT == row["new"])]
                self.assertEqual(len(matches), 1, row)

    def test_no_internal_check_notes(self):
        frame = load_secretariat_expenses()
        notes = frame.NOTE.dropna()
        self.assertFalse(notes[notes.str.contains(r"\bCheck\b")].tolist())


if __name__ == "__main__":
    unittest.main()
