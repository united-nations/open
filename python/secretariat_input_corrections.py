"""Apply the reviewed corrections of the Secretariat overview input rows (strict).

The input CSVs (``data/un-secretariat-expenses.csv`` for 2019-2023 and the
annual extracts ``data/un-secretariat-expenses-{year}.csv``) keep the
annual-report compilation as compiled. Every change of an input row is a record
in ``data/secretariat-expenses-reviewed-corrections.json``, with the compiled
values it expects, the corrected values, its citations and its reason. Every
reader of the inputs gets the corrected text from this module, never the files
directly.

The build fails if a record's row is missing, if its match finds more than one
row, if a compiled value differs from the expected one, if two records change
one row, if a record is not used, or if a group is unknown. Records of a group
in ``disabledGroups`` are checked but not applied.

``python python/secretariat_input_corrections.py`` checks the records and
prints a summary per group.
"""
from __future__ import annotations

import csv
import functools
import hashlib
import io
import json
from collections import Counter
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
CORRECTIONS = Path("data/secretariat-expenses-reviewed-corrections.json")
BASELINE = Path("data/un-secretariat-expenses.csv")
ACTIONS = {"update", "delete", "insert"}


def source_paths(root: Path = ROOT) -> list[Path]:
    """The input CSVs, relative to the repository root."""
    annual = sorted(p.relative_to(root) for p in (root / "data").glob("un-secretariat-expenses-*.csv"))
    return [BASELINE, *annual]


def _render(rows: list[list[str]], quoting: int, final_newline: bool) -> str:
    buffer = io.StringIO()
    csv.writer(buffer, quoting=quoting, lineterminator="\n").writerows(rows)
    text = buffer.getvalue()
    return text if final_newline else text[:-1]


def _quoting(path: Path, text: str, rows: list[list[str]]) -> int:
    """The CSV quoting of the source file; the output keeps it."""
    for quoting in (csv.QUOTE_ALL, csv.QUOTE_MINIMAL):
        if _render(rows, quoting, text.endswith("\n")) == text:
            return quoting
    raise ValueError(f"{path}: the source text cannot be written again unchanged")


def _find(path: Path, rows: list[dict], match: dict, expected: dict, record: str) -> int:
    columns = list(rows[0]) if rows else []
    if sorted([*match, *expected]) != sorted(columns):
        raise ValueError(f"{record}: match and expected must name every column of {path} once")
    hits = [i for i, row in enumerate(rows) if all(row[k] == v for k, v in match.items())]
    if not hits:
        raise ValueError(f"{record}: no row of {path} matches {match}")
    if len(hits) > 1:
        raise ValueError(f"{record}: {len(hits)} rows of {path} match {match}")
    row = rows[hits[0]]
    differ = {k: (row[k], v) for k, v in expected.items() if row[k] != v}
    if differ:
        raise ValueError(f"{record}: row {hits[0] + 2} of {path} differs from the expected compiled values "
                         f"(found, expected): {differ}")
    return hits[0]


def apply(document: dict, sources: dict[str, str]) -> tuple[dict[str, str], Counter]:
    """Return the corrected text per input path and the applied records per group."""
    groups = set(document["groups"])
    disabled = set(document["disabledGroups"])
    if disabled - groups:
        raise ValueError(f"Unknown disabled groups: {sorted(disabled - groups)}")
    records = document["corrections"]
    ids = [r["id"] for r in records]
    if len(ids) != len(set(ids)):
        raise ValueError("Duplicate correction ids")
    unknown_files = {r["file"] for r in records} - set(sources)
    if unknown_files:
        raise ValueError(f"Corrections for files that are not inputs: {sorted(unknown_files)}")
    used: set[str] = set()
    applied: Counter = Counter()
    output = {}
    for name, text in sources.items():
        path = Path(name)
        table = list(csv.reader(io.StringIO(text)))
        quoting = _quoting(path, text, table)
        header, body = table[0], table[1:]
        if any(len(row) != len(header) for row in body):
            raise ValueError(f"{path}: rows with another number of columns than the header")
        rows = [dict(zip(header, row)) for row in body]
        changed, deleted, inserted, claimed = {}, set(), {}, set()
        for record in (r for r in records if r["file"] == name):
            if record["action"] not in ACTIONS:
                raise ValueError(f"{record['id']}: unknown action {record['action']}")
            if record["group"] not in groups:
                raise ValueError(f"{record['id']}: unknown group {record['group']}")
            if not record.get("citations") or not all(c.get("document") and c.get("page") for c in record["citations"]):
                raise ValueError(f"{record['id']}: every record needs a citation (document and page)")
            if not record.get("reason"):
                raise ValueError(f"{record['id']}: no reason")
            enabled = record["group"] not in disabled
            if record["action"] == "insert":
                anchor = _find(path, rows, record["after"]["match"], record["after"]["expected"], record["id"])
                if sorted(record["row"]) != sorted(header):
                    raise ValueError(f"{record['id']}: the inserted row must name every column of {path}")
                if enabled:
                    inserted.setdefault(anchor, []).append(record["row"])
            else:
                index = _find(path, rows, record["match"], record["expected"], record["id"])
                if index in claimed:
                    raise ValueError(f"{record['id']}: row {index + 2} of {path} has another correction")
                claimed.add(index)
                if record["action"] == "delete":
                    if enabled:
                        deleted.add(index)
                else:
                    unknown = set(record["set"]) - set(header)
                    if unknown or not record["set"]:
                        raise ValueError(f"{record['id']}: set names no column or unknown columns {sorted(unknown)}")
                    same = [k for k, v in record["set"].items() if rows[index][k] == v]
                    if same:
                        raise ValueError(f"{record['id']}: set does not change {same}")
                    if enabled:
                        changed[index] = {**rows[index], **record["set"]}
            used.add(record["id"])
            if enabled:
                applied[record["group"]] += 1
        result = [header]
        for index, row in enumerate(rows):
            if index not in deleted:
                result.append([changed.get(index, row)[k] for k in header])
            result.extend([extra[k] for k in header] for extra in inserted.get(index, []))
        output[name] = _render(result, quoting, text.endswith("\n"))
    unused = sorted(set(ids) - used)
    if unused:
        raise ValueError(f"Corrections not used: {unused}")
    return output, applied


@functools.lru_cache(maxsize=1)
def _corrected(root: str) -> tuple[dict[str, str], Counter]:
    base = Path(root)
    document = json.loads((base / CORRECTIONS).read_text(encoding="utf-8"))
    sources = {p.as_posix(): (base / p).read_text(encoding="utf-8") for p in source_paths(base)}
    return apply(document, sources)


def _key(path: Path | str) -> str:
    path = Path(path)
    if path.is_absolute():
        path = path.relative_to(ROOT)
    key = path.as_posix()
    if key not in {p.as_posix() for p in source_paths()}:
        raise ValueError(f"{path} is not a Secretariat overview input CSV")
    return key


def corrected_text(path: Path | str) -> str:
    """The corrected text of one input CSV."""
    return _corrected(str(ROOT))[0][_key(path)]


def corrected_sha256(path: Path | str) -> str:
    return hashlib.sha256(corrected_text(path).encode("utf-8")).hexdigest()


def read_corrected_csv(path: Path | str, **kwargs) -> pd.DataFrame:
    return pd.read_csv(io.StringIO(corrected_text(path)), **kwargs)


def corrected_dict_rows(path: Path | str) -> list[dict]:
    return list(csv.DictReader(io.StringIO(corrected_text(path))))


if __name__ == "__main__":
    texts, applied = _corrected(str(ROOT))
    document = json.loads((ROOT / CORRECTIONS).read_text(encoding="utf-8"))
    print(f"{len(document['corrections'])} reviewed input corrections checked; "
          f"disabled groups: {document['disabledGroups'] or 'none'}")
    for group in document["groups"]:
        print(f"  {group}: {applied.get(group, 0)} applied")
