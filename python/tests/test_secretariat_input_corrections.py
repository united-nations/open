"""The Secretariat overview inputs stay as compiled; the reviewed corrections are applied strictly."""
import copy
import csv
import importlib.util
import io
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
import secretariat_input_corrections as corrections  # noqa: E402

# The annual-report compilation as compiled: 2019-2023 equal ARWO_2019-2024.xlsx
# (Data_Raw_19-24), 2024 and 2025 are the step-10 extracts of ARWO_2019-2025.xlsx.
COMPILED = "fcc0acf"


def document() -> dict:
    return json.loads((ROOT / corrections.CORRECTIONS).read_text(encoding="utf-8"))


def sources() -> dict[str, str]:
    return {p.as_posix(): (ROOT / p).read_text(encoding="utf-8") for p in corrections.source_paths()}


def first(doc: dict, action: str = "update", group: str | None = None) -> dict:
    return next(r for r in doc["corrections"] if r["action"] == action and (group is None or r["group"] == group))


def row_text(record: dict) -> dict:
    return {**record["match"], **record["expected"]}


def replace_row(text: str, old: dict, new: dict | None, duplicate: bool = False) -> str:
    table = list(csv.reader(io.StringIO(text)))
    header = table[0]
    out = [header]
    for row in table[1:]:
        if dict(zip(header, row)) == old:
            if new is not None:
                out.append([new[k] for k in header])
            if duplicate:
                out.append(row)
        else:
            out.append(row)
    quoting = csv.QUOTE_ALL if text.startswith('"') else csv.QUOTE_MINIMAL
    buffer = io.StringIO()
    csv.writer(buffer, quoting=quoting, lineterminator="\n").writerows(out)
    rendered = buffer.getvalue()
    return rendered if text.endswith("\n") else rendered[:-1]


class InputCorrectionTests(unittest.TestCase):
    def test_inputs_are_the_compilation_as_compiled(self):
        for path in corrections.source_paths():
            try:
                compiled = subprocess.check_output(["git", "show", f"{COMPILED}:{path.as_posix()}"], cwd=ROOT, text=True)
            except subprocess.CalledProcessError:
                self.skipTest("history not available")
            self.assertEqual((ROOT / path).read_text(encoding="utf-8"), compiled, path)

    def test_every_record_is_cited_grouped_and_applied(self):
        doc = document()
        # Owner decision 2026-12-18: only clear errors are applied; the other
        # records stay as checks of the compiled values (groups "*-not-applied").
        disabled = doc["disabledGroups"]
        self.assertTrue(disabled and all(g.endswith("-not-applied") for g in disabled))
        self.assertEqual(len(doc["corrections"]), 554)
        _, applied = corrections.apply(doc, sources())
        self.assertEqual(sum(applied.values()), 60)
        self.assertEqual({g: v["records"] for g, v in doc["groups"].items() if g not in disabled}, dict(applied))
        for record in doc["corrections"]:
            self.assertTrue(record["reason"], record["id"])
            self.assertTrue(all(c["document"] and c["page"] for c in record["citations"]), record["id"])

    def test_rebuilt_overview_is_byte_identical(self):
        """Rebuild the overview from the compiled inputs and the corrections; compare every file."""
        spec = importlib.util.spec_from_file_location("export_secretariat_json_rebuild",
                                                      ROOT / "python/11-export_secretariat_json.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        with tempfile.TemporaryDirectory() as tmp:
            module.OUT = Path(tmp)
            module.export()
            built = sorted(Path(tmp).glob("secretariat-overview-*.json"))
            published = sorted((ROOT / "public/data").glob("secretariat-overview-*.json"))
            self.assertEqual([p.name for p in built], [p.name for p in published])
            for new, old in zip(built, published):
                self.assertEqual(new.read_bytes(), old.read_bytes(), old.name)

    def test_changed_source_value_fails(self):
        doc, texts = document(), sources()
        record = first(doc)
        old = row_text(record)
        changed = {**old, "AMOUNT": old["AMOUNT"] + "1"} if "AMOUNT" not in record["match"] else {**old, "PART_DESCRIPTION": "x"}
        texts[record["file"]] = replace_row(texts[record["file"]], old, changed)
        with self.assertRaisesRegex(ValueError, "differs from the expected compiled values"):
            corrections.apply(doc, texts)

    def test_missing_source_row_fails(self):
        doc, texts = document(), sources()
        record = first(doc)
        texts[record["file"]] = replace_row(texts[record["file"]], row_text(record), None)
        with self.assertRaisesRegex(ValueError, "no row of .* matches"):
            corrections.apply(doc, texts)

    def test_ambiguous_match_fails(self):
        doc, texts = document(), sources()
        record = first(doc)
        old = row_text(record)
        texts[record["file"]] = replace_row(texts[record["file"]], old, old, duplicate=True)
        with self.assertRaisesRegex(ValueError, "2 rows of .* match"):
            corrections.apply(doc, texts)

    def test_second_record_for_one_row_fails(self):
        doc = document()
        extra = copy.deepcopy(first(doc))
        extra["id"] = "SEC-9999"
        doc["corrections"].append(extra)
        with self.assertRaisesRegex(ValueError, "has another correction"):
            corrections.apply(doc, sources())

    def test_record_for_another_file_fails(self):
        doc = document()
        extra = copy.deepcopy(first(doc))
        extra["id"], extra["file"] = "SEC-9999", "data/un-secretariat-expenses-2030.csv"
        doc["corrections"].append(extra)
        with self.assertRaisesRegex(ValueError, "not inputs"):
            corrections.apply(doc, sources())

    def test_disabled_group_keeps_the_compiled_values(self):
        doc, texts = document(), sources()
        doc["disabledGroups"] = [*doc["disabledGroups"], "itc-chf-rate"]
        corrected, applied = corrections.apply(doc, texts)
        self.assertNotIn("itc-chf-rate", applied)
        self.assertEqual(sum(applied.values()), 53)
        compiled = {k: list(csv.DictReader(io.StringIO(v))) for k, v in texts.items()}
        rows = {k: list(csv.DictReader(io.StringIO(v))) for k, v in corrected.items()}
        itc = lambda table: sorted(r["AMOUNT"] for t in table.values() for r in t
                                   if r["ENTITY"] == "ITC" and r["SOURCE_TYPE"] == "Voluntary")
        self.assertEqual(itc(rows), itc(compiled))
        doc["disabledGroups"] = ["no-such-group"]
        with self.assertRaisesRegex(ValueError, "Unknown disabled groups"):
            corrections.apply(doc, texts)

    def test_record_without_citation_fails(self):
        doc = document()
        first(doc)["citations"] = []
        with self.assertRaisesRegex(ValueError, "citation"):
            corrections.apply(doc, sources())


if __name__ == "__main__":
    unittest.main()
