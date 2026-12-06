"""Crosswalk: Secretariat overview entity -> programme-budget budget unit.

The Secretariat overview (``secretariat-overview-{year}.json``) lists entities
by code. The programme budget expenditure files
(``budget-ppb-expenditure-{year}.json``) list budget units (tier
``budget_unit``) inside budget sections. This script matches each overview
entity, year by year, to at most one budget unit, so that the overview detail
panel can show the budget-report breakdown of that entity.

Rules, in order:

1. ``MANUAL_UNITS``: a reviewed match to a budget-unit acronym or id.
2. The overview code equals the acronym of exactly one budget unit
   (letters and digits only, case-insensitive).
3. ``SHARED_UNITS``: a reviewed unit that also covers other entities.
4. ``NO_UNIT``: reviewed entities that have no budget unit of their own.
5. Overview group ``spm``: the budget report shows special political missions
   together, in the "Special political missions" unit of section 3.
6. Overview group ``pko``: peacekeeping budgets, not the programme budget.

Anything else stops the script: add the entity to one of the lists above.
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

# Overview code -> budget-unit acronym (or "id:<budget unit id>"). Each one was
# checked by name and, for 2024, by the regular-budget amount.
MANUAL_UNITS: dict[str, str] = {
    "BOA": "Board of Auditors",
    "CMP-CYPRUS": "CMP",
    "DCO": "RCS",  # Resident coordinator system; RB 13.4m in both (2024)
    "DHIP": "Hammarskjöld investigation",
    "EO": "UNEO",
    "IIMP-SYRIA": "IIMP",
    "OMBUD": "UNOMS",
    "UNYO": "UN Youth",
    "CONS": "id:section-33~section-special-purpose-allocations",
    "DEV-ACCT": "id:section-35~section-special-purpose-allocations",
    "STA": "id:section-36~section-special-purpose-allocations",
    "Special Expenses": "id:section-32~section-special-purpose-allocations",
    # PPB 2021 (2019 expenditure) prints each special political mission as a
    # budget unit, with other acronyms.
    "ASM-AQMT": "ASMT",
    "OJSRS": "OSESG-SYRIA",
    "OSESG-FG": "OSESG-BDI",  # the overview names it the Envoy for Burundi
    "OSESG-GL": "SESG-GL",
    "OSESG-Horn": "SESG-Horn of Africa",
    "OSESG-Myanmar": "SESG-MYR",
    "OSESG-Yemen": "OSESGY",
}

# Overview code -> budget unit that also covers other entities. Used only when
# the rules above find no unit (OCHA and UNDRR share section 27 before 2022).
SHARED_UNITS: dict[str, str] = {
    "OCHA": "section-27~section-wide-allocations",
    "UNDRR": "section-27~section-wide-allocations",
}

# Reviewed: the budget report has no budget unit for these entities.
NO_UNIT: dict[str, str] = {
    # Extrabudgetary entities and programmes inside other sections.
    "HSU": "no-unit",
    "JPO": "no-unit",
    "OPGA": "no-unit",
    "OSCS": "no-unit",
    "OSLA": "no-unit",
    "ODET": "no-unit",
    "OSRSG Migration": "no-unit",
    "SWEO": "no-unit",
    "UNGC": "no-unit",
    "UNIDIR": "no-unit",
    "UNMAS": "no-unit",
    "UNAOC": "no-unit",
    "UNOP": "no-unit",
    "UNRISD": "no-unit",
    "UNJSPB": "no-unit",
    # Tribunals and mechanisms with their own budgets.
    "ECCC": "no-unit",
    "MICT": "no-unit",
    "RSCSL": "no-unit",
    "STL": "no-unit",
    "UNAKRT": "no-unit",
    # Lines that are not entities.
    "MPTF-CVD": "unallocated",
    "MPTF-HTI": "unallocated",
    "MPTF-PBF": "unallocated",
    "OTHER": "unallocated",
    "SPM": "unallocated",
}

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


def build_year(year: int) -> dict:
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
        if code in MANUAL_UNITS:
            unit = resolve(MANUAL_UNITS[code])
            basis = "manual"
        if unit is None:
            unit = resolve(code)
            basis = "acronym"
        if unit is not None:
            entities[code] = {"match": "unit", "unit": unit, "section": section_of(unit), "basis": basis}
        elif SHARED_UNITS.get(code) in units:
            shared = SHARED_UNITS[code]
            entities[code] = {"match": "shared", "unit": shared, "section": section_of(shared)}
        elif code in NO_UNIT:
            entities[code] = {"match": "none", "reason": NO_UNIT[code]}
        elif entity["group"] == "spm" and SPM_UNIT in units:
            entities[code] = {"match": "shared", "unit": SPM_UNIT, "section": "3"}
        elif entity["group"] == "pko":
            entities[code] = {"match": "none", "reason": "peacekeeping"}
        else:
            problems.append(f"{code} ({entity['name']}, group {entity['group']})")
    if problems:
        raise SystemExit(
            f"{year}: no crosswalk rule for {len(problems)} overview entities:\n  "
            + "\n  ".join(problems)
            + "\nAdd each to MANUAL_UNITS or NO_UNIT."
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
        "years": {str(year): build_year(year) for year in years()},
    }


def main() -> None:
    OUTPUT.write_text(json.dumps(build(), ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Wrote {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
