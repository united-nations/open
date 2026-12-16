"""CEB figures must equal the latest printed report or be a reviewed difference (C-16/C-17)."""
import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import ceb_printed_controls as controls  # noqa: E402


def copy_data(target: Path):
    for path in (ROOT / "public/data").glob("entity-*-20*.json"):
        if path.name.startswith(("entity-revenue-", "entity-spending-")):
            shutil.copy(path, target / path.name)


class PrintedControlTests(unittest.TestCase):
    def test_published_data_has_no_unreviewed_difference(self):
        self.assertGreater(len(controls.check()), 0)

    def test_unlisted_difference_fails(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            copy_data(data)
            path = data / "entity-spending-2011.json"
            rows = json.loads(path.read_text())
            unops = next(row for row in rows if row["entity"] == "UNOPS")
            unops["amount"] = 76042471.0  # The raw value before the reviewed correction.
            path.write_text(json.dumps(rows))
            with self.assertRaisesRegex(ValueError, "1 unlisted differences"):
                controls.check(data)

    def test_resolved_difference_must_leave_the_list(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp)
            copy_data(data)
            path = data / "entity-revenue-2016.json"
            revenue = json.loads(path.read_text())
            revenue["IFAD"]["by_type"]["Other"] = 7444000.0
            path.write_text(json.dumps(revenue))
            with self.assertRaisesRegex(ValueError, "no longer differ"):
                controls.check(data)

    def test_reviewed_corrections_are_cited_and_applied(self):
        corrections = json.loads((ROOT / "data/ceb/reviewed-source-corrections.json").read_text())["corrections"]
        applied = {item["id"] for item in json.loads((ROOT / "public/data/ceb-source.json").read_text())["reviewedCorrections"]}
        for item in corrections:
            self.assertRegex(item["source"], r"A/\d\d/\d+")
            self.assertIn(item["id"], applied)


if __name__ == "__main__":
    unittest.main()
