"""Shared Member State names and contributor statuses (review C-01, C-02, C-03, C-05, C-15, C-18, C-11, C-14)."""
import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
from utils import (MEMBER_STATE_NAMES, NON_MEMBER_GOVERNMENT_NAMES, NON_STATE_GOVERNMENT_NAMES,  # noqa: E402
                   canonical_member_state_name, member_state_name, un_country_name)

DATA = ROOT / "public/data"


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "python" / name)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module  # dataclasses resolve their module by name
    spec.loader.exec_module(module)
    return module


class MemberStateNameTests(unittest.TestCase):
    def test_source_spellings_resolve_to_roster_names(self):
        for spelling, name in [
            ("Bahamas (The)", "Bahamas"), ("Czech Republic", "Czechia"), ("Vietnam", "Viet Nam"),
            ("United Kingdom", "United Kingdom of Great Britain and Northern Ireland"),
            ("Iran, Islamic Republic of", "Iran (Islamic Republic of)"),
            ("Bolivia, Plurinational State of", "Bolivia (Plurinational State of)"),
            ("Micronesia, Federated States of", "Micronesia (Federated States of)"),
            ("Côte D’Ivoire", "Côte d'Ivoire"), ("Turkey", "Türkiye"),
            ("Congo (the Democratic Republic of the)", "Democratic Republic of the Congo"),
        ]:
            self.assertEqual(canonical_member_state_name(spelling), name)
        self.assertIsNone(member_state_name("Korea"))  # Ambiguous; OCHA's alias file decides.
        with self.assertRaises(ValueError):
            canonical_member_state_name("Kosovo")
        self.assertEqual(un_country_name("TUR"), "Türkiye")
        with self.assertRaises(ValueError):
            un_country_name("XXX")

    def test_every_member_state_file_uses_the_roster(self):
        for path in sorted(DATA.glob("regular-budget-contributors-*.json")) + sorted(DATA.glob("peacekeeping-contributors-*.json")):
            names = {row["name"] for row in json.loads(path.read_text())["contributors"]}
            self.assertEqual(names, set(MEMBER_STATE_NAMES), path.name)

    def test_peacekeeping_and_regular_budget_aliases_use_the_shared_map(self):
        pk = load("14-export_peacekeeping_contributors.py")
        for printed, name in [("Türkiyeb", "Türkiye"), ("Netherlands (Kingdom of the)c", "Netherlands"),
                              ("Netherlands (Kingdom of", "Netherlands"), ("Bahamas (The)", "Bahamas"),
                              ("Vietnam", "Viet Nam"), ("Bolivia a/", "Bolivia (Plurinational State of)")]:
            self.assertEqual(pk.canonical_country(printed), name)
        self.assertEqual(pk.canonical_country("Total"), "Total")


class ContributorStatusTests(unittest.TestCase):
    def test_statuses_follow_the_reviewed_lists(self):
        for path in sorted(DATA.glob("donors-*.json")):
            donors = json.loads(path.read_text())
            for name, donor in donors.items():
                where = f"{path.name} {name}"
                if donor["record_kind"] == "calculated_balance":
                    self.assertEqual(donor["status"], "balance", where)
                elif donor["categories"] != ["Government"]:
                    self.assertEqual(donor["status"], "organization", where)
                elif name in NON_STATE_GOVERNMENT_NAMES:
                    self.assertEqual(donor["status"], "other", where)
                elif member_state_name(name):
                    self.assertEqual(donor["status"], "member", where)
                elif donor["status"] == "nonmember":
                    self.assertIn(name, NON_MEMBER_GOVERNMENT_NAMES, where)
                else:
                    self.assertEqual(donor["status"], "observer", where)
            # C-01: Bolivia, Iran and Micronesia are Member States.
            for name in ("Bolivia (Plurinational State of)", "Iran (Islamic Republic of)", "Micronesia (Federated States of)"):
                if name in donors:
                    self.assertEqual(donors[name]["status"], "member", path.name)

    def test_unreviewed_government_name_fails(self):
        export = load("05-export_contributor_json.py")
        with self.assertRaises(ValueError):
            export.contributor_status("Atlantis", ["Government"], "reported_named", {})

    def test_gef_has_one_identity(self):
        for path in sorted(DATA.glob("donors-*.json")):
            self.assertNotIn("Global Environment Facility (thru UNDP or UNEP)", json.loads(path.read_text()), path.name)


class RevenueReconciliationTests(unittest.TestCase):
    def test_unitar_2023_government_rows_are_earmarked(self):
        # C-18: the financing-instrument file and the printed T2A say R03E.
        unitar = json.loads((DATA / "entity-revenue-2023.json").read_text())["UNITAR"]
        balance = next(row for row in unitar["by_donor"] if row["donor"] == "Unattributed")
        self.assertLess(abs(balance["total"]), 100_000)
        germany = next(row for row in unitar["by_donor"] if row["donor"] == "Germany")
        self.assertGreater(germany.get("Voluntary earmarked", 0), 19e6)

    def test_blank_source_cells_are_flagged_partial(self):
        # C-11: the four blank cells in the CEB revenue files.
        self.assertEqual(json.loads((DATA / "entity-revenue-2024.json").read_text())["UNRWA"]["partialControls"],
                         {"Voluntary earmarked": 1})
        self.assertEqual(json.loads((DATA / "donors-2019.json").read_text())["Unattributed"]["missingSourceCells"], {"UNDP": 1})
        self.assertIn("WFP", json.loads((DATA / "donors-2023.json").read_text())["Foundations (not itemized)"]["missingSourceCells"])
        self.assertIn("UNRWA", json.loads((DATA / "donors-2024.json").read_text())["Foundations"]["missingSourceCells"])
        trends = json.loads((DATA / "contributor-trends.json").read_text())
        self.assertEqual([row["year"] for row in trends["aggregates"]["all"] if row.get("partial")], [2024])

    def test_categories_outside_the_scheme_are_unavailable_not_zero(self):
        # C-14
        trends = json.loads((DATA / "contributor-trends.json").read_text())
        for key, rows in trends["aggregates"].items():
            if key.startswith("cat:"):
                for row in rows:
                    if row.get("available") is False:
                        self.assertIsNone(row["total"], (key, row["year"]))


if __name__ == "__main__":
    unittest.main()


class AccountingAmountTests(unittest.TestCase):
    def test_shared_parser(self):
        from utils import parse_accounting_amount
        self.assertEqual(parse_accounting_amount("(1,234)", dash="zero"), -1234)
        self.assertEqual(parse_accounting_amount("1,234.5", dash="zero"), 1234.5)
        self.assertEqual(parse_accounting_amount("-12", dash="unknown"), -12)
        self.assertEqual(parse_accounting_amount("–", dash="zero"), 0)
        self.assertIsNone(parse_accounting_amount("-", dash="unknown"))
        for bad in ("(12", "12a", ""):
            with self.assertRaises(ValueError):
                parse_accounting_amount(bad, dash="zero")
        with self.assertRaises(ValueError):
            parse_accounting_amount("1", dash="nil")
