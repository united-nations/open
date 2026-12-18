"""Overview input rows against printed controls, and the reviewed-corrections record."""
import io
import subprocess
import sys
import unittest
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import json  # noqa: E402

from secretariat_controls import check_overview_controls, entity_statement_controls, overview_differences, unexplained  # noqa: E402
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
                         "('regular_budget_section', 2020, '23')",          # UNCTAD in OHCHR
                         "('entity_statement_expenses', 2025, 'UNEP')",
                         "('regular_budget_section', 2022, '29G')"]:        # S-15
            self.assertIn(expected, message)

    def test_rsce_peacekeeping_rows_are_the_printed_expenditure(self):
        # The compilation keeps the printed RSCE expenditure, which includes the
        # share charged to programme budget section 3; the overview keeps it.
        frame = load_secretariat_expenses()
        rsce = frame[(frame.ENTITY == "RSCE") & (frame.SOURCE_TYPE == "Other Assessed")]
        printed = {2019: 31_436_100, 2020: 35_375_900, 2021: 36_284_500, 2022: 39_751_400,
                   2023: 41_733_700, 2024: 43_533_200, 2025: 48_000_700}
        for year, expenditure in printed.items():
            self.assertAlmostEqual(rsce[rsce.YEAR.astype(int) == year].AMOUNT.sum(), expenditure, places=0)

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

    def test_ocha_ddn_2022_counts_once(self):
        # The second DDN row of 2022 (246,847,737) is removed; the remaining row
        # is within 0.1 million of the printed schedule Total expenses.
        self.assertEqual(overview_differences()[("trust_fund_expenses", 2022, "OCHA:DDN")], 76_921)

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
        # 2020: the compilation's budgeted voluntary contributions in kind (744,200) are kept.
        self.assertEqual({k: v for k, v in overview_differences().items() if k[0] == "peacekeeping_component"},
                         {("peacekeeping_component", 2020, "OTHER"): 744_200})


class CorrectionRecordTests(unittest.TestCase):
    # The reviewed input corrections and their strict application are tested
    # in test_secretariat_input_corrections.py.
    def test_no_internal_check_notes(self):
        frame = load_secretariat_expenses()
        notes = frame.NOTE.dropna()
        self.assertFalse(notes[notes.str.contains(r"\bCheck\b")].tolist())


if __name__ == "__main__":
    unittest.main()
