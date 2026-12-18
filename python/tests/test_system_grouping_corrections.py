import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

# The reviewed placements. A change to the corrections file or to the
# exported groupings fails here and needs a new review.
EXPECTED = {
    "IRMCT": ("Other Entities", "Other"),
    "UNAIDS": ("Other Entities", "Other"),
    "UNCCD": ("Other Entities", "Other"),
    "UNFCCC": ("Related Organizations", "Other"),
    "UNITAID": ("Other Entities", "Specialized Agencies"),
}


class SystemGroupingCorrectionsTest(unittest.TestCase):
    def test_corrections_are_the_reviewed_set(self):
        payload = json.loads(
            (ROOT / "data/system-grouping-corrections.json").read_text(encoding="utf-8")
        )
        found = {
            row["entity"]: (row["derived"], row["corrected"])
            for row in payload["corrections"]
        }
        self.assertEqual(found, EXPECTED)
        for row in payload["corrections"]:
            self.assertTrue(row["citation"].strip(), row["entity"])

    def test_exported_entities_use_the_corrections(self):
        entities = json.loads(
            (ROOT / "public/data/entities.json").read_text(encoding="utf-8")
        )
        groupings = {row["entity"]: row["system_grouping"] for row in entities}
        for entity, (_, corrected) in EXPECTED.items():
            self.assertEqual(groupings[entity], corrected, entity)

    def test_other_is_a_taxonomy_grouping(self):
        taxonomy = json.loads(
            (ROOT / "data/organization-taxonomies.json").read_text(encoding="utf-8")
        )
        keys = {row["key"] for row in taxonomy["system_groupings"]}
        self.assertIn("Other", keys)


if __name__ == "__main__":
    unittest.main()
