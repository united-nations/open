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
        # The amount is 2024 expenditure in A/80/6 (Sect. 13), table 13.4
        # (SwF 102,991.9 thousand at 0.8758, the rate A/80/6 applies to 2024 expenditure); the input row cites A/80/6.
        raw = {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/80/6"}
        self.assertEqual(ledger.amount_basis("ITC", 2024, raw),
                         {"amountBasis": "converted_expenditure", "basisSource": ITC_SOURCE})

    def test_no_row_is_a_budget_estimate(self):
        self.assertNotIn("budget_estimate", {
            ledger.amount_basis(code, year, {"SOURCE_TYPE": source, "REFERENCE": cited}).get("amountBasis")
            for (code, year, source), (cited, _) in ledger.CONVERTED_EXPENDITURE.items()})

    def test_every_row_is_labelled_by_what_it_measures(self):
        basis = lambda code, year, source, reference: ledger.amount_basis(
            code, year, {"SOURCE_TYPE": source, "REFERENCE": reference})["amountBasis"]
        self.assertEqual(basis("ITC", 2024, "Regular assessed", "A/80/6"), "budget_document_expenditure")
        self.assertEqual(basis("ITC", 2025, "Voluntary", "A/81/6"), "converted_expenditure")
        # ITC 2021: CHF 97,965.5 thousand (A/77/6 (Sect. 13), p. 14) at 0.9135; not an estimate.
        self.assertEqual(basis("ITC", 2021, "Voluntary", "A/77/6"), "converted_expenditure")
        with self.assertRaises(ValueError):
            basis("ITC", 2021, "Voluntary", "Financial Statement ITC (estimates)")
        self.assertEqual(basis("OCHA", 2022, "Voluntary", "Financial Statement"), "financial_statement_expenses")
        self.assertEqual(basis("UNMISS", 2025, "Other Assessed", "A/80/643"), "performance_report_expenditure")
        self.assertEqual(basis("MICT", 2024, "Other Assessed", "A/80/505"), "budget_document_expenditure")
        # IRMCT 2025: actual expenditure (budget basis), A/81/5/Add.15, statement V, p. 46.
        self.assertEqual(basis("MICT", 2025, "Other Assessed", "A/81/5/Add.15"), "budget_document_expenditure")
        with self.assertRaises(ValueError):
            basis("MICT", 2025, "Other Assessed", "A/80/505")
        with self.assertRaises(ValueError):
            basis("MICT", 2021, "Other Assessed", "ST/ADM/SER.B/1025")
        with self.assertRaises(ValueError):
            basis("OCHA", 2022, "Voluntary", "A/80/6")

    def test_float_noise_is_removed_and_precision_kept(self):
        self.assertEqual(ledger.exact_amount("-349377.05000000005"), "-349377.05")
        self.assertEqual(ledger.exact_amount("19918355.31291509"), "19918355.31291509")
        self.assertEqual(ledger.exact_amount("125294282.0"), "125294282.0")

    def test_peacekeeping_financial_year_is_july_june(self):
        row = {"ENTITY": "UNMISS", "SOURCE_TYPE": "Other Assessed", "REFERENCE": "A/76/717", "FINANCIAL_YEAR": "2021"}
        self.assertEqual(ledger.financial_year(2021, row), "2020/21")
        with self.assertRaises(ValueError):
            ledger.financial_year(2021, {**row, "FINANCIAL_YEAR": "2019/20"})

    def test_case_variant_entity_code_fails(self):
        with self.assertRaises(ValueError):
            ledger.check_entity_spelling("SASG-Cyp")
        ledger.check_entity_spelling("SASG-CYP")
        ledger.check_entity_spelling("UNRoD")

    def test_changed_citation_fails(self):
        with self.assertRaises(ValueError):
            ledger.amount_basis("ITC", 2024, {"SOURCE_TYPE": "Voluntary", "REFERENCE": "A/79/6"})

    def test_cell_cannot_mix_bases(self):
        with self.assertRaises(ValueError):
            ledger.cell_basis([{"amountBasis": "converted_expenditure", "basisSource": ITC_SOURCE},
                               {"amountBasis": "estimate", "basisSource": "x"}])
        self.assertEqual(ledger.cell_basis([{"amountBasis": "estimate", "basisSource": "b"},
                                            {"amountBasis": "estimate", "basisSource": "a"}]),
                         {"amountBasis": "estimate", "basisSource": "a; b"})


class OpenDecisionLabelTest(unittest.TestCase):
    """Rows with an open decision do not claim to equal the cited document."""

    def test_preliminary_and_unreconciled_labels(self):
        import os
        os.chdir(Path(__file__).resolve().parents[2])
        records, _, _ = ledger.resolve_records()
        regular = [r for r in records if r["source_type"] == "Regular assessed"]
        self.assertTrue(all(r["amountBasis"] == "preliminary_expenditure" for r in regular if r["year"] == 2025))
        # Review r6b (SEC6B-07): the source is the compilation, not the
        # document that it cites (A/81/6 prints other amounts).
        self.assertEqual({r["basisSource"] for r in regular if r["year"] == 2025}, {
            "UN Secretariat annual-report compilation for 2025: preliminary regular-budget expenditure "
            "(the compilation cites A/81/6)"})
        poe = [r for r in regular if r["year"] == 2019 and r["code"] == "POE-SOMALIA"]
        self.assertEqual({r["amountBasis"] for r in poe}, {"unreconciled_expenditure"})
        other_2019_s3 = [r for r in regular if r["year"] == 2019 and r["code"] != "POE-SOMALIA"
                         and r["amountBasis"] == "unreconciled_expenditure"]
        self.assertFalse(other_2019_s3)
        self.assertTrue(any(r["amountBasis"] == "unreconciled_expenditure" for r in regular if r["year"] == 2020))
        self.assertFalse([r for r in regular if r["year"] in (2021, 2022, 2023, 2024)
                          and r["amountBasis"] != "budget_document_expenditure"])


if __name__ == "__main__":
    unittest.main()
