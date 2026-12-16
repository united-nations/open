"""Programme budget: footnote markers, split funding rows, stage notes, reviewed corrections."""
import copy
import importlib.util
import json
import os
import re
import sys
import unittest
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))

import budget_source_exceptions as exceptions  # noqa: E402

spec = importlib.util.spec_from_file_location("export_budget_json", ROOT / "python" / "12-export_budget_json.py")
EXPORTER = importlib.util.module_from_spec(spec)
spec.loader.exec_module(EXPORTER)

DATA = ROOT / "public" / "data"
# The DOCX files of the producer checkout (programme-budget-data). Set
# PROGRAMME_BUDGET_DATA to check the reviewed footnote markers against them.
PRODUCER = Path(os.environ.get("PROGRAMME_BUDGET_DATA", ROOT.parent / "programme-budget-data"))
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


def load(name):
    return json.loads((DATA / f"budget-ppb-{name}.json").read_text())


def value(fs, amount):
    return {"total": {"money": {"amountExact": str(amount)}, "basis": "printed"}} if amount is not None \
        else {"total": {"money": None, "basis": "not_published"}}


def node(tree_id, parent, label, rb=None, xb=None, code="7"):
    return {
        "treeNodeId": tree_id, "parentTreeNodeId": parent, "label": label, "kind": "subprogramme",
        "code": code, "chartTier": "detail", "chartRole": "source_detail", "entityRelationshipIds": [],
        "values": {"regular_budget": value("rb", rb), "extrabudgetary": value("xb", xb),
                   "other_assessed": value("oa", None), "total_all_sources": value("all", None)},
    }


class FootnoteMarkerTest(unittest.TestCase):
    def test_rules_strip_only_the_last_letter(self):
        for rule in exceptions.FOOTNOTE_MARKERS["rules"]:
            self.assertRegex(rule["marker"], r"^[a-z]$")
            self.assertTrue(rule["printedLabel"].endswith(rule["marker"]), rule)
            self.assertTrue(rule["cells"], rule)
            self.assertTrue(rule["symbol"].startswith(f"A/{rule['edition'] - 1946}/6"), rule)

    @unittest.skipUnless((PRODUCER / "data/downloads").is_dir(),
                         f"no producer DOCX files at {PRODUCER}/data/downloads")
    def test_each_marker_is_a_printed_superscript(self):
        for rule in exceptions.FOOTNOTE_MARKERS["rules"]:
            path = PRODUCER / "data/downloads" / f"ppb{rule['edition']}" / rule["docxFile"]
            tables = list(ET.fromstring(zipfile.ZipFile(path).read("word/document.xml")).iter(W + "tbl"))
            for cell in rule["cells"]:
                tc = tables[cell["table"]].findall(W + "tr")[cell["row"]].findall(W + "tc")[cell["column"]]
                runs = []
                for run in tc.iter(W + "r"):
                    text = "".join(t.text or "" for t in run.iter(W + "t"))
                    align = run.find(f"{W}rPr/{W}vertAlign")
                    if text.strip():
                        runs.append((text, align is not None and align.get(W + "val") == "superscript"))
                with self.subTest(rule=rule["printedLabel"], cell=cell):
                    # The numeral can stand in a cell of its own ("13." | "Support ...a").
                    self.assertIn(re.sub(r"\s+", "", "".join(t for t, _ in runs)),
                                  {re.sub(r"\s+", "", label) for label in
                                   (rule["printedLabel"], re.sub(r"^\S+\.\s+", "", rule["printedLabel"]))})
                    self.assertEqual(runs[-1], (rule["marker"], True))

    def test_published_labels_carry_no_reviewed_marker(self):
        printed = {rule["printedLabel"] for rule in exceptions.FOOTNOTE_MARKERS["rules"]}
        without_numeral = {re.sub(r"^[A-Z0-9]+\. ", "", label) for label in printed}
        for path in sorted(DATA.glob("budget-ppb-*.json")):
            for item in json.loads(path.read_text())["nodes"]:
                self.assertNotIn(item["label"], without_numeral, f"{path.name}: {item['id']}")

    def test_ids_are_stable_across_years(self):
        ids = "section-33~section-special-purpose-allocations~alteration-upgrades-and-major-maintenance-programmes~unog"
        for name in ("expenditure-2021", "expenditure-2022", "expenditure-2025", "approved-2026", "proposed-2027"):
            with self.subTest(name=name):
                self.assertIn(ids, {n["id"] for n in load(name)["nodes"]})

    def test_unreviewed_marker_stops_the_export(self):
        view = {"nodes": [node("p", None, "Parent", 1, None, code=None),
                          node("a", "p", "7. Statistics", 10, None),
                          node("b", "p", "7. Statisticsa", None, 5)]}
        with self.assertRaises(ValueError):
            exceptions.merge_split_funding_rows(view, 2099, set())

    def test_stale_rule_stops_the_export(self):
        saved = set(exceptions.APPLIED_FOOTNOTE_RULES)
        try:
            exceptions.APPLIED_FOOTNOTE_RULES.clear()
            with self.assertRaises(ValueError):
                exceptions.assert_footnote_rules_applied({2022})
        finally:
            exceptions.APPLIED_FOOTNOTE_RULES.update(saved)


class SplitFundingRowTest(unittest.TestCase):
    def view(self):
        return {"nodes": [
            node("p", None, "Programme of work", 1, None, code="C"),
            node("rb", "p", "7. Subregional activities for development", 14013000, None),
            node("xb", "p", "7. Subregional activities for developmenta", None, 736000),
            node("rb-a", "rb", "(a) North Africa", 2648000, None, code="a"),
            node("xb-a", "xb", "(a) North Africa", None, 48300, code="a"),
        ]}

    def test_join_keeps_both_streams_and_one_child(self):
        view = self.view()
        for item in view["nodes"]:
            if item["label"].endswith("developmenta"):
                item["label"] = item["label"][:-1]
        merged = exceptions.merge_split_funding_rows(view, 2099, {"xb"})
        self.assertEqual(merged[:1], ["rb"])
        by_id = {n["treeNodeId"]: n for n in view["nodes"]}
        self.assertEqual(sorted(by_id), ["p", "rb", "rb-a"])
        for tree_id, rb, xb in (("rb", "14013000", "736000"), ("rb-a", "2648000", "48300")):
            values = by_id[tree_id]["values"]
            self.assertEqual(values["regular_budget"]["total"]["money"]["amountExact"], rb)
            self.assertEqual(values["extrabudgetary"]["total"]["money"]["amountExact"], xb)

    def test_both_streams_printed_stops_the_export(self):
        view = self.view()
        view["nodes"][2]["values"]["regular_budget"] = value("rb", 1)
        view["nodes"][2]["label"] = view["nodes"][1]["label"]
        with self.assertRaises(ValueError):
            exceptions.merge_split_funding_rows(view, 2099, {"xb"})

    def test_published_units_are_one_node(self):
        for name, node_id, rb, xb in (
            ("expenditure-2020", "section-18~economic-commission-for-africa~programme-of-work~subregional-activities-for-development", 14013000, 736000),
            ("expenditure-2024", "section-27~office-for-the-coordination-of-humanitarian-affairs~programme-of-work~coordination-of-humanitarian-action-and-emergency-response", 5624500, 274903400),
            ("expenditure-2023", "section-3~department-of-political-and-peacebuilding-affairs~programme-of-work~peacebuilding-support-office", 3449900, 3631800),
            ("expenditure-2024", "section-27~office-for-the-coordination-of-humanitarian-affairs~executive-direction-and-management", 6798200, 3529600),
        ):
            with self.subTest(name=name, node=node_id):
                nodes = {n["id"]: n for n in load(name)["nodes"]}
                self.assertEqual(nodes[node_id]["values"], {"regular_budget": rb, "extrabudgetary": xb})
                self.assertNotIn(node_id + "a", nodes)
                self.assertNotIn(node_id + "b", nodes)
        nodes = load("expenditure-2020")["nodes"]
        eca = "section-18~economic-commission-for-africa~programme-of-work~subregional-activities-for-development"
        self.assertEqual(len([n for n in nodes if n["parentId"] == eca]), 5)


class StageNoteTest(unittest.TestCase):
    def test_stage_files_name_their_stage(self):
        for path in sorted(DATA.glob("budget-ppb-approved-*.json")) + sorted(DATA.glob("budget-ppb-proposed-*.json")):
            stage = path.name.split("-")[2]
            for item in json.loads(path.read_text())["nodes"]:
                note = item.get("note") or ""
                self.assertNotIn("expenditure total", note, f"{path.name}: {item['id']}")
                self.assertNotIn("treated as expenditure", note, f"{path.name}: {item['id']}")
                if "total is source-linked" in note:
                    self.assertIn(f"The {stage} total", note)

    def test_unknown_expenditure_wording_stops_the_export(self):
        self.assertEqual(EXPORTER.stage_note("The expenditure total is source-linked; x.", "approved"),
                         "The approved total is source-linked; x.")
        with self.assertRaises(ValueError):
            EXPORTER.stage_note("Some other expenditure note.", "proposed")


class MajorConstructionProposedTest(unittest.TestCase):
    MCP = "section-33~section-special-purpose-allocations~major-construction-projects"

    def test_not_published_not_zero(self):
        for year in range(2022, 2028):
            with self.subTest(year=year):
                data = load(f"proposed-{year}")
                rows = [n for n in data["nodes"] if n["id"] == self.MCP or n["id"].startswith(self.MCP + "~")]
                self.assertTrue(rows)
                for row in rows:
                    self.assertTrue(row["notPublished"], row["id"])
                    self.assertEqual(row["values"], {})
                    self.assertNotIn("printedNil", row)
                self.assertIn("not part of the proposed amount", rows[0]["basisNote"]["text"])
                root = next(n for n in data["nodes"] if n["parentId"] is None)
                self.assertEqual(data["meta"]["total"], root["amount"])

    def test_approved_keeps_its_values(self):
        nodes = {n["id"]: n for n in load("approved-2026")["nodes"]}
        self.assertEqual(nodes[self.MCP]["values"], {"regular_budget": 121122400})
        self.assertNotIn("notPublished", nodes[self.MCP])


class PageCorrectionTest(unittest.TestCase):
    def test_rows_link_to_their_page(self):
        for name, node_id, symbol, page in (
            ("expenditure-2025", "section-30", "A/81/6 (INTRODUCTION)", 14),
            ("expenditure-2025", "section-26", "A/81/6 (INTRODUCTION)", 13),
            ("approved-2026", "part-XIII", "A/81/6 (INTRODUCTION)", 14),
            ("proposed-2027", "section-35", "A/81/6 (INTRODUCTION)", 14),
            ("approved-2026", "section-1~office-of-administration-of-justice", "A/81/6 (Sect. 1)", 115),
            ("proposed-2027", "section-1~united-nations-alliance-of-civilizations", "A/81/6 (Sect. 1)", 184),
        ):
            with self.subTest(name=name, node=node_id):
                item = next(n for n in load(name)["nodes"] if n["id"] == node_id)
                pages = {ref["pdfPage"] for refs in item["metricSources"].values()
                         for rows in refs.values() for ref in rows if ref["symbol"] == symbol}
                self.assertEqual(pages, {page})


class ValueCorrectionTest(unittest.TestCase):
    UNIT = "section-8~international-impartial-and-independent-mechanism-to-b7d0815"

    def test_iiim_programme_of_work(self):
        nodes = {n["id"]: n for n in load("expenditure-2024")["nodes"]}
        row = nodes[self.UNIT + "~programme-of-work"]
        self.assertEqual(row["values"]["extrabudgetary"], 6582700)
        ref, = row["metricSources"]["expenditure"]["extrabudgetary"]
        self.assertEqual(ref["operand"]["amount"], 6582700)
        self.assertEqual(ref["reviewedCorrection"]["printed"], "6 582.27")
        breakdown = nodes[self.UNIT]["breakdowns"]["extrabudgetary"]
        self.assertEqual((breakdown["difference"], breakdown["outcome"]), (0, "exact"))

    def test_changed_source_stops_the_export(self):
        correction = exceptions.VALUE_CORRECTIONS[0]
        financial = {"observations": [{
            "observationId": correction["sourceCellId"], "rawText": "6 582.7",
            "money": {"amountExact": "6582700"}, "lens": {"fundingSource": "extrabudgetary"},
        }]}
        payload = {"meta": {"year": correction["year"]}, "nodes": []}
        with self.assertRaises(ValueError):
            exceptions.apply_reviewed_value_corrections(payload, correction["metric"], copy.deepcopy(financial))


if __name__ == "__main__":
    unittest.main()
