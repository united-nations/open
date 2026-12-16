"""Load and validate the Secretariat entity map geography (locations and map kinds)."""

from __future__ import annotations

import json
from pathlib import Path

from utils import normalize_entity
from secretariat_expenses import load_secretariat_expenses


SRC = Path("data/secretariat-entities.json")
OVERVIEW_CLASSIFICATION = Path("data/secretariat-overview-classification.json")
EXPENSES_SRC = Path("data/un-secretariat-expenses.csv")
MAP_KINDS = {"pko", "spm", "support", "other"}


def load_secretariat_entities() -> dict:
    """Map geography only; the financial groups are in
    data/secretariat-overview-classification.json."""
    data = json.loads(SRC.read_text())
    assert data["schema_version"] == 1
    assert "groups" not in data, "Financial groups belong to the overview classification"

    for code, entity in data["entities"].items():
        assert set(entity) <= {"mapKind", "basis"}, f"{code}: unknown fields {set(entity)}"
        assert "mapKind" not in entity or entity["mapKind"] in MAP_KINDS, f"{code}: unknown map kind"
        assert entity["basis"], f"{code}: classification basis is required"

    locations = data["locations"]
    location_codes = [location["code"] for location in locations]
    assert len(location_codes) == len(set(location_codes)), (
        "Mission location codes must be unique"
    )
    for location in locations:
        assert location["kind"] in MAP_KINDS
        assert location.get("budgetCategory") in {None, "field_mission", "support_office", "support_center"}

    aliases = data["aliases"]
    for alias, canonical in aliases.items():
        assert alias != canonical
        assert canonical in data["entities"] or canonical in location_codes

    # mapKind and the location kind agree both ways: an entity has a mapKind
    # exactly when its (aliased) code has a location, and the kinds match.
    locations_by_code = {location["code"]: location for location in locations}
    for code, entity in data["entities"].items():
        location = locations_by_code.get(aliases.get(code, code))
        kind = entity.get("mapKind")
        assert (location is None) == (kind is None), (
            f"{code}: mapKind {kind} but map location {location and location['kind']}"
        )
        if location is not None:
            assert location["kind"] == kind, (
                f"{code}: map location kind {location['kind']} conflicts with mapKind {kind}"
            )

    # Every peacekeeping or political-mission entity of the site's financial
    # classification has a map location of its kind (or support), or a listed
    # reason for having none.
    excluded = {item["code"] for item in data["excluded_from_map"]}
    groups = json.loads(OVERVIEW_CLASSIFICATION.read_text())["entities"]
    for code, entity in groups.items():
        location = locations_by_code.get(aliases.get(code, code))
        if location is not None:
            assert location["kind"] in {entity["group"], "support"}, (
                f"{code}: map location kind {location['kind']} conflicts with overview group {entity['group']}"
            )
        elif entity["group"] in {"pko", "spm"}:
            assert code in excluded, f"{code}: {entity['group']} entity has no map location"

    if EXPENSES_SRC.exists():
        expenses = load_secretariat_expenses()
        expense_codes = {
            normalize_entity(str(code)) for code in expenses["ENTITY"].dropna().unique()
        }
        missing = sorted(expense_codes - set(data["entities"]))
        assert not missing, f"Missing Secretariat entity classifications: {missing}"

    return data
