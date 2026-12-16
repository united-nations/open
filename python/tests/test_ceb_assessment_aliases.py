"""CEB assessment aliases must not keep mis-decoded names (review C-28)."""
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
from utils import repair_mojibake  # noqa: E402


class AssessmentAliasTests(unittest.TestCase):
    def test_repair_mojibake(self):
        self.assertEqual(repair_mojibake("CÃ´te d'Ivoire"), "Côte d'Ivoire")
        self.assertEqual(repair_mojibake("TÃ¼rkiye"), "Türkiye")
        self.assertEqual(repair_mojibake("CuraÃ§ao"), "Curaçao")
        self.assertEqual(repair_mojibake("Türkiye"), "Türkiye")
        self.assertEqual(repair_mojibake("Ãland"), "Ãland")  # No clean round trip: unchanged.

    def test_published_aliases_have_no_mojibake(self):
        for path in sorted((ROOT / "public/data").glob("ceb-assessments-*.json")):
            for contributor in json.loads(path.read_text(encoding="utf-8"))["contributors"]:
                for name in [contributor["name"], *contributor["aliases"]]:
                    with self.subTest(file=path.name, name=name):
                        self.assertEqual(repair_mojibake(name), name)


if __name__ == "__main__":
    unittest.main()
