"""Portfolio overlap and CEB pooled revenue in the pooled funds overview."""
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

    def test_shared_deposits_are_inside_both_portfolios(self):
        for row in overview.portfolio_rows(self.mptf, self.ocha, self.overlap):
            self.assertLessEqual(row["sharedDeposits"], row["mptfDeposits"])
            if row["ochaPaid"] is not None:
                self.assertLessEqual(row["sharedDeposits"], row["ochaPaid"])

    def test_shared_deposits_match_ocha_while_mptf_administered(self):
        ocha = {a["year"]: a for a in self.ocha["annual"]}
        for annual in self.mptf["annual"]:
            if 2019 <= annual["year"] <= 2022:
                for mptf_id, ocha_id in self.overlap.items():
                    self.assertAlmostEqual(
                        annual["funds"][mptf_id]["deposits"],
                        ocha[annual["year"]]["funds"][ocha_id]["paid"],
                        delta=110_100,  # CAR 2019 is the largest source difference.
                    )

    def test_new_secretariat_humanitarian_fund_requires_review(self):
        mptf = copy.deepcopy(self.mptf)
        mptf["funds"]["HXX10"] = {"typology": "UN Secretariat Fund", "category": "Humanitarian"}
        with self.assertRaisesRegex(ValueError, "Review the portfolio overlap list"):
            overview.portfolio_rows(mptf, self.ocha, self.overlap)

    def test_ceb_subtypes_start_in_2018_and_stay_within_earmarked(self):
        rows = overview.ceb_rows()
        self.assertEqual(rows[0]["year"], 2018)
        for row in rows:
            parts = row["interAgencyPooled"] + row["singleAgencyThematic"] + row["globalVertical"]
            self.assertLess(parts, row["earmarked"])
            self.assertLess(row["earmarked"], row["total"])


if __name__ == "__main__":
    unittest.main()
