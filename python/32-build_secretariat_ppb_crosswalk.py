"""Crosswalk: Secretariat overview entity -> programme-budget budget unit.

The Secretariat overview (``secretariat-overview-{year}.json``) lists entities
by code. The programme budget expenditure files
(``budget-ppb-expenditure-{year}.json``) list budget units (tier
``budget_unit``) inside budget sections. This script matches each overview
entity, year by year, to at most one budget unit, so that the overview detail
panel can show the budget-report breakdown of that entity.

Rules, in order:

1. ``MANUAL_UNITS``: a reviewed match to a budget-unit acronym or id, per year.
2. The overview code equals the acronym of exactly one budget unit
   (letters and digits only, case-insensitive).
3. ``SHARED_UNITS``: a reviewed unit that also covers other entities.
4. ``NO_UNIT``: reviewed entities that have no budget unit of their own, per year.
5. Overview group ``spm``: the proposed programme budget shows special political missions
   together, in the "Special political missions" unit of section 3.
6. Overview group ``pko``: peacekeeping budgets, not the programme budget.

Anything else stops the script: add the entity to one of the lists above.
A manual target that does not resolve, a NO_UNIT entry that has a unit in a
listed year, and a NO_UNIT entry that no year uses also stop the script.
A budget unit that two entities match also stops the script.

Run: ``uv run python python/32-build_secretariat_ppb_crosswalk.py``
Output: ``public/data/secretariat-ppb-crosswalk.json``
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "public" / "data"
OUTPUT = DATA / "secretariat-ppb-crosswalk.json"

# Overview code -> (budget-unit acronym or "id:<budget unit id>", years).
# `years` None: every year the entity is in the overview. In each listed year
# the target must resolve, or the script stops. Each match was checked by name
# and, for 2024, by the regular-budget amount.
MANUAL_UNITS: dict[str, tuple[str, tuple[int, ...] | None]] = {
    "BOA": ("Board of Auditors", None),
    "CMP-CYPRUS": ("CMP", None),
    "DCO": ("RCS", None),  # Resident coordinator system; RB 13.4m in both (2024)
    "DHIP": ("Hammarskjöld investigation", None),
    "EO": ("UNEO", None),
    "IIMP-SYRIA": ("IIMP", None),
    "OMBUD": ("UNOMS", None),
    "UNYO": ("UN Youth", None),
    "CONS": ("id:section-33~section-special-purpose-allocations", None),
    "DEV-ACCT": ("id:section-35~section-special-purpose-allocations", None),
    "STA": ("id:section-36~section-special-purpose-allocations", None),
    "Special Expenses": ("id:section-32~section-special-purpose-allocations", None),
    # financial-data-v1.11 names these units with their System Chart short
    # names in editions 2021-2025 and 2027; edition 2026 (2024 expenditure)
    # keeps the overview acronyms.
    **{
        code: (acronym, (2019, 2020, 2021, 2022, 2023, 2025))
        for code, acronym in (
            ("OSRSG-CAAC", "SRSG-CAAC"), ("OSRSG-SVC", "SRSG-SVC"),
            ("OSRSG-VAC", "SRSG-VAC"), ("VRA", "OVRA"),
        )
    },
    # PPB 2021 (2019 expenditure) prints each special political mission as a
    # budget unit, with other acronyms. Later editions group them (rule 5).
    "ASM-AQMT": ("ASMT", (2019,)),
    "OJSRS": ("OSESG-SYRIA", (2019,)),
    "OSESG-FG": ("OSESG-BDI", (2019,)),  # the overview names it the Envoy for Burundi
    "OSESG-GL": ("SESG-GL", (2019,)),
    "OSESG-Horn": ("SESG-Horn of Africa", (2019,)),
    "OSESG-Myanmar": ("SESG-MYR", (2019,)),
    "OSESG-Yemen": ("OSESGY", (2019,)),
}

# Overview code -> budget unit that also covers other entities. Used only when
# the rules above find no unit (OCHA and UNDRR share section 27 before 2022).
SHARED_UNITS: dict[str, str] = {
    "OCHA": "section-27~section-wide-allocations",
    "UNDRR": "section-27~section-wide-allocations",
    # Section 11 has one section-wide unit for OSAA, ECA and DGC subprogrammes.
    "OSAA": "section-11~section-wide-allocations",
}

# Reviewed: the proposed programme budget has no budget unit for these entities.
# Code -> (reason, years); years None: every year the entity is in the
# overview. In a listed year, an acronym match stops the script, and an entry
# that no year uses stops it too.
_ALL = None
NO_UNIT: dict[str, tuple[str, tuple[int, ...] | None]] = {
    # Extrabudgetary entities and programmes inside other sections.
    "HSU": ("no-unit", _ALL),
    "JPO": ("no-unit", _ALL),
    "ODET": ("no-unit", (2019, 2020, 2021, 2022, 2023)),  # own unit from 2024
    "OPGA": ("no-unit", _ALL),
    "OSCS": ("no-unit", _ALL),
    "OSLA": ("no-unit", _ALL),
    "OSRSG Migration": ("no-unit", _ALL),
    "UNAOC": ("no-unit", (2019, 2020, 2021, 2022, 2023)),  # own unit from 2024
    "UNGC": ("no-unit", _ALL),
    "UNIDIR": ("no-unit", _ALL),
    "UNJSPB": ("no-unit", (2022, 2023, 2024, 2025)),  # own unit to 2021
    "UNMAS": ("no-unit", _ALL),
    "UNOP": ("no-unit", _ALL),
    "UNRISD": ("no-unit", _ALL),
    # Tribunals and mechanisms with their own budgets.
    "ECCC": ("no-unit", _ALL),
    "MICT": ("no-unit", _ALL),
    "RSCSL": ("no-unit", _ALL),
    "STL": ("no-unit", _ALL),
    "UNAKRT": ("no-unit", _ALL),
    # Lines that are not entities.
    "MPTF-CVD": ("unallocated", _ALL),
    "MPTF-HTI": ("unallocated", _ALL),
    "MPTF-PBF": ("unallocated", _ALL),
    "OTHER": ("unallocated", _ALL),
    "SPM": ("unallocated", _ALL),
}


def applies(years: tuple[int, ...] | None, year: int) -> bool:
    return years is None or year in years


SPM_UNIT = "section-3~special-political-missions"


def norm(value: str | None) -> str | None:
    return re.sub(r"[^a-z0-9]", "", value.casefold()) if value else None


def years() -> list[int]:
    found = []
    for path in sorted(DATA.glob("secretariat-overview-*.json")):
        year = int(path.stem.rsplit("-", 1)[1])
        if (DATA / f"budget-ppb-expenditure-{year}.json").exists():
            found.append(year)
    return found


def section_of(unit_id: str) -> str:
    return unit_id.split("~", 1)[0].removeprefix("section-")


def build_year(year: int, used_no_unit: set[str] | None = None) -> dict:
    if used_no_unit is None:
        used_no_unit = set()
    overview = json.loads((DATA / f"secretariat-overview-{year}.json").read_text())
    ppb = json.loads((DATA / f"budget-ppb-expenditure-{year}.json").read_text())
    units = {n["id"]: n for n in ppb["nodes"] if n["tier"] == "budget_unit"}
    by_acronym: dict[str, list[str]] = {}
    for unit in units.values():
        key = norm((unit.get("entity") or {}).get("acronym"))
        if key:
            by_acronym.setdefault(key, []).append(unit["id"])

    def resolve(target: str) -> str | None:
        if target.startswith("id:"):
            return target[3:] if target[3:] in units else None
        found = by_acronym.get(norm(target), [])
        if len(found) > 1:
            raise SystemExit(f"{year}: acronym {target!r} names {len(found)} budget units")
        return found[0] if found else None

    entities: dict[str, dict] = {}
    problems: list[str] = []
    for entity in overview["entities"]:
        code = entity["code"]
        unit = None
        basis = None
        manual = MANUAL_UNITS.get(code)
        if manual and applies(manual[1], year):
            unit = resolve(manual[0])
            basis = "manual"
            if unit is None:
                problems.append(f"{code}: MANUAL_UNITS target {manual[0]!r} does not resolve")
                continue
        if unit is None and SHARED_UNITS.get(code) in units:
            # A reviewed shared unit wins over an acronym match on the same unit.
            shared = SHARED_UNITS[code]
            entities[code] = {"match": "shared", "unit": shared, "section": section_of(shared)}
            continue
        if unit is None:
            unit = resolve(code)
            basis = "acronym"
        no_unit = NO_UNIT.get(code)
        no_unit_here = no_unit is not None and applies(no_unit[1], year)
        if unit is not None:
            if no_unit_here:
                problems.append(f"{code}: in NO_UNIT for {year}, but matches budget unit {unit}")
                continue
            entities[code] = {"match": "unit", "unit": unit, "section": section_of(unit), "basis": basis}
        elif SHARED_UNITS.get(code) in units:
            shared = SHARED_UNITS[code]
            entities[code] = {"match": "shared", "unit": shared, "section": section_of(shared)}
        elif no_unit_here:
            entities[code] = {"match": "none", "reason": no_unit[0]}
            used_no_unit.add(code)
        elif entity["group"] == "spm" and SPM_UNIT in units:
            entities[code] = {"match": "shared", "unit": SPM_UNIT, "section": "3"}
        elif entity["group"] == "pko":
            entities[code] = {"match": "none", "reason": "peacekeeping"}
        else:
            problems.append(f"{code} ({entity['name']}, group {entity['group']}): no rule")
    if problems:
        raise SystemExit(
            f"{year}: crosswalk problems for {len(problems)} overview entities:\n  "
            + "\n  ".join(problems)
            + "\nFix MANUAL_UNITS or NO_UNIT."
        )

    used: dict[str, str] = {}
    for code, entry in entities.items():
        if entry["match"] != "unit":
            continue
        if entry["unit"] in used:
            raise SystemExit(f"{year}: budget unit {entry['unit']} matches both {used[entry['unit']]} and {code}")
        used[entry["unit"]] = code

    document = ppb["meta"].get("metrics", {}).get("expenditure", {}).get("sourceDocument")
    return {
        "ppbFile": f"budget-ppb-expenditure-{year}.json",
        "ppbDocument": document,
        "entities": dict(sorted(entities.items(), key=lambda item: item[0].casefold())),
    }


def build() -> dict:
    used_no_unit: set[str] = set()
    built = {str(year): build_year(year, used_no_unit) for year in years()}
    unused = sorted(NO_UNIT.keys() - used_no_unit)
    if unused:
        raise SystemExit(f"NO_UNIT entries that no year uses: {unused}")
    return {
        "meta": {
            "description": (
                "Secretariat overview entity code -> programme-budget budget unit, per year. "
                "match 'unit': one budget unit (1:1). 'shared': the unit also covers other entities. "
                "'none': no budget unit (reason)."
            ),
            "producer": "python/32-build_secretariat_ppb_crosswalk.py",
            "reasons": {
                "peacekeeping": "Peacekeeping budgets, not the programme budget.",
                "no-unit": "The programme budget has no budget unit for this entity.",
                "unallocated": "Not an entity.",
            },
        },
        "years": built,
    }


def main() -> None:
    OUTPUT.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
