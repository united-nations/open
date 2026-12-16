"""Portfolio overlap in the pooled funds overview."""
import copy
import importlib.util
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
spec = importlib.util.spec_from_file_location("overview", ROOT / "python/34-export_pooled_funds_overview.py")
overview = importlib.util.module_from_spec(spec)
spec.loader.exec_module(overview)


class PooledFundsOverviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mptf = json.loads((ROOT / "public/data/pooled-funds.json").read_text())
        cls.ocha = json.loads((ROOT / "public/data/ocha-funds.json").read_text())
        cls.overlap = json.loads(overview.OVERLAP.read_text())["funds"]
        cls.reviewed = {(row["year"], row["fund"]): (overview.money(row["mptfDeposits"]), overview.money(row["ochaPaid"]))
                        for row in json.loads(overview.OVERLAP.read_text())["reviewedDifferences"]}

    def test_shared_deposits_are_inside_both_portfolios(self):
        for row in overview.portfolio_rows(self.mptf, self.ocha, self.overlap, 2022, self.reviewed):
            self.assertLessEqual(row["sharedDeposits"], row["mptfDeposits"])
            if row["ochaPaid"] is not None:
                self.assertLessEqual(row["sharedDeposits"], row["ochaPaid"])

    def test_shared_deposits_match_ocha_while_mptf_administered(self):
        ocha = {a["year"]: a for a in self.ocha["annual"]}
        reviewed = {(row["year"], row["fund"]) for row in json.loads(overview.OVERLAP.read_text())["reviewedDifferences"]}
        for annual in self.mptf["annual"]:
            if 2019 <= annual["year"] <= 2022:
                for mptf_id, ocha_id in self.overlap.items():
                    if (annual["year"], mptf_id) in reviewed:
                        continue
                    self.assertAlmostEqual(
                        annual["funds"][mptf_id]["deposits"],
                        ocha[annual["year"]]["funds"][ocha_id]["paid"],
                        delta=float(overview.TOLERANCE),
                    )

    def test_unreviewed_difference_fails_in_both_directions(self):
        for change in (-1000, 1000):
            mptf = copy.deepcopy(self.mptf)
            annual = next(row for row in mptf["annual"] if row["year"] == 2021)
            annual["funds"]["HAF10"]["deposits"] += change
            ocha = copy.deepcopy(self.ocha)
            with self.assertRaises(ValueError):
                overview.portfolio_rows(mptf, ocha, self.overlap, 2022, {})

    def test_new_secretariat_humanitarian_fund_requires_review(self):
        mptf = copy.deepcopy(self.mptf)
        mptf["funds"]["HXX10"] = {"typology": "UN Secretariat Fund", "category": "Humanitarian"}
        with self.assertRaisesRegex(ValueError, "Review the portfolio overlap list"):
            overview.portfolio_rows(mptf, self.ocha, self.overlap)


if __name__ == "__main__":
    unittest.main()
