"""Amount-basis labels in the Secretariat overview must match their citation."""

from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import secretariat_ledger as ledger  # noqa: E402

ITC_SOURCE = "A/80/6 (Sect. 13), table 13.4"


class AmountBasisTest(unittest.TestCase):
    def test_itc_2024_is_converted_expenditure_from_a_80_6(self):
        # The input row cites A/79/6, but the amount is 2024 expenditure in
        # A/80/6 (Sect. 13), table 13.4 (SwF 102,991.9 thousand at 0.8220).
        raw = {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/79/6"}
        self.assertEqual(ledger.amount_basis("ITC", 2024, raw),
                         {"amountBasis": "converted_expenditure", "basisSource": ITC_SOURCE})

    def test_no_row_is_a_budget_estimate(self):
        self.assertNotIn("budget_estimate", {
            ledger.amount_basis(code, year, {"SOURCE_TYPE": source, "REFERENCE": cited}).get("amountBasis")
            for (code, year, source), (cited, _) in ledger.CONVERTED_EXPENDITURE.items()})

    def test_other_rows_are_not_labelled(self):
        self.assertEqual(ledger.amount_basis("ITC", 2024, {"SOURCE_TYPE": "Regular assessed", "REFERENCE": "A/80/6"}), {})
        self.assertEqual(ledger.amount_basis("ITC", 2025, {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/81/6"}), {})

    def test_changed_citation_fails(self):
        with self.assertRaises(ValueError):
            ledger.amount_basis("ITC", 2024, {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/80/6"})

    def test_cell_cannot_mix_bases(self):
        with self.assertRaises(ValueError):
            ledger.cell_basis([{"amountBasis": "converted_expenditure", "basisSource": ITC_SOURCE}, {}])
        self.assertEqual(ledger.cell_basis([{}, {}]), {})


if __name__ == "__main__":
    unittest.main()
