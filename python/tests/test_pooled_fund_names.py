"""Pooled-fund names use the shared UN names (review C-21, C-23, C-25, C-27)."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
from utils import UN_COUNTRY_NAMES_BY_ISO3, canonical_country_name  # noqa: E402

DATA = ROOT / "public/data"
# Source labels for areas above country level; not countries.
NON_COUNTRY_LABELS = {"Global and Interregional", "Global", "Unidentified", "Eastern Africa", "Southern Africa",
                      "Western Africa", "Venezuela Regional Refugee and Migration Crisis"}


def funds(path):
    data = json.loads(path.read_text())["funds"]
    return data.values() if isinstance(data, dict) else data


class PooledFundNameTests(unittest.TestCase):
    def test_country_names_are_un_names(self):
        names = set(UN_COUNTRY_NAMES_BY_ISO3.values())
        for path in sorted(DATA.glob("pooled-funds-20*.json")) + sorted(DATA.glob("ocha-funds-20*.json")):
            for fund in funds(path):
                for country in fund["countries"]:
                    self.assertIn(country["name"], names | NON_COUNTRY_LABELS, path.name)

    def test_iso_style_and_ocha_spellings_resolve(self):
        for source, name in [("Niger (the)", "Niger"), ("Sudan (the)", "Sudan"), ("Republic of the Sudan", "Sudan"),
                             ("Tanzania, United Republic of", "United Republic of Tanzania"),
                             ("Palestine, State of", "State of Palestine"), ("Turkey", "Türkiye"),
                             ("occupied Palestinian territory", "State of Palestine")]:
            self.assertEqual(canonical_country_name(source), name)

    def test_ocha_member_state_contributors_link(self):
        aliases = json.loads((ROOT / "data/ocha/identity-aliases.json").read_text())
        reviewed = set(aliases["reviewedNonMemberStateNames"])
        for path in sorted(DATA.glob("ocha-funds-20*.json")):
            year = int(path.stem.rsplit("-", 1)[1])
            donors = set(json.loads((DATA / f"donors-{year}.json").read_text()))
            for fund in funds(path):
                for row in fund["contributors"]:
                    if row["sourceType"] == "Member State" and row["name"] not in reviewed:
                        canonical = row["portalName"]
                        if canonical is None:
                            # Only a state without CEB revenue that year may stay unlinked.
                            self.assertNotIn(row["name"], donors, (path.name, row["name"]))
        self.assertTrue(any(row["name"] == "Korea" and row["portalName"] == "Republic of Korea"
                            for path in DATA.glob("ocha-funds-20*.json") for fund in funds(path) for row in fund["contributors"]))


if __name__ == "__main__":
    unittest.main()
