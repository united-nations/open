"""Regression tests for the per-year trust-fund entity crosswalk."""

from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import trust_fund_entity_crosswalk as crosswalk

FUND_YEARS = pd.DataFrame([
    {"calendar_year": year, "fund_code": code, "fund_name": name, "base_schedule_number": number}
    for year in (2018, 2024, 2025)
    for code, name, number in [("AAA", "Fund A", "1.10"), ("BBB", "Fund B", "1.2"), ("TTL", "Fund for the X Office", "2.1")]
])
FACTS = pd.DataFrame([
    {"calendar_year": year, "period_year": year, "fund_code": code, "statement_type": "financial_performance",
     "line_item": "Total expenses", "amount_usd": 10}
    for year in (2018, 2024, 2025) for code in ("AAA", "BBB", "TTL")
])


def arwo(rows: list[tuple]) -> pd.DataFrame:
    frame = pd.DataFrame([
        {"YEAR": year, "NOTE": note, "ENTITY": entity, "AMOUNT": 10.0, "REFERENCE": reference,
         "PRIORITY_AREA": "P", "SECTION_ID": "1"}
        for year, note, entity, reference in rows
    ])
    frame["audited_entity_code"] = frame["ENTITY"].map(crosswalk.normalize_entity)
    frame["normalized_fund_name"] = frame["NOTE"].map(crosswalk.normalize_fund_name)
    return frame


def review(rows: list[dict]) -> pd.DataFrame:
    columns = ["fund_code", "decision", "old_open_fund_name", "candidate_entity_code", "confidence", "reason"]
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "review.csv"
        pd.DataFrame(rows, columns=columns).to_csv(path, index=False)
        return crosswalk.read_review(path, set(FUND_YEARS["fund_code"]))


def build(rows: list[tuple], decisions: list[dict] | None = None) -> pd.DataFrame:
    reviewed = review(decisions or [])
    matched = crosswalk.match_arwo_rows(arwo(rows), FUND_YEARS, reviewed)
    return crosswalk.build_crosswalk(FUND_YEARS, FACTS, matched, reviewed, {}).set_index(["calendar_year", "fund_code"])


class TrustFundEntityCrosswalkTests(unittest.TestCase):
    def test_each_year_takes_that_years_tag(self) -> None:
        result = build([(2024, "Fund A", "DPPA", "Financial Statement"),
                        (2025, "Fund A", "OTHER", "Financial Statement")])
        self.assertEqual(result.loc[(2024, "AAA"), "audited_entity_code"], "DPPA")
        self.assertEqual(result.loc[(2025, "AAA"), "audited_entity_code"], "OTHER")
        self.assertEqual(result.loc[(2024, "AAA"), "mapping_method"], "arwo_exact_name")

    def test_years_without_arwo_have_no_attribution(self) -> None:
        result = build([(2024, "Fund A", "DPPA", "Financial Statement")])
        self.assertTrue(result.loc[2018, "mapping_status"].eq("not_attributed").all())
        self.assertFalse(result.loc[2018, "approved_for_aggregation"].any())

    def test_schedule_reference_keeps_trailing_zeros_and_joins_another_label(self) -> None:
        result = build([(2024, "Some other label", "DESA", "Financial Statement (trust-fund schedule 1.10, p. 9)")])
        self.assertEqual(result.loc[(2024, "AAA"), "audited_entity_code"], "DESA")
        self.assertEqual(result.loc[(2024, "AAA"), "mapping_method"], "arwo_schedule_reference")
        self.assertEqual(result.loc[(2024, "BBB"), "mapping_status"], "unresolved")

    def test_mptf_matrix_reference_is_not_a_coded_fund(self) -> None:
        result = build([(2024, "MPTF - Peacebuilding Fund", "MPTF-PBF", "Financial Statement (trust-fund schedule 8.1, p. 4)")])
        self.assertFalse(result["approved_for_aggregation"].any())

    def test_conflicting_joins_fail(self) -> None:
        with self.assertRaisesRegex(ValueError, "several fund codes"):
            build([(2024, "Fund B", "DESA", "Financial Statement (trust-fund schedule 1.10, p. 9)")])

    def test_one_fund_year_with_two_entities_fails(self) -> None:
        with self.assertRaisesRegex(ValueError, "several entities"):
            build([(2024, "Fund A", "DESA", "Financial Statement"), (2024, "Fund A", "DPPA", "Financial Statement")])

    def test_reviewed_alias_joins_a_label(self) -> None:
        result = build([(2025, "Fund Alpha", "ECA", "Financial Statement")],
                       [{"fund_code": "AAA", "decision": "map", "old_open_fund_name": "Fund Alpha",
                         "candidate_entity_code": "ECA", "confidence": "high", "reason": "Same fund."}])
        self.assertEqual(result.loc[(2025, "AAA"), "mapping_method"], "arwo_reviewed_alias")

    def test_title_entity_fills_only_years_without_an_arwo_row(self) -> None:
        decision = [{"fund_code": "TTL", "decision": "schedule_entity", "old_open_fund_name": None,
                     "candidate_entity_code": "XO", "confidence": "high", "reason": "The title names the X Office."}]
        result = build([(2024, "Fund for the X Office", "XO", "Financial Statement"),
                        (2025, "Fund A", "DESA", "Financial Statement")], decision)
        self.assertEqual(result.loc[(2024, "TTL"), "mapping_method"], "arwo_exact_name")
        self.assertEqual(result.loc[(2025, "TTL"), "mapping_method"], "reviewed_schedule_title")
        self.assertEqual(result.loc[(2025, "TTL"), "audited_entity_code"], "XO")
        with self.assertRaisesRegex(ValueError, "differs from the reviewed schedule-title"):
            build([(2024, "Fund for the X Office", "DPPA", "Financial Statement")], decision)

    def test_stale_unresolved_review_fails(self) -> None:
        with self.assertRaisesRegex(ValueError, "reviewed as unresolved have ARWO rows"):
            build([(2024, "Fund B", "DESA", "Financial Statement")],
                  [{"fund_code": "BBB", "decision": "unresolved", "old_open_fund_name": None,
                    "candidate_entity_code": None, "confidence": "none", "reason": "Dormant."}])

    def test_name_normalization_is_presentation_only(self) -> None:
        self.assertEqual(
            crosswalk.normalize_fund_name(" Trust Fund: A & B (UNHQ) "),
            "trust fund a and b unhq",
        )

    def test_ppb_absence_is_explicit_not_a_failed_fund_mapping(self) -> None:
        match = crosswalk.ppb_match("MISSION-X", {})
        self.assertEqual(match["ppb_mapping_status"], "not_in_ppb_dimension")
        self.assertIsNone(match["ppb_entity_id"])


if __name__ == "__main__":
    unittest.main()
