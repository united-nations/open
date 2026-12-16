"""Regression tests for the programme-budget and peacekeeping budget exporter."""
import importlib.util
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))


def load_exporter():
    spec = importlib.util.spec_from_file_location(
        "export_budget_json", ROOT / "python" / "12-export_budget_json.py"
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


EXPORTER = load_exporter()


class CalculatedRemainderTest(unittest.TestCase):
    def test_positive_remainder_is_assigned(self):
        self.assertEqual(EXPORTER.calculated_remainder(1000, 400), 600)

    def test_zero_remainder_is_unavailable(self):
        self.assertIsNone(EXPORTER.calculated_remainder(1000, 1000))

    def test_negative_remainder_raises(self):
        with self.assertRaises(EXPORTER.NegativeRemainder) as raised:
            EXPORTER.calculated_remainder(1000, 1200)
        self.assertEqual(raised.exception.amount, -200)


def financial_fixture(operation: str) -> tuple[dict, dict]:
    """One parent row, one sibling row and a remainder derived from both."""
    def citation(row: int) -> dict:
        return {"citationId": f"c{row}", "tableId": "t1", "row": row}

    def observation(row: int, measure: str, year: int, amount: int) -> dict:
        return {
            "observationId": f"o{row}-{measure}",
            "citationId": f"c{row}",
            "lens": {"edition": 2020, "currency": "USD", "fundingSource": "regular_budget",
                     "measure": measure, "dataYear": year},
            "money": {"amountExact": str(amount)},
            "sourceContext": {"section": "4"},
        }

    financial = {
        "citations": [citation(1), citation(2)],
        "observations": [
            observation(1, "approved", 2019, 1000),
            observation(2, "approved", 2019, 1000),
        ],
        "derivations": [{
            "derivationId": "d-remainder", "operation": operation,
            "inputFactIds": ["o1-expenditure", "o2-expenditure"],
        }],
    }
    node = {
        "kind": "allocation",
        "values": {"regular_budget": {
            "sourceCitationIds": ["c1", "c2"],
            "total": {"basis": "derived", "derivationId": "d-remainder"},
        }},
    }
    return financial, node


class SubtractionRemainderTest(unittest.TestCase):
    """B-06: a remainder derived by subtraction must not add its cited rows."""

    def test_difference_remainder_does_not_sum_cited_rows(self):
        financial, node = financial_fixture("difference")
        resolve, references = EXPORTER.metric_value_resolver(
            financial, {"lens": {"edition": 2020}}
        )
        self.assertIsNone(resolve(node, "regular_budget", "approved"))
        self.assertEqual(references(node, "regular_budget", "approved"), [])

    def test_sum_derivation_still_adds_cited_rows(self):
        financial, node = financial_fixture("sum")
        resolve, _ = EXPORTER.metric_value_resolver(
            financial, {"lens": {"edition": 2020}}
        )
        self.assertEqual(resolve(node, "regular_budget", "approved"), 2000)


if __name__ == "__main__":
    unittest.main()
