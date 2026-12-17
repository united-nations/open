"""country-trends.json: one total per country and year; missing years are null."""
import importlib.util
from pathlib import Path
import sys
import unittest

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
spec = importlib.util.spec_from_file_location("trend_expenses", ROOT / "python" / "07-export_expenses_json.py")
expenses = importlib.util.module_from_spec(spec)
spec.loader.exec_module(expenses)


class CountryTrendsTests(unittest.TestCase):
    def test_totals_by_year_and_missing_years_null(self):
        country = pd.DataFrame([
            {"iso3": "KEN", "year": 2023, "entity": "UNDP", "amount": 10.004},
            {"iso3": "KEN", "year": 2023, "entity": "WFP", "amount": -2.0},
            {"iso3": "KEN", "year": 2024, "entity": "UNDP", "amount": 0.0},
            {"iso3": "country:Elsewhere", "year": 2024, "entity": "UNDP", "amount": 5.0},
        ])
        output = expenses.build_country_trends(country)
        self.assertEqual(output["meta"]["years"], [2023, 2024])
        self.assertEqual(output["countries"]["KEN"], [
            {"year": 2023, "expenditure": 8.0},
            {"year": 2024, "expenditure": 0.0},
        ])
        self.assertEqual(output["countries"]["country:Elsewhere"], [
            {"year": 2023, "expenditure": None},
            {"year": 2024, "expenditure": 5.0},
        ])


if __name__ == "__main__":
    unittest.main()
