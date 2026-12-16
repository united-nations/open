"""Round-3 review of the pooled-fund exports (P01, P02, P04, P05-P07)."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "data"


class MptfRound3(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.index = json.loads((DATA / "pooled-funds.json").read_text())

    def test_category_trend_sums_equal_the_controls(self):
        for annual in self.index["annual"]:
            for metric in ("deposits", "netTransfers", "expenditure"):
                values = [fund[metric] for fund in annual["funds"].values() if fund.get("inFundTotals") is not False]
                self.assertNotIn(None, values, (annual["year"], metric))
                self.assertAlmostEqual(sum(values), annual["totals"][metric], delta=0.05, msg=(annual["year"], metric))
        y2017 = next(a for a in self.index["annual"] if a["year"] == 2017)
        self.assertFalse(y2017["funds"]["CCJ00"]["inFundTotals"])
        self.assertAlmostEqual(y2017["totals"]["netTransfers"], 735085371.11, places=2)

    def test_category_from_other_years_only_when_constant(self):
        y2021 = next(a for a in self.index["annual"] if a["year"] == 2021)
        self.assertEqual(y2021["funds"]["BHP00"]["category"], "Climate and environment")
        self.assertTrue(y2021["funds"]["BHP00"]["categoryFromOtherYears"])

    def test_reviewed_links(self):
        links = {}
        for year in (2020, 2024):
            for fund in json.loads((DATA / f"pooled-funds-{year}.json").read_text())["funds"].values():
                for row in fund["contributors"]:
                    links[(year, row["id"])] = row["portalName"]
                for row in fund["organizations"]:
                    if row["name"].startswith("PAHO/WHO"):
                        links[(year, "PAHO/WHO")] = row["portalName"]
        self.assertEqual(links[(2024, "BILLANDMELIN_GROUP_0001")], "Bill & Melinda Gates Foundation")
        self.assertEqual(links[(2020, "PAHO/WHO")], "PAHO")
        self.assertIsNone(links[(2020, "PRIVATESECTO_GROUP_0001")])


class OchaRound3(unittest.TestCase):
    def test_european_commission_links_to_the_european_union(self):
        for year in range(2020, 2026):
            data = json.loads((DATA / f"ocha-funds-{year}.json").read_text())
            names = {row["portalName"] for fund in data["funds"].values() for row in fund["contributors"]
                     if row["name"] == "European Commission"}
            self.assertEqual(names, {"European Union"}, year)
            self.assertIn("European Union", json.loads((DATA / f"donors-{year}.json").read_text()))

    def test_unnamed_un_agency_recipients_stay_unassigned(self):
        data = json.loads((DATA / "ocha-funds-2020.json").read_text())
        rows = [row for fund in data["funds"].values() for row in fund["organizations"] if row["name"] == "UN Agency"]
        self.assertTrue(rows)
        self.assertTrue(all(row["sourceType"] == "UN Agency" and row["portalName"] is None for row in rows))


if __name__ == "__main__":
    unittest.main()
