"""Regression tests for trust-fund frontend export rules."""

from __future__ import annotations

import json
import re
import sys
import unicodedata
import unittest
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from trust_fund_frontend_exports import (  # noqa: E402
    financial_position,
    canonical_counterparty,
    reviewed_contributor_labels,
    is_adjustment,
    selected_funding_rows,
    build_entity_export,
    flow_breakdown,
    row_references,
    selected_contribution_rows,
    merged_transfer_label,
    merge_spelling_variants,
    name_key,
    DAMAGED_TITLE,
    REVIEWED_FUND_TITLES,
    printed_fund_title,
    read_stage2_csv,
)


class TrustFundFrontendExportTests(unittest.TestCase):
    def test_idp_2023_undp_transfer_uses_statement_sign_and_citation(self) -> None:
        stage = Path(__file__).resolve().parents[2] / "data/trust-fund-schedules/stage2"
        flows = pd.read_csv(stage / "counterparty-flows.csv")
        statements = pd.read_csv(stage / "statement-facts.csv")
        rows, reconciliation = selected_funding_rows(2023, flows, statements)
        transfer = rows.loc[rows["fund_code"].eq("IDP")
                            & rows["flow_type"].eq("other_transfer_allocation_contributions")]
        self.assertEqual(transfer["total_usd"].tolist(), [21610])
        self.assertEqual(transfer["effective_amount_usd"].tolist(), [-21610])
        control = reconciliation.loc[reconciliation["fund_code"].eq("IDP")
                                     & reconciliation["flow_type"].eq("other_transfers_and_allocations")]
        self.assertEqual(control["residual_usd"].tolist(), [0])
        source = {"symbol": "2023 schedules", "source_pdf_url": "https://example.org/schedule.pdf"}
        reference, = row_references(transfer, source, 2023, contributions=True)
        self.assertEqual(reference["pdfPage"], 285)
        self.assertEqual(reference["operand"]["amount"], -21610)
        self.assertIn("p. 287 prints +$21,610", reference["label"])

    def test_reviewed_2018_cer_wrapped_contributor_names_keep_amounts_and_pages(self) -> None:
        common = {"fund_code": "CER", "page": 289,
                  "flow_type": "voluntary_contribution", "schedule_number": "4.2.1",
                  "counterparty_group": "Government"}
        merged = "Bulgaria Catalan Agency of Cooperation to the Development -"
        rows = pd.DataFrame([
            {**common, "counterparty": merged, "effective_amount_usd": 20000, "total_usd": 20000},
            {**common, "counterparty": "ACCD", "effective_amount_usd": 291375, "total_usd": 291375},
            {**common, "fund_code": "OTHER", "counterparty": "ACCD", "effective_amount_usd": 7, "total_usd": 7},
        ])
        corrected = reviewed_contributor_labels(rows, 2018)
        self.assertEqual(corrected.counterparty.tolist(), [
            "Bulgaria", "Catalan Agency of Cooperation to the Development - ACCD", "ACCD"])
        pd.testing.assert_frame_equal(corrected.drop(columns="counterparty"), rows.drop(columns="counterparty"))
        self.assertEqual(rows.iloc[0].counterparty, merged)
        pd.testing.assert_frame_equal(reviewed_contributor_labels(rows, 2019), rows)
        references = row_references(corrected.iloc[:2],
            {"symbol": "2018 schedules", "source_pdf_url": "https://example.org/schedule.pdf"},
            2018, contributions=True)
        self.assertEqual([item["rowLabel"] for item in references], corrected.counterparty[:2].tolist())
        self.assertEqual([item["pdfPage"] for item in references], [289, 289])
        changed_amount = rows.copy()
        changed_amount.loc[0, "effective_amount_usd"] = 1
        with self.assertRaises(ValueError):
            reviewed_contributor_labels(changed_amount, 2018)

    def test_financial_position_uses_current_year_stocks_and_pdf_rows(self) -> None:
        rows = []
        for period, line, amount, page in [
            (2023, "Cash and cash equivalents", 999, 8),
            (2024, "Cash and cash equivalents", 10, 9),
            (2024, "Voluntary contributions receivable", 20, 9),
            (2024, "Voluntary contributions receivables", 30, 10),
            (2024, "Total net assets", -5, 10),
        ]:
            rows.append({"calendar_year": 2024, "period_year": period,
                         "statement_type": "financial_position", "fund_code": "ABC",
                         "line_item": line, "reported_line_item": line,
                         "amount_usd": amount, "page": page, "schedule_number": "1"})
        facts = pd.DataFrame(rows)
        source = {"symbol": "A/79/5", "landing_page_url": "https://example.org/source"}
        position = financial_position(2024, facts, ["ABC"], source)
        metrics = {row["key"]: row for row in position["metrics"]}
        self.assertEqual(metrics["cash"]["amount"], 10)
        self.assertEqual(metrics["contributionsReceivable"]["amount"], 50)
        self.assertEqual(metrics["netAssets"]["amount"], -5)
        self.assertIsNone(metrics["investments"]["amount"])
        self.assertEqual([r["pdfPage"] for r in metrics["contributionsReceivable"]["supportingSources"]], [9, 10])
        self.assertIn("Financial position", metrics["cash"]["supportingSources"][0]["tableTitle"])
        same_page = facts.copy()
        same_page["section"] = "Assets > Current assets"
        same_page.loc[same_page.page.eq(10), "section"] = "Assets > Non-current assets"
        same_page["page"] = 9
        same_page.loc[same_page.line_item.str.contains("receivabl"), "reported_line_item"] = "Voluntary contributions receivable"
        same_page_position = financial_position(2024, same_page, ["ABC"], source)
        receivables = next(row for row in same_page_position["metrics"] if row["key"] == "contributionsReceivable")
        self.assertEqual(len(receivables["supportingSources"]), 2)
        self.assertEqual(receivables["components"], [{"label": "Current", "amount": 20}, {"label": "Non-current", "amount": 30}])
        partial = financial_position(2024, facts, ["ABC", "MISSING"], source)
        self.assertTrue(all(row["amount"] is None for row in partial["metrics"]))
        incomplete = financial_position(2024, facts.loc[facts.page.ne(10)], ["ABC"], source)
        self.assertIsNone(next(row for row in incomplete["metrics"] if row["key"] == "contributionsReceivable")["amount"])

    def test_unnamed_aggregate_and_discount_adjustment_remain_distinct(self) -> None:
        self.assertEqual(canonical_counterparty("Other donors"),
                         "Other contributors (not individually identified)")
        self.assertFalse(is_adjustment("Other donors"))
        self.assertTrue(is_adjustment("Add/(Less): Discounting of Non-Current Receivable"))

    def test_contributor_rows_stop_at_statement_matching_total(self) -> None:
        flows = pd.DataFrame(
            [
                {
                    "calendar_year": 2022,
                    "fund_code": "DDN",
                    "flow_type": "voluntary_contribution",
                    "page": 1,
                    "source_y": 100,
                    "source_row_index": 1,
                    "counterparty": "Government A",
                    "is_total": False,
                    "total_usd": 90,
                },
                {
                    "calendar_year": 2022,
                    "fund_code": "DDN",
                    "flow_type": "voluntary_contribution",
                    "page": 1,
                    "source_y": 110,
                    "source_row_index": 2,
                    "counterparty": "Total",
                    "is_total": True,
                    "total_usd": 90,
                },
                {
                    "calendar_year": 2022,
                    "fund_code": "DDN",
                    "flow_type": "voluntary_contribution",
                    "page": 1,
                    "source_y": 120,
                    "source_row_index": 3,
                    "counterparty": "UNDP MPTF",
                    "is_total": False,
                    "total_usd": 400,
                },
            ]
        )
        statements = pd.DataFrame(
            [
                {
                    "calendar_year": 2022,
                    "period_year": 2022,
                    "fund_code": "DDN",
                    "statement_type": "financial_performance",
                    "line_item": "Voluntary contributions",
                    "amount_usd": 90,
                }
            ]
        )
        selected, reconciliation = selected_contribution_rows(
            2022, flows, statements
        )
        self.assertEqual(selected["counterparty"].tolist(), ["Government A"])
        self.assertEqual(reconciliation.iloc[0]["residual_usd"], 0)

    def test_aggregate_references_keep_physical_pages_and_reported_rows(self) -> None:
        rows = pd.DataFrame([
            {"fund_code": "AAA", "page": 8, "reported_line_item": "Total expenses",
             "schedule_number": "1.1"},
            {"fund_code": "BBB", "page": 19, "reported_line_item": "Total expenses",
             "schedule_number": "2.1"},
        ])
        source = {"symbol": "Schedule", "landing_page_url": "https://example.org/record",
                  "pdf_final_url": "https://example.org/document.pdf"}
        references = row_references(rows, source, 2023)
        self.assertEqual([reference["pdfPage"] for reference in references], [8, 19])
        self.assertEqual([reference["columnHeader"] for reference in references], ["2023", "2023"])
        self.assertTrue(all(reference["url"].endswith(".pdf") for reference in references))
        self.assertEqual(len(row_references(pd.concat([rows, rows]), source, 2023)), 2)

    def test_transfers_are_disjoint_and_receivables_are_excluded(self) -> None:
        common = {"calendar_year": 2024, "fund_code": "AAA", "page": 3,
                  "schedule_number": "1.1", "is_total": False}
        rows = [
            {"counterparty": "Country A", "flow_type": "voluntary_contribution", "total_usd": 100},
            {"counterparty": "Total", "flow_type": "voluntary_contribution", "total_usd": 100, "is_total": True},
            # A continuation transfer row parsed under the preceding table layout.
            {"counterparty": "UNDP MPTF", "flow_type": "voluntary_contribution", "refunds_transfers_adjustments_usd": 40},
            {"counterparty": "Total", "flow_type": "voluntary_contribution", "refunds_transfers_adjustments_usd": 40, "is_total": True},
            {"counterparty": "From/(To) Fund B", "flow_type": "other_transfer_allocation_internal_transfers", "total_usd": -5},
            {"counterparty": "Country A", "flow_type": "voluntary_contribution_receivable", "total_usd": 900},
        ]
        flows = pd.DataFrame([{**common, **row, "source_y": i * 10, "source_row_index": i} for i, row in enumerate(rows)])
        facts = pd.DataFrame([
            {"calendar_year": 2024, "period_year": 2024, "fund_code": "AAA", "statement_type": "financial_performance", "line_item": label, "amount_usd": amount}
            for label, amount in [("Voluntary contributions", 100), ("Other transfers and allocations", 35)]
        ])
        selected, reconciliation = selected_funding_rows(2024, flows, facts)
        self.assertEqual(len(selected), 3)
        self.assertEqual(selected.effective_amount_usd.sum(), 135)
        self.assertEqual(reconciliation.residual_usd.abs().sum(), 0)
        self.assertEqual(selected.iloc[1].flow_type, "other_transfer_allocation_contributions")
        self.assertEqual(selected.iloc[2].flow_type, "other_transfer_allocation_internal_transfers")
        self.assertEqual(canonical_counterparty("UNDP MPTF"), canonical_counterparty("UNDP Multi-Partner Trust Fund - MPTF"))

    def test_entity_without_a_shared_name_fails(self) -> None:
        from trust_fund_frontend_exports import entity_name
        self.assertEqual(entity_name("UNMAPPED", {}), "Unmapped Trust Funds")
        with self.assertRaises(ValueError):
            entity_name("NEW-OFFICE", {})

    def test_missing_mapping_does_not_drop_funds_or_signed_expenses(self) -> None:
        facts = pd.DataFrame([
            {"calendar_year": 2024, "period_year": 2024, "fund_code": code,
             "statement_type": "financial_performance", "line_item": "Total expenses",
             "reported_line_item": "Total expenses", "amount_usd": value, "page": 2, "schedule_number": "1"}
            for code, value in [("AAA", 100), ("BBB", -5), ("CCC", 0)]
        ])
        crosswalk = pd.DataFrame([
            {"calendar_year": 2024, "fund_code": "AAA", "fund_name": "Fund A", "mapping_status": "mapped",
             "approved_for_aggregation": True, "audited_entity_code": "ENTITY"},
            {"calendar_year": 2024, "fund_code": "BBB", "fund_name": "Fund B", "mapping_status": "unresolved",
             "approved_for_aggregation": False, "audited_entity_code": None},
        ])
        funds = pd.DataFrame([{"fund_code": code, "fund_name": name} for code, name in [("AAA", "Fund A"), ("BBB", "Fund B"), ("CCC", "Fund C")]])
        result = build_entity_export(2024, facts, crosswalk, {"symbol": "Source", "landing_page_url": "https://example.org"}, {"ENTITY": "Entity"}, funds)
        self.assertEqual(result["meta"]["total"], 95)
        leaves = [node for node in result["nodes"] if node["tier"] == "detail"]
        self.assertEqual(len(leaves), 3)
        missing = next(node for node in leaves if node["code"] == "BBB")
        self.assertEqual(missing["label"], "Fund B")
        self.assertEqual(missing["parentId"], "trust-fund-entity:UNMAPPED")
        self.assertIn("missing", missing["note"])

    def test_years_without_attribution_have_no_entities(self) -> None:
        facts = pd.DataFrame([
            {"calendar_year": 2018, "period_year": 2018, "fund_code": code,
             "statement_type": "financial_performance", "line_item": "Total expenses",
             "reported_line_item": "Total expenses", "amount_usd": 10, "page": 2, "schedule_number": "1"}
            for code in ("AAA", "BBB")
        ])
        crosswalk = pd.DataFrame([
            {"calendar_year": 2018, "fund_code": code, "fund_name": code, "mapping_status": "not_attributed",
             "approved_for_aggregation": False, "audited_entity_code": None} for code in ("AAA", "BBB")
        ])
        result = build_entity_export(2018, facts, crosswalk, {"symbol": "Source", "landing_page_url": "https://example.org"}, {})
        self.assertFalse(result["meta"]["entityAttribution"])
        groups = [node for node in result["nodes"] if node["tier"] == "budget_unit"]
        self.assertEqual([node["code"] for node in groups], ["NOT_ATTRIBUTED"])
        self.assertTrue(groups[0]["detailGrouping"])
        partly = pd.concat([crosswalk.iloc[:1], crosswalk.iloc[1:].assign(mapping_status="mapped")])
        with self.assertRaisesRegex(ValueError, "Only part of 2018"):
            build_entity_export(2018, facts, partly, {"symbol": "Source", "landing_page_url": "https://example.org"}, {})

    def test_flow_categories_split_source_rows_without_duplicating_amounts(self) -> None:
        rows = pd.DataFrame([
            {"flow_type": kind, "counterparty_group": group, "effective_amount_usd": amount,
             "fund_code": "AAA", "counterparty": "Same contributor", "page": page,
             "schedule_number": "1", "total_usd": amount}
            for kind, group, amount, page in [
                ("voluntary_contribution", "Government", 10, 1),
                ("voluntary_contribution", "Others", -2, 2),
                ("other_transfer_allocation_contributions", None, 30, 3),
                ("other_transfer_allocation_internal_transfers", None, 4, 4),
            ]
        ])
        groups = flow_breakdown(rows, {"symbol": "Source", "landing_page_url": "https://example.org"}, 2024)
        self.assertEqual([g["group"] for g in groups], ["governments", "other", "inter_organizational", "internal"])
        self.assertEqual(sum(g["amount_usd"] for g in groups), 42)
        self.assertEqual([g["supportingSources"][0]["pdfPage"] for g in groups], [1, 2, 3, 4])

    def test_unknown_voluntary_category_is_distinct_and_additive(self) -> None:
        rows = pd.DataFrame([
            {"flow_type": "voluntary_contribution", "counterparty_group": group,
             "effective_amount_usd": amount, "total_usd": amount,
             "fund_code": "AAA", "counterparty": "Same named contributor",
             "page": page, "schedule_number": "1.1"}
            for page, (group, amount) in enumerate([
                ("Government", 10), ("Governments", 5), ("Others", 20),
                (None, -3), ("", 2),
            ], 1)
        ])
        groups = flow_breakdown(rows, {"symbol": "Source", "landing_page_url": "https://example.org"}, 2025)
        self.assertEqual([(group["group"], group["amount_usd"]) for group in groups],
                         [("governments", 15), ("other", 20), ("category_unknown", -1)])
        self.assertEqual(sum(group["amount_usd"] for group in groups), rows.effective_amount_usd.sum())
        unknown = groups[-1]
        self.assertEqual(unknown["label"], "Category not reported")
        self.assertEqual([source["pdfPage"] for source in unknown["supportingSources"]], [4, 5])
        self.assertEqual([source["operand"]["amount"] for source in unknown["supportingSources"]], [-3, 2])
        unexpected = rows.copy()
        unexpected.loc[0, "counterparty_group"] = "Unexpected explicit category"
        with self.assertRaisesRegex(ValueError, "categories require review"):
            flow_breakdown(unexpected, {"symbol": "Source"}, 2025)

    def test_llb_category_source_explains_reviewed_subtotal(self) -> None:
        from trust_fund_schedules import normalize_flow_table
        import json
        path = Path(__file__).resolve().parents[2] / "data/trust-fund-schedules/stage1/tables.jsonl"
        with path.open() as handle:
            table = next(table for line in handle
                         if (table := json.loads(line))["table_id"] ==
                         "2025-p122-voluntary-contribution-1.44.1-y357")
        rows = pd.DataFrame(normalize_flow_table(table))
        germany = rows.loc[rows.counterparty.eq("Germany")].copy()
        germany["effective_amount_usd"] = germany.total_usd
        source, = row_references(germany,
            {"symbol": "2025 schedules", "landing_page_url": "https://example.org"},
            2025, contributions=True)
        self.assertIn("printed Total Government on PDF p. 122", source["label"])
        self.assertEqual(source["pdfPage"], 122)
        self.assertEqual(source["rowLabel"], "Germany")
        self.assertEqual(source["operand"]["amount"], 20_798_122)

    def test_known_case_and_typo_variants_collapse(self) -> None:
        self.assertEqual(
            canonical_counterparty("United States Of America"),
            "United States of America",
        )
        self.assertEqual(canonical_counterparty("Europena Union"), "European Union")

    def test_listed_areas_take_the_roster_name(self) -> None:
        self.assertEqual(canonical_counterparty("Palestine"), "State of Palestine")
        self.assertEqual(canonical_counterparty("Curacao"), "Curaçao")
        self.assertEqual(canonical_counterparty("Kosovo Foundation"), "Kosovo Foundation")
        for year, printed, name in [(2020, "Curacao", "Curaçao"), (2022, "Palestine", "State of Palestine"),
                                    (2023, "Palestine", "State of Palestine"), (2024, "Curacao", "Curaçao")]:
            with self.subTest(year=year):
                data = json.loads((Path(__file__).resolve().parents[2] / f"public/data/trust-fund-contributors-{year}.json").read_text())
                row, = [c for c in data["contributors"] if printed in c["reported_names"]]
                self.assertEqual(row["name"], name)
                self.assertFalse(any(c["name"] == printed for c in data["contributors"]))


    def test_transfer_rows_are_adjustments_with_or_without_space(self) -> None:
        self.assertTrue(is_adjustment("From/(To)Trust Fund for Special Projects (LJA)"))
        self.assertTrue(is_adjustment("(To)/From Trust Fund for Partnerships (QGB)"))
        self.assertTrue(is_adjustment("Add/(Less): Other adjustments"))
        self.assertFalse(is_adjustment("The Pacific Community (SPC)"))
        self.assertEqual(canonical_counterparty("Foundation for the Global Compact /a"),
                         "Foundation for the Global Compact")
        self.assertEqual(canonical_counterparty("Internal From/(To) Trust Fund for Special Projects (LJA)"),
                         "Trust Fund for Special Projects (LJA)")

    def test_wrapped_and_joined_transfer_labels_restore_the_fund_title(self) -> None:
        names = {"DGA": "Trust Fund for Global and Regional Disarmament Activities",
                 "QGB": "Trust Fund for Partnerships"}
        self.assertEqual(merged_transfer_label("Activities (DGA)", names, "From/(To)"),
                         "From/(To) Trust Fund for Global and Regional Disarmament Activities (DGA)")
        self.assertEqual(
            merged_transfer_label("(To)/From Trust Fund for Partnerships (QGB) (To)/From Trust Fund for Statistical", names, "From/(To)"),
            "(To)/From Trust Fund for Partnerships (QGB)")
        # A donor that is not a fund keeps its printed name.
        self.assertEqual(merged_transfer_label("The Pacific Community (SPC)", names, "From/(To)"),
                         "The Pacific Community (SPC)")
        # The tail must be the end of the fund title.
        self.assertEqual(merged_transfer_label("Partners (DGA)", names, "From/(To)"), "Partners (DGA)")

    def test_spelling_variants_take_one_name(self) -> None:
        names = pd.Series(["Viet Nam", "Viet nam", "Viet Nam", "Japan"])
        self.assertEqual(merge_spelling_variants(names, pd.Series([1, 2, 3, 4])).tolist(),
                         ["Viet Nam", "Viet Nam", "Viet Nam", "Japan"])
        names = pd.Series(["Côte D'Ivoire", "Cote D'Ivoire", "Côte D'Ivoire"])
        self.assertEqual(set(merge_spelling_variants(names, pd.Series([1, 2, 3]))), {"Côte d'Ivoire"})
        # Review S3-08: Member States take the roster name; a trailing code or
        # acronym and a leading "The" do not make a second counterparty.
        names = pd.Series(["Iran", "Iran (Islamic Republic of)", "Democratic Republic of Congo",
                           "Czech Republic", "Republic of Congo", "Bolivia", "Micronesia"])
        self.assertEqual(merge_spelling_variants(names, pd.Series([1] * 7)).tolist(),
                         ["Iran (Islamic Republic of)", "Iran (Islamic Republic of)",
                          "Democratic Republic of the Congo", "Czechia", "Congo",
                          "Bolivia (Plurinational State of)", "Micronesia (Federated States of)"])
        for a, b in [("Central Emergency Response Fund (CER)", "Central Emergency Response Fund (CERF)"),
                     ("UN Peacebuilding Fund", "UN Peacebuilding Fund - PBF"),
                     ("The Tides Foundation", "Tides Foundation")]:
            self.assertEqual(name_key(a), name_key(b))
        self.assertNotEqual(name_key("National Port Authority - Peru"), name_key("National Port Authority - Haiti"))
        # Final review: accents, Center/Centre, "the", repeated codes and a
        # leading "Trust Fund" before a fund name are not a second counterparty.
        for a, b in [("Trust Fund for the United Nations Peace and Development (PDF)",
                      "Trust Fund for United Nations Peace and Development (PDF)"),
                     ("Trust Fund Central Emergency Response Fund (CER)", "Central Emergency Response Fund (CERF)"),
                     ("United Nations Fund for International Partnership (UNFIP) (QGA)",
                      "United Nations Fund for International Partnership (UNFIP)"),
                     ("International Trade Center - ITC", "International Trade Centre - ITC"),
                     ("International Development Research Center - IDRC", "International Development Research Centre"),
                     ("São Tomé and Príncipe", "Sao Tome and Principe")]:
            self.assertEqual(name_key(a), name_key(b), (a, b))
        # EPFL is a separate institution from the University of Lausanne.
        self.assertNotEqual(name_key("University of Lausanne - EPFL"), name_key("University of Lausanne"))
        self.assertEqual(canonical_counterparty("Education Above All"), "Education Above All Foundation")
        # An all-year universe gives one name in every year.
        universe = pd.Series(["World Bank - WB", "World Bank - WB", "World Bank - WB", "World Bank"])
        self.assertEqual(merge_spelling_variants(pd.Series(["World Bank"]), pd.Series([1]), universe).tolist(),
                         ["World Bank - WB"])

    def test_damaged_font_titles_have_reviewed_titles(self) -> None:
        self.assertIn("827 (1993)", REVIEWED_FUND_TITLES["IOA"])
        self.assertTrue(DAMAGED_TITLE.search("Established by Security Council Resolution UOT (NVVP)"))
        self.assertFalse(any(DAMAGED_TITLE.search(t) for t in REVIEWED_FUND_TITLES.values()))
        # The decoded damaged font gives the reviewed titles.
        self.assertEqual(printed_fund_title("Host Country Agreements - rken (Volume 1)"), REVIEWED_FUND_TITLES["HCB"])
        self.assertEqual(printed_fund_title(
            "Voluntary Trust Fund to Support the Activities of the International Tribunal Established by "
            "Security Council Resolution UOT (NVVP)"), REVIEWED_FUND_TITLES["IOA"])
        self.assertEqual(printed_fund_title(
            "Trust Fund to Support the Iraq Investigative Team pursuant to rkp`o OPTV (OMNT)"), REVIEWED_FUND_TITLES["IIT"])
        with self.assertRaises(ValueError):
            printed_fund_title("Trust Fund for rkp`o OXYZ`")

    def test_published_contributors_have_no_fund_rows_fragments_or_variants(self) -> None:
        import json
        import re
        root = Path(__file__).resolve().parents[2] / "public/data"
        legitimate_coded_donors = {"The Pacific Community (SPC)", "Corporacion de Desarrollo Productivo (CDP)"}
        every_year: dict[str, set[str]] = {}
        for year in range(2017, 2026):
            payload = json.loads((root / f"trust-fund-contributors-{year}.json").read_text())
            keys: dict[str, str] = {}
            for contributor in payload["contributors"]:
                every_year.setdefault(name_key(contributor["name"]), set()).add(contributor["name"])
                name = contributor["name"]
                voluntary = any(flow["type"] == "voluntary_contribution" for flow in contributor["flows"])
                if voluntary and re.search(r"\([A-Z0-9]{3}\)$", name):
                    self.assertIn(name, legitimate_coded_donors, (year, name))
                self.assertFalse(re.search(r"(?:\s/[a-z]|\s-|\bof|\bNorthern)$", name), (year, name))
                key = name_key(name)
                self.assertFalse(name.casefold().startswith("internal from/(to)"), (year, name))
                self.assertNotIn(key, keys, (year, name, keys.get(key)))
                keys[key] = name
            for adjustment in payload["adjustments"]:
                self.assertNotRegex(adjustment["label"], r"(?i)(?:from/\(to\)|\(to\)/from).*(?:from/\(to\)|\(to\)/from)")
        # Review S3-08: one name per counterparty in all years, so the
        # contributor sidebar (exact name match) shows one trend.
        self.assertEqual({k: v for k, v in every_year.items() if len(v) > 1}, {})
        loose: dict[str, set[str]] = {}
        for names in every_year.values():
            for name in names:
                text = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().casefold()
                text = re.sub(r"\bcentre\b", "center", text)
                loose.setdefault(re.sub(r"[^a-z0-9]+", "", text), set()).add(name)
        self.assertEqual({k: v for k, v in loose.items() if len(v) > 1}, {})
        # Decision C6: a reviewed alias source spelling is never published.
        from trust_fund_frontend_exports import COUNTERPARTY_ALIASES
        published = {name.casefold(): name for names in every_year.values() for name in names}
        self.assertEqual({k: published[k] for k, v in COUNTERPARTY_ALIASES.items()
                          if k in published and published[k] != v}, {})
        for merged in ("Pelindo I - Pt Pelabuhan Indonesia I Persero Indonesia", "Open Society Foundation",
                       "Government of Flanders", "African Export-Import Bank"):
            self.assertIn(name_key(merged), every_year)


    def test_un_system_organizations_take_one_name_in_every_year(self) -> None:
        # Review r6b (SEC6B-01): acronym-only names (2017-2022) and spelling
        # variants are one contributor; the printed names stay in reported_names.
        from trust_fund_frontend_exports import UN_SYSTEM_COUNTERPARTY_ALIASES
        root = Path(__file__).resolve().parents[2]
        flows = pd.read_csv(root / "data/trust-fund-schedules/stage2/counterparty-flows.csv",
                            usecols=["counterparty"], low_memory=False)
        printed = {re.sub(r"^(?:from/\(to\)|\(to\)/from)\s*", "", " ".join(str(v).split()), flags=re.I).casefold()
                   for v in flows["counterparty"].dropna()}
        # A reviewed alias names a spelling that the schedules print.
        self.assertEqual(sorted(set(UN_SYSTEM_COUNTERPARTY_ALIASES) - printed), [])
        targets = set(UN_SYSTEM_COUNTERPARTY_ALIASES.values())
        names: dict[str, dict[int, int]] = {}
        reported: dict[str, set[str]] = {}
        for year in range(2017, 2026):
            payload = json.loads((root / f"public/data/trust-fund-contributors-{year}.json").read_text())
            for contributor in payload["contributors"]:
                names.setdefault(contributor["name"], {})[year] = contributor["amount_usd"]
                reported.setdefault(contributor["name"], set()).update(contributor["reported_names"])
        for target in targets:
            acronym = re.search(r"([A-Z]+)$", target)[1]
            variants = {name for name in names
                        if re.search(rf"(?:^|[-(]\s*){acronym}\)?$", name.replace(" ", "").replace("UNWomen", "UNWOMEN"))}
            self.assertEqual(variants, {target}, acronym)
        unicef = names["United Nations Children's Fund - UNICEF"]
        self.assertEqual(unicef[2023], 8_100_759 + 1_666_827)
        self.assertIn(2017, unicef)
        self.assertIn("UNICEF", reported["United Nations Children's Fund - UNICEF"])
        self.assertEqual(names["World Food Programme - WFP"][2023], 3_518_120)
        self.assertEqual(names["Organisation Internationale de la Francophonie - OIF"][2025], 240_251)
        # Review r6b (SEC6B-02): wrapped transfer labels take their fund.
        self.assertEqual(names["Office of United Nations High Commissioner for Human Rights - OHCHR"][2024], 946_823)
        self.assertFalse([name for name in names if re.search(r"\b(?:for|the)$", name)])

    def test_unnamed_rows_stay_apart_by_fund(self) -> None:
        # Review r6b (SEC6B-05): blank-label rows of four funds are not one
        # contributor, and the inter-agency DXA row is not a Government row.
        root = Path(__file__).resolve().parents[2]
        payload = json.loads((root / "public/data/trust-fund-contributors-2022.json").read_text())
        unnamed = {c["name"]: c for c in payload["contributors"] if c["name"].startswith("Contributor not identified")}
        self.assertEqual({name: c["amount_usd"] for name, c in unnamed.items()}, {
            "Contributor not identified in source (fund CER)": 1_637_695,
            "Contributor not identified in source (fund DDN)": 110_000,
            "Contributor not identified in source (fund HCA)": 9_970,
            "Contributor not identified in source (fund DXA)": 3_834_998,
        })
        self.assertNotEqual(unnamed["Contributor not identified in source (fund DXA)"]["counterparty_group"], "Government")

    def test_partial_position_lines_show_the_sum_of_the_funds_that_print_them(self) -> None:
        """Decision C7 (T5): "N of M funds" with their sum, never a blank."""
        import json
        root = Path(__file__).resolve().parents[2] / "public/data"
        partial = 0
        for year in range(2017, 2026):
            payload = json.loads((root / f"budget-trust-funds-{year}.json").read_text())
            for node in payload["nodes"]:
                position = node.get("financialPosition")
                for metric in (position or {}).get("metrics", []):
                    if metric["amount"] is None and metric["fundsCovered"]:
                        partial += 1
                        self.assertLess(metric["fundsCovered"], position["fundCount"], (year, node["id"]))
                        self.assertIsInstance(metric.get("partialAmount"), int, (year, node["id"], metric["key"]))
                    else:
                        self.assertNotIn("partialAmount", metric, (year, node["id"], metric["key"]))
        self.assertGreater(partial, 0)

    def test_published_fund_labels_are_current(self) -> None:
        """A stale export kept damaged-font titles (2025 HCB printed "rken").
        Decision C7: each year shows the title printed in that year."""
        import json
        root = Path(__file__).resolve().parents[2]
        fund_years = pd.read_csv(root / "data/trust-fund-schedules/stage2/fund-years.csv")
        printed = {(int(r.calendar_year), r.fund_code): printed_fund_title(r.fund_name) for r in fund_years.itertuples()}
        renamed = 0
        for year in range(2017, 2026):
            payload = json.loads((root / f"public/data/budget-trust-funds-{year}.json").read_text())
            for node in payload["nodes"]:
                code = node["id"].rsplit(":fund:", 1)[-1] if ":fund:" in node["id"] else None
                self.assertFalse(DAMAGED_TITLE.search(node.get("label") or ""), (year, node["id"]))
                if (year, code) in printed:
                    self.assertEqual(node["label"], printed[(year, code)], (year, node["id"]))
                    renamed += node["label"] != printed[(2025, code)] if (2025, code) in printed else 0
        self.assertGreater(renamed, 0)


    def test_schedule_numbers_keep_trailing_zeros(self) -> None:
        stage = Path(__file__).resolve().parents[2] / "data/trust-fund-schedules/stage2"
        facts = read_stage2_csv(stage / "statement-facts.csv")
        hya = facts.loc[facts["calendar_year"].eq(2024) & facts["fund_code"].eq("HYA"), "schedule_number"]
        self.assertEqual(set(hya), {"4.10"})
        flows = read_stage2_csv(stage / "counterparty-flows.csv")
        self.assertTrue(flows["schedule_number"].map(lambda value: isinstance(value, str)).all())
        row = facts.loc[facts["calendar_year"].eq(2024) & facts["fund_code"].eq("HYA")].head(1)
        source = {"symbol": "2024 schedules", "source_pdf_url": "https://example.org/schedule.pdf"}
        reference, = row_references(row, source, 2024)
        self.assertTrue(reference["tableTitle"].startswith("Schedule 4.10 "))

    def test_published_trust_fund_citations_match_fund_schedule_numbers(self) -> None:
        root = Path(__file__).resolve().parents[2]
        fund_years = read_stage2_csv(root / "data/trust-fund-schedules/stage2/fund-years.csv")
        expected = {(int(r.calendar_year), r.fund_code): r.base_schedule_number
                    for r in fund_years.itertuples()}
        checked = 0
        for path in sorted((root / "public/data").glob("budget-trust-funds-*.json")):
            year = int(path.stem.rsplit("-", 1)[1])
            data = json.loads(path.read_text(encoding="utf-8"))
            for node in data["nodes"]:
                code = node["id"].rsplit(":fund:", 1)[-1] if ":fund:" in node["id"] else None
                base = expected.get((year, code))
                if base is None:
                    continue
                for source in node.get("supportingSources", []):
                    match = re.match(r"Schedule (\S+) ", source.get("tableTitle", ""))
                    if match:
                        number = match.group(1)
                        self.assertTrue(number == base or number.startswith(base + "."),
                                        f"{year} {code}: {number} vs {base}")
                        checked += 1
        self.assertGreater(checked, 1000)

if __name__ == "__main__":
    unittest.main()
