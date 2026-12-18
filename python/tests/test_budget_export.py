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
        resolve, references, _ = EXPORTER.metric_value_resolver(
            financial, {"lens": {"edition": 2020}}
        )
        self.assertIsNone(resolve(node, "regular_budget", "approved"))
        self.assertEqual(references(node, "regular_budget", "approved"), [])

    def test_sum_derivation_still_adds_cited_rows(self):
        financial, node = financial_fixture("sum")
        resolve, _, _ = EXPORTER.metric_value_resolver(
            financial, {"lens": {"edition": 2020}}
        )
        self.assertEqual(resolve(node, "regular_budget", "approved"), 2000)


class RecostingBasisTest(unittest.TestCase):
    """B-08: one recosting basis per edition; the other basis gives no value."""

    def fixture(self, measures):
        financial = {"citations": [{"citationId": "c1", "tableId": "t1", "row": 1}], "observations": [], "derivations": []}
        for index, (measure, amount) in enumerate(measures):
            financial["observations"].append({
                "observationId": f"o{index}", "citationId": "c1",
                "lens": {"edition": 2021, "currency": "USD", "fundingSource": "regular_budget",
                         "measure": measure, "dataYear": 2021},
                "money": {"amountExact": str(amount)},
            })
        node = {"kind": "entity", "values": {"regular_budget": {"sourceCitationIds": ["c1"]}}}
        return financial, node

    def test_edition_basis_is_chosen(self):
        financial, node = self.fixture([("estimate_before_recosting", 100), ("estimate_after_recosting", 103)])
        resolve, _, other = EXPORTER.metric_value_resolver(financial, {"lens": {"edition": 2021}})
        self.assertEqual(resolve(node, "regular_budget", "proposed"), 103)
        self.assertEqual(other, set())

    def test_row_with_only_other_basis_has_no_value(self):
        financial, node = self.fixture([("estimate_before_recosting", 100)])
        resolve, _, other = EXPORTER.metric_value_resolver(financial, {"lens": {"edition": 2021}})
        self.assertIsNone(resolve(node, "regular_budget", "proposed"))
        self.assertEqual(other, {(("t1", 1), "regular_budget")})

    def test_every_edition_has_one_basis(self):
        for edition in EXPORTER.PPB_EDITIONS:
            self.assertIn(EXPORTER.PROPOSED_RECOSTING_BASIS[edition], EXPORTER.RECOSTING_MEASURES)

    def test_2027_is_not_labelled_before_recosting(self):
        """A/81/6 (Introduction), paras 14 (g) and 16 (b): no recosting from 2027."""
        import json
        for year in range(2022, 2028):
            meta = json.loads((ROOT / f"public/data/budget-ppb-proposed-{year}.json").read_text())["meta"]
            with self.subTest(year=year):
                if year < 2027:
                    self.assertEqual(meta["basis"]["recosting"], "estimate_before_recosting")
                    self.assertIn("before recosting", meta["scopeLabel"])
                else:
                    self.assertEqual(meta["basis"]["recosting"], "no_recosting")
                    self.assertEqual(meta["scopeLabel"], "Proposed regular budget")
                    self.assertNotIn("recosting", meta["scopeLabel"] + meta["scopeWarning"].replace("not recosted", ""))


class NodeIdTest(unittest.TestCase):
    """B-01: ids do not depend on truncation or on row order."""

    def test_labels_sharing_sixty_characters_get_different_ids(self):
        prefix = "Office of the Special Envoy of the Secretary-General for the "
        first = EXPORTER.slug(prefix + "implementation of Security Council resolution 1559 (2004)")
        second = EXPORTER.slug(prefix + "Horn of Africa")
        self.assertNotEqual(first, second)
        self.assertLessEqual(len(first), EXPORTER.SLUG_LIMIT)
        self.assertLessEqual(len(second), EXPORTER.SLUG_LIMIT)

    def test_short_slug_is_unchanged(self):
        self.assertEqual(EXPORTER.slug("Programme of work"), "programme-of-work")

    def test_repeated_id_under_one_parent_raises(self):
        used = set()
        EXPORTER.stable_id("section-3", "Programme of work", used)
        with self.assertRaises(ValueError):
            EXPORTER.stable_id("section-3", "Programme of work", used)
        self.assertEqual(
            EXPORTER.stable_id("section-4", "Programme of work", used),
            "section-4~programme-of-work",
        )


class PruneUnpricedNodesTest(unittest.TestCase):
    """B-04: an RB-only stage keeps no node without a value."""

    def payload(self):
        def node(node_id, parent, values, tier="detail"):
            return {"id": node_id, "parentId": parent, "tier": tier,
                    "label": node_id, "values": values}
        return {
            "meta": {"measure": "approved", "label": "fixture"},
            "nodes": [
                node("whole", None, {"regular_budget": 10}, "whole"),
                node("unit", "whole", {"regular_budget": 10}, "budget_unit"),
                node("unit~priced", "unit", {"regular_budget": 10}),
                node("unit~printed-zero", "unit", {"regular_budget": 0}),
                node("unit~xb-only", "unit", {}),
                node("unit~xb-only~child", "unit~xb-only", {}),
                node("unit~empty-wrapper", "unit", {}),
                node("unit~empty-wrapper~priced", "unit~empty-wrapper", {"regular_budget": 1}),
            ],
        }

    def test_prunes_empty_branches_and_lists_them(self):
        payload = self.payload()
        EXPORTER.prune_unpriced_nodes(payload)
        kept = [node["id"] for node in payload["nodes"]]
        self.assertNotIn("unit~xb-only", kept)
        self.assertNotIn("unit~xb-only~child", kept)
        self.assertIn("unit~printed-zero", kept)
        self.assertIn("unit~empty-wrapper", kept)
        self.assertEqual(
            [item["id"] for item in payload["meta"]["prunedNodes"]],
            ["unit~xb-only", "unit~xb-only~child"],
        )
        self.assertEqual(payload["meta"]["metricCoverage"]["budgetUnits"], 1)

    def test_refuses_expenditure(self):
        payload = self.payload()
        payload["meta"]["measure"] = "expenditure"
        with self.assertRaises(AssertionError):
            EXPORTER.prune_unpriced_nodes(payload)


class CheckTreeTest(unittest.TestCase):
    """B-05: approved and proposed files fail on an unflagged parent/child gap."""

    def payload(self, outcome):
        def node(node_id, parent, amount, breakdown=None):
            entry = {"id": node_id, "parentId": parent, "label": node_id, "tier": "detail",
                     "amount": amount, "values": {"regular_budget": amount}}
            if breakdown:
                entry["breakdowns"] = {"regular_budget": breakdown}
            return entry
        return {
            "meta": {"stream": "ppb", "measure": "approved", "total": 100_000,
                     "fundingSources": ["regular_budget"]},
            "nodes": [
                node("whole", None, 100_000, {"childAmount": 90_000, "difference": 10_000, "outcome": outcome}),
                node("whole~a", "whole", 90_000),
            ],
        }

    def test_unflagged_gap_fails(self):
        with self.assertRaises(AssertionError):
            EXPORTER.check_tree(self.payload("unreconciled_difference"), "fixture")

    def test_flagged_gap_passes(self):
        EXPORTER.check_tree(self.payload("printed_source_discrepancy"), "fixture")


class SupersedePkoPayloadTest(unittest.TestCase):
    """B-15: a later cycle supersedes; the same cycle twice raises."""

    def payload(self, cycle, total):
        return {"meta": {"cycle": cycle, "total": total}}

    def test_later_cycle_supersedes_and_is_logged(self):
        payloads = {}
        EXPORTER.supersede_pko_payload(payloads, "approved-2024", self.payload(2024, 10))
        EXPORTER.supersede_pko_payload(payloads, "approved-2024", self.payload(2025, 12))
        self.assertEqual(payloads["approved-2024"]["meta"]["supersedes"], [{"cycle": 2024, "total": 10}])

    def test_same_cycle_raises(self):
        payloads = {}
        EXPORTER.supersede_pko_payload(payloads, "approved-2024", self.payload(2025, 10))
        with self.assertRaises(ValueError):
            EXPORTER.supersede_pko_payload(payloads, "approved-2024", self.payload(2025, 12))


class ReleaseVerdictTest(unittest.TestCase):
    """The release verdict is carried into meta.source; fail needs a reviewed exception."""

    def financial(self, verdict):
        return {"edition": 2025, "verificationRuns": [{
            "verdict": verdict, "artifactKind": "unverified_snapshot",
            "verificationRunId": "run", "gitHead": "abc",
        }]}

    def test_verdict_is_recorded(self):
        source = EXPORTER.release_source(self.financial("pass"))
        self.assertEqual(source["verification"]["verdict"], "pass")
        self.assertEqual(source["verification"]["producerGitHead"], "abc")
        self.assertIn("manifestSha256", source)

    def test_fail_without_reviewed_exception_raises(self):
        saved = dict(EXPORTER.REVIEWED_RELEASE_VERDICTS)
        EXPORTER.REVIEWED_RELEASE_VERDICTS.clear()
        try:
            with self.assertRaises(AssertionError):
                EXPORTER.release_source(self.financial("fail"))
        finally:
            EXPORTER.REVIEWED_RELEASE_VERDICTS.update(saved)


class IntroductionControlTest(unittest.TestCase):
    """Owner decision B2 (c): the Introduction total with a signed not-itemized child.

    Other reviewed expenditure differences keep their controlDifference record.
    """

    def test_section_shows_the_introduction_total(self):
        import json
        controls = json.loads((ROOT / "data/ppb-introduction-expenditure-controls.json").read_text())["years"]
        import budget_source_exceptions as exceptions
        for year, sections in exceptions.INTRODUCTION_ITEMIZED.items():
            data = json.loads((ROOT / f"public/data/budget-ppb-expenditure-{year}.json").read_text())
            nodes = {n["id"]: n for n in data["nodes"]}
            for code in sections:
                with self.subTest(year=year, section=code):
                    section = nodes[f"section-{code}"]
                    suffix = ("not-itemized-in-the-section-document" if code != "8"
                              else exceptions.SECTION8_NOT_ITEMIZED[("expenditure", year)][0])
                    child = nodes[f"section-{code}~{suffix}"]
                    printed = controls[str(year)]["sections"][code]
                    self.assertEqual(section["values"]["regular_budget"], printed)
                    self.assertEqual(child["amount"], controls[str(year)]["reviewedDifferences"][code])
                    self.assertNotIn("controlDifference", section)
                    operands = [s["operand"]["amount"] for s in child["metricSources"]["expenditure"]["regular_budget"]]
                    self.assertEqual(sum(operands), child["amount"])
                    # Printed thousands may not add up exactly (rounding tolerance).
                    units = sum(n["values"].get("regular_budget", 0) for n in data["nodes"]
                                if n["parentId"] == section["id"])
                    self.assertLessEqual(abs(units - printed), exceptions.ROUNDING_TOLERANCE)

    def test_other_differences_keep_their_record(self):
        import json
        data = json.loads((ROOT / "public/data/budget-ppb-expenditure-2024.json").read_text())
        section = next(n for n in data["nodes"] if n["id"] == "section-5")
        self.assertEqual(section["controlDifference"]["difference"], 28200)
        self.assertIn("A/80/6 (Introduction)", section["note"])

    def test_new_difference_raises(self):
        import json
        import budget_source_exceptions as exceptions
        data = json.loads((ROOT / "public/data/budget-ppb-expenditure-2025.json").read_text())
        section = next(n for n in data["nodes"] if n["id"] == "section-1")
        section["values"]["regular_budget"] += 5000
        with self.assertRaises(ValueError):
            exceptions.disclose_introduction_expenditure_differences(data)


class OmittedIsTrueTest(unittest.TestCase):
    """meta.omitted never names a node that the file publishes, unless it says where it is included."""

    def test_published_files(self):
        import json
        files = sorted((ROOT / "public/data").glob("budget-ppb-*.json"))
        self.assertTrue(files)
        for path in files:
            data = json.loads(path.read_text())
            nodes = {n["id"]: n for n in data["nodes"]}
            for item in data["meta"].get("omitted", []):
                label = item["label"].casefold()
                self.assertIn("parentId", item, path.name)
                parent = nodes.get(item["parentId"])
                if parent and label in parent["label"].casefold():
                    self.assertEqual(item.get("includedIn"), parent["id"], f"{path.name}: {item['label']}")
                for node in data["nodes"]:
                    if node["parentId"] != item["parentId"]:
                        continue
                    self.assertNotEqual(node["label"].casefold(), label, f"{path.name}: {item['label']}")
                    if label in node["label"].casefold():
                        self.assertEqual(item.get("includedIn"), node["id"], f"{path.name}: {item['label']}")
                        self.assertIn("no separate expenditure", item["reason"])
                if item.get("includedIn"):
                    self.assertIn(item["includedIn"], nodes)

    def test_combined_row_is_named(self):
        item = {"kind": "entity", "code": None, "parentId": "s8", "label": "Court A",
                "values": {}, "reason": "The source release has no expenditure amount for this entity."}
        nodes = [{"id": "s8~ab", "parentId": "s8", "label": "Court A and Court B (combined expenditure)"}]
        EXPORTER.reconcile_omissions([item], nodes, 2027)
        self.assertEqual(item["includedIn"], "s8~ab")
        self.assertIn("no separate expenditure", item["reason"])

    def test_child_of_combined_row_is_named(self):
        item = {"kind": "entity", "code": None, "parentId": "s8~ab", "label": "Court B",
                "values": {}, "reason": ""}
        nodes = [{"id": "s8~ab", "parentId": "s8", "label": "Court A and Court B (combined expenditure)"}]
        EXPORTER.reconcile_omissions([item], nodes, 2027)
        self.assertEqual(item["includedIn"], "s8~ab")

    def test_same_label_published_raises(self):
        item = {"kind": "entity", "code": None, "parentId": "s8", "label": "Court A", "values": {}, "reason": ""}
        with self.assertRaises(AssertionError):
            EXPORTER.reconcile_omissions([item], [{"id": "x", "parentId": "s8", "label": "Court A"}], 2027)



class PeacekeepingItemLabelTest(unittest.TestCase):
    """PKO-09: one label per cost item across missions and years."""

    def test_printed_variants_map_to_one_label(self):
        for printed in ("National Professional Officers", "National Professional staff"):
            self.assertEqual(EXPORTER.pko_item_label(printed), "National Professional Officer")
        self.assertEqual(
            EXPORTER.pko_item_label("National General Service"), "National General Service staff"
        )
        self.assertEqual(
            EXPORTER.pko_item_label("Other supplies, services, and equipment"),
            "Other supplies, services and equipment",
        )
        self.assertEqual(EXPORTER.pko_item_label("Air operations"), "Air operations")

    def test_unmapped_variant_fails(self):
        payload = {"nodes": [
            {"tier": "item", "label": "Military observers"},
            {"tier": "item", "label": "Military observer"},
        ]}
        with self.assertRaises(ValueError):
            EXPORTER.check_pko_item_labels({"x": payload})

    def test_published_files_have_one_label_per_item(self):
        import json
        payloads = {
            path.name: json.loads(path.read_text())
            for path in (ROOT / "public" / "data").glob("budget-pko-*.json")
        }
        self.assertTrue(payloads)
        EXPORTER.check_pko_item_labels(payloads)
        labels = {
            node["label"]
            for payload in payloads.values()
            for node in payload["nodes"]
            if node["tier"] == "item"
        }
        self.assertFalse(labels & set(EXPORTER.PKO_ITEM_LABELS))


if __name__ == "__main__":
    unittest.main()


class ReaderLabelsTest(unittest.TestCase):
    """Labels that a reader can follow across years (data review round 6)."""

    def load(self, name):
        import json
        return json.loads((ROOT / f"public/data/budget-ppb-{name}.json").read_text())

    def test_section8_courts_row_is_named_and_followable(self):
        import budget_source_exceptions as exceptions
        courts = "section-8~extraordinary-chambers-in-the-courts-of-cambodia-and-efd2f77"
        two = self.load("expenditure-2025")
        label_2025 = next(n["label"] for n in two["nodes"] if n["id"] == courts)
        for (metric, year), (suffix, label, _, symbol, page) in exceptions.SECTION8_NOT_ITEMIZED.items():
            with self.subTest(metric=metric, year=year):
                data = self.load(f"{metric}-{year}")
                node, = [n for n in data["nodes"] if n["id"] == f"section-8~{suffix}"]
                self.assertEqual((node["parentId"], node["label"]), ("section-8", label))
                self.assertEqual((node["basisNote"]["symbol"], node["basisNote"]["pdfPage"]), (symbol, page))
                self.assertNotIn("$", node["basisNote"]["text"])
                self.assertFalse(any("not-itemized" in n["id"] for n in data["nodes"] if n["parentId"] == "section-8"))
                # Three courts only for 2021-2023 expenditure. The A/76/6
                # footnote names three but is about 2022 resources; 2020
                # cites A/RES/74/263, which funds the two other courts.
                three = (metric == "expenditure" and 2021 <= year <= 2023)
                if (metric, year) == ("expenditure", 2020):
                    self.assertEqual((symbol, page), ("A/RES/74/263", 2))
                    self.assertIn("resolution 74/263", node["basisNote"]["text"])
                self.assertEqual(label == exceptions.SECTION8_THREE_COURTS, three)
                if label == exceptions.SECTION8_TWO_COURTS:
                    self.assertEqual((node["id"], node["label"]), (courts, label_2025))

    def test_ppb_files_use_the_site_short_names(self):
        import glob
        import json
        from domain_taxonomies import load_secretariat_taxonomies
        short_names = load_secretariat_taxonomies()["entity_short_names"]
        shown = set()
        for path in sorted(glob.glob(str(ROOT / "public/data/budget-ppb-*.json"))):
            acronyms = {n["entity"]["acronym"] for n in json.loads(Path(path).read_text())["nodes"]
                        if n.get("entity") and n["entity"].get("acronym")}
            with self.subTest(path=Path(path).name):
                self.assertFalse(acronyms & set(short_names), "an old form is shown")
            shown |= acronyms
        for short in ("OSRSG-CAAC", "OSRSG-SVC", "OSRSG-VAC", "OVRA", "OSESG-Syria",
                      "United Nations Ethics Office", "Committee on Contributions",
                      "United Nations Youth Office"):
            self.assertIn(short, shown)

    def test_un_women_acronym_in_every_ppb_file(self):
        import glob
        import json
        import budget_source_exceptions as exceptions
        for path in sorted(glob.glob(str(ROOT / "public/data/budget-ppb-*.json"))):
            acronyms = {n["entity"]["acronym"] for n in json.loads(Path(path).read_text())["nodes"]
                        if n.get("entity") and n["entity"]["id"] == exceptions.UN_WOMEN_ENTITY}
            with self.subTest(path=Path(path).name):
                self.assertEqual(acronyms, {"UN Women"})

    def test_no_pipeline_notes(self):
        import glob
        import json
        for path in glob.glob(str(ROOT / "public/data/budget-ppb-*.json")):
            text = json.dumps([n.get("note") for n in json.loads(Path(path).read_text())["nodes"]])
            for phrase in ("rollup", "explicit section control", "no historical expenditure is inferred"):
                self.assertNotIn(phrase, text, path)
