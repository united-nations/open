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
from secretariat_controls import check_overview_controls, overview_differences  # noqa: E402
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

    def test_peacekeeping_rows_equal_printed_expenditure(self):
        self.assertFalse([k for k in overview_differences() if k[0] == "peacekeeping_component"])


class CorrectionRecordTests(unittest.TestCase):
    def test_every_update_is_in_the_input_and_cites_a_source(self):
        frame = pd.concat([pd.read_csv(ROOT / path, dtype=str, keep_default_na=False) for path in FILES])
        with (ROOT / "data/secretariat-expenses-reviewed-corrections.csv").open() as handle:
            rows = list(csv.DictReader(handle))
        self.assertTrue(rows)
        for row in rows:
            self.assertTrue(row["source_symbol"], row)
            if row["action"] == "update":
                field = row["field"]
                matches = frame[(frame.ENTITY == row["entity"]) & (frame.YEAR == row["year"])
                                & (frame[field] == row["new"])]
                self.assertTrue(len(matches), row)

    def test_no_internal_check_notes(self):
        frame = load_secretariat_expenses()
        notes = frame.NOTE.dropna()
        self.assertFalse(notes[notes.str.contains(r"\bCheck\b")].tolist())


if __name__ == "__main__":
    unittest.main()
