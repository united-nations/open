"""Owner decision (round 5): the site shows no notes on CEB data quality.

The reviewed differences from the printed CEB reports stay as internal
review lists and build checks (python/ceb_printed_controls.py); no export
carries a discrepancy, withheld-row, negative-category or missing-record note.
"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))

import ceb_printed_controls  # noqa: E402

DATA = ROOT / "public" / "data"
NOTE_KEYS = {"notes", "categoryNotes", "withheld", "withheldDetail", "withheldSourceCells", "publicNote",
             "memberStatesWithoutRecords"}


def keys(value):
    if isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from keys(item)
    elif isinstance(value, list):
        for item in value:
            yield from keys(item)


class NoCebQualityNotes(unittest.TestCase):
    def test_no_printed_difference_file(self):
        self.assertFalse((DATA / "ceb-printed-differences.json").exists())
        self.assertFalse(hasattr(ceb_printed_controls, "export_notes"))

    def test_revenue_exports_have_no_note_fields(self):
        paths = [*DATA.glob("donors-20*.json"), *DATA.glob("entity-revenue-20*.json"),
                 DATA / "revenue-coverage.json"]
        for path in paths:
            with self.subTest(path=path.name):
                self.assertFalse(NOTE_KEYS & set(keys(json.loads(path.read_text()))))

    def test_source_register_has_no_public_note(self):
        corrections = json.loads((DATA / "ceb-source.json").read_text())["reviewedCorrections"]
        self.assertFalse(any("publicNote" in item for item in corrections))

    def test_reviewed_lists_still_checked(self):
        self.assertGreater(len(ceb_printed_controls.check()), 0)
        self.assertGreater(len(ceb_printed_controls.check_detail()), 0)


if __name__ == "__main__":
    unittest.main()
