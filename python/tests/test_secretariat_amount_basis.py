"""Budget-estimate labels in the Secretariat overview must match their citation."""

from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import secretariat_ledger as ledger  # noqa: E402


class AmountBasisTest(unittest.TestCase):
    def test_reviewed_row_is_labelled(self):
        raw = {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/79/6"}
        self.assertEqual(ledger.amount_basis("ITC", 2024, raw),
                         {"amountBasis": "budget_estimate", "basisSource": "A/79/6"})

    def test_other_rows_are_not_labelled(self):
        self.assertEqual(ledger.amount_basis("ITC", 2024, {"SOURCE_TYPE": "Regular assessed", "REFERENCE": "A/80/6"}), {})
        self.assertEqual(ledger.amount_basis("ITC", 2025, {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/81/6"}), {})

    def test_changed_citation_fails(self):
        with self.assertRaises(ValueError):
            ledger.amount_basis("ITC", 2024, {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/80/6"})

    def test_cell_cannot_mix_bases(self):
        with self.assertRaises(ValueError):
            ledger.cell_basis([{"amountBasis": "budget_estimate", "basisSource": "A/79/6"}, {}])
        self.assertEqual(ledger.cell_basis([{}, {}]), {})


if __name__ == "__main__":
    unittest.main()
