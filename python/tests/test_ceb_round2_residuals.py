"""Second-round review residuals: C-14, C-23, C-25."""
import json
from pathlib import Path
import sys
import unittest

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))

DATA = ROOT / "public/data"


class Round2Tests(unittest.TestCase):
    def test_government_trend_is_unknown_without_government_detail(self):
        # C-14: no government detail in the source is unknown, not 0.
        government_years = set(pd.read_csv(ROOT / "data/ceb/clean/revenue_government_donors.csv").calendar_year)
        for point in json.loads((DATA / "contributor-trends.json").read_text())["aggregates"]["gov"]:
            if point["year"] in government_years:
                self.assertIsNotNone(point["total"], point["year"])
            else:
                self.assertIs(point["available"], False, point["year"])
                self.assertIsNone(point["total"], point["year"])

    def test_ocha_project_countries_use_un_names(self):
        # C-23: project rows use the same names as the country rows.
        for path in sorted(DATA.glob("ocha-funds-*.json")):
            for fund in json.loads(path.read_text())["funds"].values():
                countries = {row["name"] for row in fund.get("countries", [])}
                for project in fund.get("projects", []):
                    self.assertNotIn(project["country"], ("Republic of the Sudan", "occupied Palestinian territory",
                                                          "Republic of Congo"), path.name)
                    if countries:
                        self.assertIn(project["country"], countries, path.name)

    def test_mptf_member_state_contributors_link(self):
        # C-25: the curly-apostrophe spelling links to the Member State.
        data = json.loads((DATA / "pooled-funds-2017.json").read_text())
        rows = [row for fund in data["funds"].values() for row in fund["contributors"] if "Ivoire" in row["name"]]
        self.assertTrue(rows)
        self.assertTrue(all(row["portalName"] == "Côte d'Ivoire" for row in rows))


if __name__ == "__main__":
    unittest.main()
