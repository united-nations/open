"""Keep monetary selection and page citations tied to the same observations."""
import copy
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("budget_export", Path(__file__).with_name("12-export_budget_json.py"))
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)


class MetricCitationTests(unittest.TestCase):
    def test_a75_special_political_missions_are_one_budget_unit(self):
        """A/75/6 (Sect. 3)/Add.1 tables 4 and 5: clusters, UNAMA, UNAMI and the
        Regional Service Centre provision under "Special political missions"."""
        import json

        spm = 'section-3~special-political-missions'
        rsc = f'{spm}~provision-for-the-share-of-special-political-mission-1d9a3e8'
        # Section 3 before and after the grouping: (amount, sum of its budget units).
        for metric, year, unit_total, subtotals, rsc_amount, section_totals in (
            ('approved', 2020, 711781800, (56793100, 57453200, 360774600), 1424400, (773224100, 773224100)),
            ('proposed', 2021, 706772600, (57365300, 62188900, 347779400), 1511000, (769777700, 769777700)),
            ('expenditure', 2019, 706211700, None, 595500, (840851200, 840851100)),
        ):
            with self.subTest(metric=metric, year=year):
                payload = json.loads((exporter.OUT / f'budget-ppb-{metric}-{year}.json').read_text())
                nodes = {node['id']: node for node in payload['nodes']}
                children = {}
                for node in payload['nodes']:
                    children.setdefault(node['parentId'], []).append(node)
                unit = nodes[spm]
                self.assertEqual((unit['tier'], unit['parentId'], unit['amount']), ('budget_unit', 'section-3', unit_total))
                # The unit adds its rows, and each cluster its missions.
                self.assertEqual(sum(n['amount'] for n in children[spm]), unit_total)
                clusters = [nodes[f'{spm}~cluster-{n}'] for n in ('i', 'ii', 'iii')]
                for cluster in clusters:
                    self.assertEqual(sum(n['amount'] for n in children[cluster['id']]), cluster['amount'])
                self.assertEqual([len(children[c['id']]) for c in clusters], [11, 15, 11])
                self.assertEqual(nodes[rsc]['amount'], rsc_amount)
                self.assertEqual(nodes[rsc]['parentId'], spm)
                # No mission is left as a budget unit of Section 3.
                self.assertEqual([n['id'] for n in children['section-3'] if n.get('unitType') == 'programme'], [spm])
                missions = [n for n in payload['nodes'] if n['id'].startswith(spm + '~') and n.get('entity')]
                self.assertEqual(len(missions), 39)
                self.assertTrue(all(n['tier'] == 'detail' for n in missions))
                self.assertEqual((nodes['section-3']['amount'], sum(n['amount'] for n in children['section-3'])),
                                 section_totals)
                if subtotals:
                    source, = unit['metricSources'][metric]['regular_budget']
                    self.assertEqual((source['symbol'], source['rowLabel'], source['pdfPage']),
                                     ('A/75/6 (Sect. 3)/Add.1', 'Total', 28))
                    self.assertEqual([c['amount'] for c in clusters], list(subtotals))
                    source, = nodes[rsc]['metricSources'][metric]['regular_budget']
                    self.assertEqual((source['symbol'], source['pdfPage']), ('A/75/6 (Sect. 3)/Add.1', 32))

    def test_proposed_2027_printed_controls_feed_rollups_and_keep_source_discrepancies(self):
        import json

        payload = json.loads((exporter.OUT / 'budget-ppb-proposed-2027.json').read_text())
        nodes = {node['id']: node for node in payload['nodes']}
        for section, amount, page, subtotal, section_gap, programme_gap, part_control in (
            ('11', 11029000, 22, 7764000, 164100, -164100, (292205300, 12)),
            ('29E', 84903500, 25, 83618400, 180700, -181700, (357900800, 13)),
            ('30', 24088500, 18, 20815800, 347000, -347000, None),
        ):
            with self.subTest(section=section):
                section_node = nodes[f'section-{section}']
                part = nodes[section_node['parentId']]
                wrapper = nodes[f'section-{section}~section-wide-allocations']
                programme = nodes[f"{wrapper['id']}~programme-of-work"]
                for node in (section_node, wrapper):
                    self.assertEqual((node['basis'], node['amount']), ('printed', amount))
                    source, = node['metricSources']['proposed']['regular_budget']
                    self.assertEqual((source['symbol'], source['rowLabel'], source['pdfPage']),
                                     (f'A/81/6 (Sect. {section})', 'Subtotal, 1', page))
                part_source, = part['metricSources']['proposed']['regular_budget']
                if part_control:
                    total_amount, total_page = part_control
                    self.assertEqual(part_source['symbol'], 'A/81/6 (INTRODUCTION)')
                    self.assertEqual(part_source['pdfPage'], total_page)
                    self.assertEqual(part_source['operand']['amount'], total_amount)
                else:
                    self.assertEqual(
                        (part_source['symbol'], part_source['rowLabel'], part_source['pdfPage']),
                        (source['symbol'], source['rowLabel'], source['pdfPage']),
                    )
                self.assertEqual(programme['amount'], subtotal)
                for node, gap in ((wrapper, section_gap), (programme, programme_gap)):
                    breakdown = node['breakdowns']['regular_budget']
                    self.assertEqual(breakdown['outcome'], 'printed_source_discrepancy')
                    self.assertEqual(breakdown['difference'], gap)
                self.assertEqual(part['amount'], sum(node['amount'] for node in nodes.values()
                                                     if node['parentId'] == part['id']))
        root = nodes['whole']
        self.assertEqual(payload['meta']['total'], root['amount'])
        self.assertEqual(root['amount'], 3301971100)
        root_source, = root['metricSources']['proposed']['regular_budget']
        self.assertEqual((root_source['symbol'], root_source['pdfPage']), ('A/81/6 (INTRODUCTION)', 53))
        self.assertEqual(root['amount'], sum(node['amount'] for node in nodes.values()
                                             if node['parentId'] == 'whole'))

    def setUp(self):
        self.view = {"lens": {"edition": 2027}}
        self.node = {"kind": "entity", "values": {"regular_budget": {"sourceCitationIds": ["expense"]}}}
        self.financial = {"citations": [], "observations": []}
        for key, measure, year, value, page in [
            ("expense", "expenditure", 2025, 100, 3),
            ("approved", "approved", 2026, 200, 4),
            ("proposed", "proposed", 2027, 300, 5),
            ("wrong-year", "approved", 2024, 400, 6),
        ]:
            self.financial["citations"].append({
                "citationId": key, "tableId": "table", "row": 1,
                "symbol": "A_81_6", "pdfUrl": "https://example.test/report.pdf",
                "pdfPage": page, "rowLabel": "Entity",
                "headerPath": [str(year), measure],
            })
            self.financial["observations"].append({
                "observationId": key, "citationId": key,
                "lens": {"edition": 2027, "currency": "USD", "fundingSource": "regular_budget", "measure": measure, "dataYear": year},
                "money": {"amountExact": str(value)},
            })

    def test_target_column_citation_not_expenditure(self):
        value, references, _ = exporter.metric_value_resolver(self.financial, self.view)
        for measure, expected, page in [("approved", 200, 4), ("proposed", 300, 5)]:
            self.assertEqual(value(self.node, "regular_budget", measure), expected)
            refs = references(self.node, "regular_budget", measure)
            self.assertEqual(len(refs), 1)
            self.assertEqual(refs[0]["pdfPage"], page)
            self.assertIn(measure, refs[0]["columnHeader"])

    def test_ambiguous_observation_is_not_guessed(self):
        duplicate = copy.deepcopy(self.financial["observations"][1])
        duplicate["observationId"] = "duplicate"
        self.financial["observations"].append(duplicate)
        value, references, _ = exporter.metric_value_resolver(self.financial, self.view)
        self.assertIsNone(value(self.node, "regular_budget", "approved"))
        self.assertEqual(references(self.node, "regular_budget", "approved"), [])

    def test_same_source_row_is_counted_once(self):
        self.node["values"]["regular_budget"]["sourceCitationIds"] *= 2
        value, references, _ = exporter.metric_value_resolver(self.financial, self.view)
        self.assertEqual(value(self.node, "regular_budget", "approved"), 200)
        self.assertEqual(len(references(self.node, "regular_budget", "approved")), 1)

    def test_derived_sum_keeps_each_contributing_row(self):
        source = copy.deepcopy(self.financial["citations"][0])
        source.update(citationId="expense-second", row=2)
        target = copy.deepcopy(self.financial["citations"][1])
        target.update(citationId="approved-second", row=2, rowLabel="Second entity", pdfPage=None)
        observation = copy.deepcopy(self.financial["observations"][1])
        observation.update(observationId="approved-second", citationId="approved-second", money={"amountExact": "75"})
        self.financial["citations"].extend([source, target])
        self.financial["observations"].append(observation)
        self.node["values"]["regular_budget"]["sourceCitationIds"].append("expense-second")
        value, references, _ = exporter.metric_value_resolver(self.financial, self.view)
        self.assertEqual(value(self.node, "regular_budget", "approved"), 275)
        refs = references(self.node, "regular_budget", "approved")
        self.assertEqual(len(refs), 2)
        self.assertEqual(refs[1]["pdfPage"], None)
        self.assertNotIn("#page", refs[1]["url"])
        self.assertTrue(all("calculated total" in ref["label"] for ref in refs))

    def test_annual_projection_drops_legacy_and_other_metric_sources(self):
        payload = {"meta": {"edition": 2027, "metrics": {"approved": {"dataYear": 2026}}}, "nodes": [{
            "id": "whole", "parentId": None, "tier": "whole", "amount": 100,
            "source": {"url": "expense"}, "sources": {"regular_budget": {"url": "expense"}},
            "metricValues": {"approved": {"regular_budget": 200, "other_assessed": 8}},
            "metricSources": {"approved": {"regular_budget": [{"url": "approved"}], "other_assessed": [{"url": "other"}]}, "proposed": {"regular_budget": [{"url": "proposed"}]}},
        }]}
        result = exporter.annual_metric_payload(payload, "approved")
        node = result["nodes"][0]
        self.assertEqual(node["amount"], 200)
        self.assertNotIn("source", node)
        self.assertNotIn("sources", node)
        self.assertEqual(node["metricSources"], {"approved": {"regular_budget": [{"url": "approved"}]}})

    def test_rollups_keep_all_supporting_pages_without_changing_values(self):
        nodes = [
            {"id": "whole", "parentId": None, "metricValues": {"proposed": {"regular_budget": 300}}},
            {"id": "section", "parentId": "whole", "metricValues": {"proposed": {"regular_budget": 300}}},
        ]
        for name, value, page in [("first", 100, 4), ("second", 200, 9)]:
            nodes.append({
                "id": name, "parentId": "section",
                "metricValues": {"proposed": {"regular_budget": value}},
                "metricSources": {"proposed": {"regular_budget": [{
                    "url": f"https://example.test/report.pdf#page={page}",
                    "pdfPage": page, "rowLabel": name, "columnHeader": "2027 Proposed",
                }]}},
            })
        before = copy.deepcopy([node["metricValues"] for node in nodes])
        exporter.inherit_metric_sources(nodes)
        self.assertEqual(before, [node["metricValues"] for node in nodes])
        for node in nodes[:2]:
            refs = node["metricSources"]["proposed"]["regular_budget"]
            self.assertEqual([ref["pdfPage"] for ref in refs], [4, 9])
            self.assertTrue(all("calculated total" in ref["label"] for ref in refs))

    def test_printed_control_does_not_inherit_unrelated_child_pages(self):
        direct = [{"url": "https://example.test/control.pdf#page=1"}]
        nodes = [{"id": "parent", "parentId": None,
                  "metricValues": {"approved": {"regular_budget": 10}},
                  "metricSources": {"approved": {"regular_budget": direct}}},
                 {"id": "child", "parentId": "parent",
                  "metricValues": {"approved": {"regular_budget": 20}},
                  "metricSources": {"approved": {"regular_budget": [{"url": "child"}]}}}]
        exporter.inherit_metric_sources(nodes)
        self.assertEqual(nodes[0]["metricSources"]["approved"]["regular_budget"], direct)

    def test_unpublished_metric_never_inherits_another_measure(self):
        nodes = [{"id": "parent", "parentId": None, "metricValues": {"proposed": {}}},
                 {"id": "child", "parentId": "parent", "metricValues": {"approved": {"regular_budget": 0}},
                  "metricSources": {"approved": {"regular_budget": [{"url": "approved"}]}}}]
        exporter.inherit_metric_sources(nodes)
        self.assertNotIn("metricSources", nodes[0])

    def test_zero_expenditure_rollup_retains_negative_and_positive_inputs(self):
        nodes = [{"id": "parent", "parentId": None, "metricValues": {"expenditure": {"regular_budget": 0}}}]
        for name, value in [("credit", -10), ("expense", 10)]:
            nodes.append({"id": name, "parentId": "parent", "metricValues": {"expenditure": {"regular_budget": value}},
                          "metricSources": {"expenditure": {"regular_budget": [{"url": name, "rowLabel": name, "columnHeader": "Expenditure"}]}}})
        exporter.inherit_metric_sources(nodes)
        refs = nodes[0]["metricSources"]["expenditure"]["regular_budget"]
        self.assertEqual([ref["url"] for ref in refs], ["credit", "expense"])
        self.assertEqual(nodes[0]["metricValues"]["expenditure"]["regular_budget"], 0)

    def test_pdf_precision_survives_frontend_projection(self):
        source = self.financial["citations"][0]
        source.update(pagePrecision="row", pageLocatedBy="financial_row_unique")
        result = exporter.citation_source(source)
        self.assertEqual(result["pdfPageScope"], "row")
        self.assertEqual(result["pageLocatedBy"], "financial_row_unique")
        source.pop("pagePrecision")
        self.assertEqual(exporter.citation_source(source)["pdfPageScope"], "table")


class PdfPageIndexTests(unittest.TestCase):
    """A missing page index fails loudly unless the step is switched off."""

    def setUp(self):
        import json
        import tempfile

        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.saved = exporter.PROGRAMME_BUDGET_DATA, exporter.SRC
        exporter.PROGRAMME_BUDGET_DATA = root / "programme-budget-data"
        exporter.SRC = root / "release"
        (exporter.SRC / "financial").mkdir(parents=True)
        (exporter.SRC / "financial" / "2027.json").write_text(json.dumps({"citations": []}))

    def tearDown(self):
        exporter.PROGRAMME_BUDGET_DATA, exporter.SRC = self.saved
        self.tmp.cleanup()

    def view(self):
        return {"citations": [{"citationId": "c1", "pdfPage": None}]}

    def test_missing_index_names_the_file_and_the_producer_command(self):
        with self.assertRaises(FileNotFoundError) as caught:
            exporter.apply_pdf_page_index(self.view(), 2027)
        message = str(caught.exception)
        self.assertIn("ppb2027/extracted/financial_pages.json", message)
        self.assertIn("python -m pipeline.extract.financial_pages --edition 2027", message)
        self.assertIn("--no-pdf-page-index", message)

    def test_switched_off_index_keeps_citations_without_pages(self):
        view = self.view()
        self.assertEqual(exporter.apply_pdf_page_index(view, 2027, required=False), (0, 1))
        self.assertIsNone(view["citations"][0]["pdfPage"])

    def test_present_index_fills_pages(self):
        import json

        sidecar = exporter.pdf_page_index_path(2027)
        sidecar.parent.mkdir(parents=True)
        sidecar.write_text(json.dumps({
            "edition": 2027,
            "inputSha256": exporter.sha256(exporter.SRC / "financial" / "2027.json"),
            "citations": {"c1": {"pdfPage": 7, "pagePrecision": "row"}},
        }))
        view = self.view()
        self.assertEqual(exporter.apply_pdf_page_index(view, 2027), (1, 1))
        self.assertEqual(view["citations"][0]["pdfPage"], 7)


if __name__ == "__main__":
    unittest.main()
