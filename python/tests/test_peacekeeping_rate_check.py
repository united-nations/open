"""Per-row rate check of the peacekeeping circulars (review C-04, DECISIONS C1)."""
import importlib.util
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
spec = importlib.util.spec_from_file_location("pk_export", ROOT / "python/14-export_peacekeeping_contributors.py")
pk = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = pk
spec.loader.exec_module(pk)


def row(symbol, name, pair, section="A", kind="assessment", page=8):
    return {"symbol": symbol, "section": section, "kind": kind, "scale_year": 2023,
            "pdf_page": page, "name": name, "pair": pair}


class PeacekeepingRateCheckTests(unittest.TestCase):
    PAIRS = {"Türkiye": (0.845, 0.169), "Turkmenistan": (0.034, 0.0068)}

    def rows(self, swapped):
        rows = [row(f"ST/ADM/SER.B/{n}", name, pair) for n in (1, 2, 3) for name, pair in self.PAIRS.items()]
        if swapped:
            rows += [row("ST/ADM/SER.B/1064", "Türkiye", self.PAIRS["Turkmenistan"], "C", page=18),
                     row("ST/ADM/SER.B/1064", "Turkmenistan", self.PAIRS["Türkiye"], "C", page=18)]
        return rows

    def test_swapped_rows_fail_and_correct_rows_pass(self):
        pk.check_row_rates(self.rows(swapped=False))
        with self.assertRaisesRegex(ValueError, "2 rows carry another Member State's rates"):
            pk.check_row_rates(self.rows(swapped=True))

    def test_shared_scale_rate_with_another_level_still_fails(self):
        # Togo/Tonga print the same scale rate, but different peacekeeping rates.
        rows = [row(f"S/{n}", "Tonga", (0.001, 0.0002)) for n in range(3)]
        rows.append(row("S/9", "Tonga", (0.001, 0.0001), "B", page=13))
        with self.assertRaises(ValueError):
            pk.check_row_rates(rows)

    def test_reviewed_corrections_cover_the_published_rows(self):
        corrections = json.loads((ROOT / "data/peacekeeping-source-corrections.json").read_text())["corrections"]
        self.assertEqual(len(corrections), 18)
        data = json.loads((ROOT / "public/data/peacekeeping-contributors-2023.json").read_text())
        self.assertEqual(len(data["meta"]["verification"]["source_corrections"]), 18)
        self.assertTrue(data["meta"]["verification"]["row_rates_match_member_state"])
        by_name = {c["name"]: c for c in data["contributors"]}
        # Rates identify the rows (ST/ADM/SER.B/1058 pp.13, 18; 1064 p.18).
        self.assertEqual(by_name["Turkmenistan"]["net_assessment"], 409_209)
        self.assertEqual(by_name["Türkiye"]["net_assessment"], 10_204_218)
        # Corrections move rows between states; the cycle total is unchanged.
        self.assertEqual(sum(c["net_assessment"] for c in data["contributors"]), data["meta"]["total_net_assessment"])
        self.assertEqual(data["meta"]["total_net_assessment"], 6_068_875_190)


if __name__ == "__main__":
    unittest.main()
