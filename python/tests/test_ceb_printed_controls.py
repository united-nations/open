"""CEB figures must equal the latest printed report or be a reviewed difference (C-16/C-17)."""
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import ceb_printed_controls as controls  # noqa: E402


def copy_data(target: Path):
    for path in (ROOT / "public/data").glob("entity-*-20*.json"):
        if path.name.startswith(("entity-revenue-", "entity-spending-")):
            shutil.copy(path, target / path.name)


class PrintedControlTests(unittest.TestCase):
    def test_published_data_has_no_unreviewed_difference(self):
        self.assertGreater(len(controls.check()), 0)

    def test_unlisted_difference_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            copy_data(data)
            path = data / "entity-spending-2011.json"
            rows = json.loads(path.read_text())
            undp = next(row for row in rows if row["entity"] == "UNDP")
            undp["amount"] += 1_000_000
            path.write_text(json.dumps(rows))
            with self.assertRaisesRegex(ValueError, "1 unlisted differences"):
                controls.check(data)

    def test_resolved_difference_must_leave_the_list(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            copy_data(data)
            path = data / "entity-revenue-2016.json"
            revenue = json.loads(path.read_text())
            revenue["IFAD"]["by_type"]["Other"] = 7444000.0
            path.write_text(json.dumps(revenue))
            with self.assertRaisesRegex(ValueError, "no longer differ"):
                controls.check(data)

    def test_published_detail_has_no_unreviewed_difference(self):
        self.assertGreater(len(controls.check_detail()), 0)

    def test_rounding_and_truncation_tolerance(self):
        self.assertTrue(controls.matches("assessed", 1_000, 1_499))   # rounded
        self.assertTrue(controls.matches("assessed", 1_000, 1_999))   # cut to thousands
        self.assertTrue(controls.matches("assessed", -1_000, -1_999))
        self.assertFalse(controls.matches("assessed", 1_000, 2_000))
        self.assertFalse(controls.matches("assessed", 1_000, 400))
        self.assertTrue(controls.matches("total_revenue", 10_000, 12_900))

    def test_printed_dash_is_a_zero_control(self):
        import pandas as pd
        printed = pd.read_csv(controls.PRINTED).set_index(controls.KEY).printed_usd
        self.assertEqual(printed[("UNEP", 2011, "assessed")], 0)
        self.assertEqual(len(printed.xs(2025, level="year").xs("total_expenses", level="measure")), 47)

    def test_unops_2011_is_a_reviewed_difference_not_a_correction(self):
        corrections = json.loads((ROOT / "data/ceb/reviewed-source-corrections.json").read_text())
        self.assertNotIn("unops-2011-expenses", {item["id"] for item in corrections["corrections"]})
        self.assertIn("unops-2011-expenses", {item["id"] for item in corrections["notCorrected"]})
        rows = json.loads((ROOT / "public/data/entity-spending-2011.json").read_text())
        self.assertEqual(next(row["amount"] for row in rows if row["entity"] == "UNOPS"), 76042471.0)

    def test_withheld_rows_are_flagged_not_blank(self):
        withheld = 0
        for year in (2015, 2016):
            donors = json.loads((ROOT / f"public/data/donors-{year}.json").read_text())
            withheld += sum(item["rows"] for donor in donors.values() for item in donor.get("withheld", []))
            revenue = json.loads((ROOT / f"public/data/entity-revenue-{year}.json").read_text())
            flagged = {name for name, entity in revenue.items() if "withheldDetail" in entity}
            expected = ({"IAEA", "ICAO", "IMO", "ITU", "UN Tourism", "UNIDO", "WIPO", "WMO", "WTO"}
                        if year == 2015 else {"FAO"})
            self.assertEqual(flagged, expected)
            for entity in flagged:
                balance = [row for row in revenue[entity]["by_donor"] if row["donor"] == "Unattributed"]
                self.assertEqual(sum(row.get("withheldSourceCells", 0) for row in balance),
                                 revenue[entity]["withheldDetail"]["rows"])
        self.assertEqual(withheld, 392)

    def test_reviewed_corrections_are_cited_and_applied(self):
        corrections = json.loads((ROOT / "data/ceb/reviewed-source-corrections.json").read_text())["corrections"]
        applied = {item["id"] for item in json.loads((ROOT / "public/data/ceb-source.json").read_text())["reviewedCorrections"]}
        for item in corrections:
            self.assertRegex(item["source"], r"A/\d\d/\d+")
            self.assertIn(item["id"], applied)


if __name__ == "__main__":
    unittest.main()
