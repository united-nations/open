"""Round-3 review: printed-report differences and negative categories get panel notes."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))

import ceb_printed_controls  # noqa: E402

DATA = ROOT / "public" / "data"


class PrintedDifferenceNotes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.notes = json.loads((DATA / "ceb-printed-differences.json").read_text())

    def test_export_is_current(self):
        fresh = ceb_printed_controls.export_notes()
        self.assertEqual(fresh, self.notes)

    def test_reviewed_cases_have_notes_with_both_values(self):
        cases = [("2021", "UNEP", "489.5", "400.0"), ("2016", "UNICEF", "5,191.3", "4,883.7"),
                 ("2022", "UNFPA", "1,751.1", "1,613.5"), ("2011", "UNOPS", "760.4", "76.0")]
        for year, organization, printed, shown in cases:
            text = " ".join(item["note"] for item in self.notes["organizations"][year][organization])
            self.assertIn(printed, text, organization)
            self.assertIn(shown, text, organization)
        itc = self.notes["organizations"]["2025"]["ITC"]
        self.assertEqual(len(itc), 6)
        self.assertTrue(all("prints no figure" in item["note"] for item in itc))
        us = self.notes["contributors"]["2024"]["United States of America"]
        self.assertTrue(any("118.3" in item["note"] and "195.9" in item["note"] for item in us))

    def test_every_material_reviewed_difference_has_a_note(self):
        import pandas as pd
        reviewed = pd.read_csv(ceb_printed_controls.REVIEWED)
        material = reviewed[~reviewed["class"].isin(ceb_printed_controls.NO_NOTE)]
        count = sum(item["measure"] != "contributor_detail" for year in self.notes["organizations"].values()
                    for items in year.values() for item in items)
        self.assertEqual(count, len(material))


class NegativeCategoryNotes(unittest.TestCase):
    def test_who_2024_other_contributors(self):
        who = json.loads((DATA / "entity-revenue-2024.json").read_text())["WHO"]
        row = next(r for r in who["by_donor"] if r["donor"] == "Other contributors")
        self.assertTrue(any("470.0" in note and "598.7" in note for note in row["notes"]))

    def test_un_2025_on_contributor_panel(self):
        donor = json.loads((DATA / "donors-2025.json").read_text())["Other contributors"]
        self.assertTrue(any("3,407.1" in note for note in donor["categoryNotes"]["UN Secretariat"]))

    def test_cote_divoire_missing_years(self):
        coverage = json.loads((DATA / "revenue-coverage.json").read_text())
        missing = {year for year, item in coverage.items() if "Côte d'Ivoire" in item["memberStatesWithoutRecords"]}
        self.assertEqual(missing, {"2013", "2014", "2015", "2016", "2017"})


if __name__ == "__main__":
    unittest.main()
