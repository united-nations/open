"""The overview -> budget-unit crosswalk covers every overview entity."""
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "public" / "data"
SCRIPT = ROOT / "python" / "32-build_secretariat_ppb_crosswalk.py"


def load_script():
    spec = spec_from_file_location("secretariat_ppb_crosswalk", SCRIPT)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class SecretariatPpbCrosswalkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.script = load_script()
        cls.committed = json.loads((DATA / "secretariat-ppb-crosswalk.json").read_text())

    def test_committed_file_is_current(self):
        self.assertEqual(self.committed, self.script.build(), "Run python/32-build_secretariat_ppb_crosswalk.py")

    def test_every_overview_entity_has_an_entry(self):
        years = self.committed["years"]
        self.assertIn("2024", years)
        for path in sorted(DATA.glob("secretariat-overview-*.json")):
            year = path.stem.rsplit("-", 1)[1]
            if not (DATA / f"budget-ppb-expenditure-{year}.json").exists():
                continue
            codes = {entity["code"] for entity in json.loads(path.read_text())["entities"]}
            entries = years[year]["entities"]
            self.assertEqual(sorted(codes - entries.keys()), [], f"{year}: entities without a crosswalk entry")
            self.assertEqual(sorted(entries.keys() - codes), [], f"{year}: entries for entities not in the overview")

    def test_units_exist_and_one_to_one_units_are_unique(self):
        reasons = self.committed["meta"]["reasons"]
        for year, block in self.committed["years"].items():
            nodes = json.loads((DATA / block["ppbFile"]).read_text())["nodes"]
            units = {node["id"]: node for node in nodes if node["tier"] == "budget_unit"}
            seen = set()
            for code, entry in block["entities"].items():
                if entry["match"] == "none":
                    self.assertIn(entry["reason"], reasons, f"{year} {code}")
                    continue
                self.assertIn(entry["unit"], units, f"{year} {code}")
                self.assertEqual(entry["unit"].split("~")[0], f"section-{entry['section']}")
                if entry["match"] == "unit":
                    self.assertNotIn(entry["unit"], seen, f"{year} {code}: unit matched twice")
                    seen.add(entry["unit"])

    def test_unmapped_entity_stops_the_build(self):
        original = self.script.NO_UNIT.pop("OTHER")
        try:
            with self.assertRaises(SystemExit) as raised:
                self.script.build_year(2024)
            self.assertIn("OTHER", str(raised.exception))
        finally:
            self.script.NO_UNIT["OTHER"] = original

    def test_unresolved_manual_target_stops_the_build(self):
        original = self.script.MANUAL_UNITS["BOA"]
        self.script.MANUAL_UNITS["BOA"] = ("No such unit", None)
        try:
            with self.assertRaises(SystemExit) as raised:
                self.script.build_year(2024)
            self.assertIn("does not resolve", str(raised.exception))
        finally:
            self.script.MANUAL_UNITS["BOA"] = original

    def test_no_unit_entry_with_a_unit_stops_the_build(self):
        original = self.script.NO_UNIT["UNAOC"]
        self.script.NO_UNIT["UNAOC"] = ("no-unit", None)
        try:
            with self.assertRaises(SystemExit) as raised:
                self.script.build_year(2024)
            self.assertIn("UNAOC", str(raised.exception))
        finally:
            self.script.NO_UNIT["UNAOC"] = original

    def test_known_matches_2024(self):
        entities = self.committed["years"]["2024"]["entities"]
        self.assertEqual(entities["UNEP"], {"match": "unit", "unit": "section-14~section-wide-allocations", "section": "14", "basis": "acronym"})
        self.assertEqual(entities["OCHA"]["unit"], "section-27~office-for-the-coordination-of-humanitarian-affairs")
        self.assertEqual(entities["UNAMA"]["match"], "shared")
        self.assertEqual(entities["MINUSCA"], {"match": "none", "reason": "peacekeeping"})
        self.assertEqual(entities["DCO"]["unit"], "section-1~resident-coordinator-system")
        self.assertEqual(entities["UNAOC"]["unit"], "section-1~united-nations-alliance-of-civilizations")
        self.assertEqual(self.committed["years"]["2023"]["entities"]["UNAOC"], {"match": "none", "reason": "no-unit"})


if __name__ == "__main__":
    unittest.main()
