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

    def test_2015_local_currency_rows_are_converted(self):
        import importlib
        import pandas as pd
        corrections = json.loads((ROOT / "data/ceb/reviewed-source-corrections.json").read_text())["corrections"]
        item = next(c for c in corrections if c["id"] == "local-currency-government-detail-2015")
        self.assertEqual(item["action"], "convert_currency_rows")
        self.assertIn("A/71/583", item["source"])
        self.assertIn("page 10", item["source"])
        self.assertEqual({c: r["per_usd"] for c, r in item["rates"].items()},
                         {"EUR": 0.914, "CAD": 1.385, "GBP": 0.675, "CHF": 0.991})
        printed = [row for row in item["rows"] if row["printed_usd"] is not None]
        self.assertEqual((len(printed), len(item["rows"])), (358, 391))
        self.assertTrue(all(row["source"].startswith("A/71/583, Table 2A, page ") for row in printed))
        self.assertTrue(all(row["reason"] for row in item["rows"] if row["printed_usd"] is None))
        # Every printed row reproduces its printed value within the print rounding.
        self.assertLessEqual(max(abs(row["corrected_amount"] - row["printed_usd"]) for row in printed), 500)
        donors = json.loads((ROOT / "public/data/donors-2015.json").read_text())
        self.assertAlmostEqual(donors["United States of America"]["contributions"]["IAEA"]["Voluntary earmarked"],
                               81601232 / 0.914, places=1)
        withheld = pd.read_csv(ROOT / "data/ceb/fused/withheld_contributions.csv")
        self.assertEqual(withheld.groupby("correction_id").size().to_dict(), {"fao-2016-ecuador-extra-row": 1})
        # The step fails if a rate, a converted amount or a raw row changes.
        step = importlib.import_module("02-fetch_ceb_data")
        raw = pd.read_csv(ROOT / "data/ceb/raw/revenue_government_donors.csv")
        from ceb_data import normalize_frame
        frame = normalize_frame(raw)
        step.apply_reviewed_corrections("revenue_government_donors.csv", frame, [item])
        changed_rate = json.loads(json.dumps(item))
        changed_rate["rates"]["CHF"]["per_usd"] = 0.992
        with self.assertRaisesRegex(ValueError, "CHF rate 0.992"):
            step.apply_reviewed_corrections("revenue_government_donors.csv", frame, [changed_rate])
        changed_row = json.loads(json.dumps(item))
        changed_row["rows"][0]["corrected_amount"] += 1
        with self.assertRaisesRegex(ValueError, "converts to"):
            step.apply_reviewed_corrections("revenue_government_donors.csv", frame, [changed_row])
        changed_raw = frame.copy()
        changed_raw.loc[item["rows"][0]["source_row"] - 2, "amount"] += 1
        with self.assertRaisesRegex(ValueError, "raw rows changed"):
            step.apply_reviewed_corrections("revenue_government_donors.csv", changed_raw, [item])

    def test_printed_table_6_attributions_and_amounts(self):
        donors = {year: json.loads((ROOT / f"public/data/donors-{year}.json").read_text()) for year in (2016, 2018)}
        # A/73/460 Table 6 p.75: the second Australia row is Austria's.
        self.assertEqual(donors[2016]["Australia"]["contributions"]["UN Secretariat"]["Assessed"], 58146547)
        self.assertEqual(donors[2016]["Austria"]["contributions"]["UN Secretariat"]["Assessed"], 17985774)
        # A/75/373 Table 6: WTO 2018 assessed is the Republic of Korea's; the
        # un-earmarked row has no printed table and keeps its source name.
        self.assertEqual(donors[2018]["Republic of Korea"]["contributions"]["WTO"], {"Assessed": 5991767.98})
        self.assertEqual(donors[2018]["Democratic People's Republic of Korea"]["contributions"]["WTO"],
                         {"Voluntary un-earmarked": 299641.34})
        # A/73/460 Table 6: PAHO 2016 printed assessments.
        self.assertEqual(donors[2016]["Argentina"]["contributions"]["PAHO"]["Assessed"], 2313000)
        self.assertEqual(donors[2016]["United States of America"]["contributions"]["PAHO"]["Assessed"], 63286000)

    def test_reviewed_corrections_are_cited_and_applied(self):
        corrections = json.loads((ROOT / "data/ceb/reviewed-source-corrections.json").read_text())["corrections"]
        applied = {item["id"] for item in json.loads((ROOT / "public/data/ceb-source.json").read_text())["reviewedCorrections"]}
        for item in corrections:
            self.assertRegex(item["source"], r"A/\d\d/\d+")
            self.assertIn(item["id"], applied)


if __name__ == "__main__":
    unittest.main()
