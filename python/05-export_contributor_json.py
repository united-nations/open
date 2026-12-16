"""Export current CEB contributor observations and reconciled four-type totals.

Unresolved historical amounts form a fifth contributor display category.
Organization financing controls remain source-reported; donor attribution uses
a signed unresolved remainder where individual financing cannot be identified.
"""
import json
from collections import defaultdict
from pathlib import Path

import pandas as pd

from revenue_categories import rev_category
from utils import (NON_MEMBER_GOVERNMENT_NAMES, NON_STATE_GOVERNMENT_NAMES, MEMBER_STATE_NAMES,
                   canonical_member_state_name, member_state_name, normalize_entity)
from ceb_data import revenue_controls, revenue_control_source_codes, split_source_codes

YEARS = []
OUT = Path("public/data")
FINANCING_KEYS = {"Assessed": "assessed", "Voluntary un-earmarked": "voluntary_unearmarked",
                  "Voluntary earmarked": "voluntary_earmarked", "Other": "other", "Unresolved": "unresolved"}


def load_data():
    global YEARS
    fused = pd.read_csv("data/ceb/fused/revenue_by_contributor.csv")
    control_years = set(pd.read_csv("data/ceb/clean/revenue.csv").calendar_year)
    fused = fused[fused.year.isin(control_years)].copy()
    YEARS = sorted(int(year) for year in fused.year.unique())
    fused["entity"] = fused.entity.map(normalize_entity)
    fused["rev_cat"] = fused.rev_type.map(lambda value: rev_category(value) if pd.notna(value) else "Unresolved")
    states = pd.read_csv("data/ceb/member_states.csv")
    state_info = {}
    for _, row in states.iterrows():
        name = canonical_member_state_name(row.country) if row.status == "member" else row.country
        state_info[name] = {"status": row.status}
    members = {name for name, info in state_info.items() if info["status"] == "member"}
    if members != MEMBER_STATE_NAMES:
        raise ValueError(f"Membership list differs from the roster: {sorted(members ^ MEMBER_STATE_NAMES)}")
    return fused, state_info


def load_withheld():
    """Rows withheld by a reviewed correction (step 02): unknown amounts with a public note."""
    path = Path("data/ceb/fused/withheld_contributions.csv")
    if not path.exists():
        return pd.DataFrame(columns=["year", "entity", "donor_name", "rev_cat", "note"])
    withheld = pd.read_csv(path)
    corrections = json.loads(Path("data/ceb/reviewed-source-corrections.json").read_text(encoding="utf-8"))["corrections"]
    notes = {item["id"]: item["publicNote"] for item in corrections if "publicNote" in item}
    unknown = set(withheld.correction_id) - set(notes)
    if unknown:
        raise ValueError(f"Withheld rows without a public note: {sorted(unknown)}")
    withheld["entity"] = withheld.entity.map(normalize_entity)
    withheld["rev_cat"] = withheld.rev_type.map(rev_category)
    withheld["note"] = withheld.correction_id.map(notes)
    return withheld


NEGATIVE_NOTE_MINIMUM = 1_000_000


def negative_aggregate_notes(df, controls):
    """Notes for large negative reported category totals (C-08).

    A negative source category such as "Other contributors" carries the
    difference when the other contributor rows of a financing type add up to
    more than the organization's revenue of that type.
    """
    notes = defaultdict(list)
    aggregates = df[(df.apply(_kind, axis=1) == "reported_aggregate") & df.rev_cat.notna()]
    for (year, entity, name, rev_cat), rows in aggregates.groupby(["year", "entity", "donor_name", "rev_cat"]):
        amount = float(rows.amount.sum())
        if amount > -NEGATIVE_NOTE_MINIMUM:
            continue
        control = float(controls[(controls.calendar_year == year) & (controls.agency == entity)
                                 & (controls.rev_cat == rev_cat)].amount.sum())
        others = control - amount
        notes[(int(year), entity, name)].append(
            f"{rev_cat} {int(year)}: the CEB source reports “{name}” at {entity} as USD {amount / 1e6:,.1f} million. "
            f"The other contributor rows of this financing type add up to USD {others / 1e6:,.1f} million, more than "
            f"{entity}'s {rev_cat.lower()} revenue of USD {control / 1e6:,.1f} million, and the negative category "
            f"carries the difference.")
    return notes


def _withheld_entries(rows):
    """Withheld organization x financing type pairs, amount unknown."""
    return [{"entity": entity, "type": rev_cat, "rows": int(len(group)), "note": group.note.iloc[0]}
            for (entity, rev_cat), group in rows.groupby(["entity", "rev_cat"], sort=True)]


def contributor_status(name, categories, kind, state_info):
    """Reviewed status; every Government-category name must be classified.

    Calculated balances are not contributors ("balance"). Government-category
    names that are not a State or territory are "other" (DECISIONS C3); their
    source category stays Government.
    """
    if kind == "calculated_balance":
        return "balance"
    if categories != ["Government"]:
        return "organization"
    if name in NON_STATE_GOVERNMENT_NAMES:
        return "other"
    state = member_state_name(name)
    if state is not None:
        return state_info[state]["status"]
    if name in state_info:
        return state_info[name]["status"]
    if name in NON_MEMBER_GOVERNMENT_NAMES:
        return "nonmember"
    raise ValueError(f"Unreviewed Government contributor name: {name!r}; classify it in python/utils.py")


def _kind(row):
    # Old synthetic test fixtures may supply only is_other.
    return row.get("record_kind", "calculated_balance" if row.get("is_other", False) else "reported_named")


def _resolved(row):
    return pd.notna(row.get("rev_cat")) and row.get("rev_cat") != "Unresolved"


def _add_contribution(target, entity, instrument, amount):
    target.setdefault(entity, {})[instrument] = target.get(entity, {}).get(instrument, 0) + float(amount)


def _sum_contributions(contributions):
    return sum(sum(instruments.values()) for instruments in contributions.values())


def _unresolved_record(row):
    record = {"sourceCode": str(row.get("source_rev_type", "")), "entity": row["entity"],
              "amount": float(row["amount"]), "category": row["donor_type"],
              "categoryCode": row.get("contrib_code", "Unknown")}
    for source, key in [("source_donor_name", "sourceName"), ("source_contrib_type", "sourceCategory"),
                        ("source_file", "sourceFile"), ("source_row", "sourceRow")]:
        value = row.get(source)
        if value is not None and pd.notna(value):
            record[key] = int(value) if key == "sourceRow" else str(value)
    return record


def _source_codes(rows):
    """CEB entity codes as the source rows print them (several for roll-ups and aliases)."""
    if "source_entity_codes" not in rows:
        return []
    return sorted(set().union(*map(split_source_codes, rows.source_entity_codes)))


def _source_names(rows):
    """Distinct CEB contributor spellings; calculated balances have none."""
    if "source_donor_name" not in rows:
        return []
    return sorted({str(name) for name in rows.source_donor_name if pd.notna(name)})


def _missing_cells(rows):
    """Blank source cells per organization behind calculated figures."""
    if "missing_source_cells" not in rows:
        return {}
    counts = rows.groupby("entity").missing_source_cells.sum()
    return {str(entity): int(count) for entity, count in counts.items() if count > 0}


def export_donors_json(df, state_info):
    withheld = load_withheld()
    category_notes = negative_aggregate_notes(df, load_financing_controls())
    for path in OUT.glob("donors-*.json"):
        suffix = path.stem.removeprefix("donors-")
        if suffix.isdigit() and int(suffix) not in YEARS:
            path.unlink()
    for year in YEARS:
        donors = {}
        for name, rows in df[df.year == year].groupby("donor_name", sort=True):
            categories = sorted(rows.donor_type.unique().tolist())
            kinds = set(rows.apply(_kind, axis=1))
            kind = "calculated_balance" if kinds == {"calculated_balance"} else "reported_aggregate" if "reported_aggregate" in kinds else "reported_named"
            donor = {"status": contributor_status(name, categories, kind, state_info),
                     "category": categories[0] if len(categories) == 1 else "Multiple categories",
                     "categories": categories, "record_kind": kind,
                     "is_other": kind == "calculated_balance", "contributions": {}, "categoryContributions": {},
                     "unresolvedContributions": {}, "unresolvedFinancingRecords": []}
            for _, row in rows.iterrows():
                amount, entity, category = float(row.amount), row.entity, row.donor_type
                instrument = row.rev_cat if _resolved(row) else "Unresolved"
                _add_contribution(donor["contributions"], entity, instrument, amount)
                _add_contribution(donor["categoryContributions"].setdefault(category, {}), entity, instrument, amount)
                if not _resolved(row):
                    donor["unresolvedContributions"][entity] = donor["unresolvedContributions"].get(entity, 0) + amount
                    if _kind(row) != "calculated_balance":
                        donor["unresolvedFinancingRecords"].append(_unresolved_record(row))
            donor["total"] = _sum_contributions(donor["contributions"])
            donor["unresolvedTotal"] = sum(donor["unresolvedContributions"].values())
            donor["financingIncomplete"] = bool(donor["unresolvedContributions"])
            donor["sourceCodes"] = {entity: _source_codes(group) for entity, group in rows.groupby("entity", sort=True)}
            donor["sourceNames"] = {entity: _source_names(group) for entity, group in rows.groupby("entity", sort=True)}
            missing = _missing_cells(rows)
            if missing:
                # Blank source cells behind this figure: the amount is partial.
                donor["partial"] = True
                donor["missingSourceCells"] = missing
            notes = {entity: category_notes[(year, entity, name)] for entity in donor["contributions"]
                     if (year, entity, name) in category_notes}
            if notes:
                donor["categoryNotes"] = notes
            withheld_rows = withheld[(withheld.year == year) & (withheld.donor_name == name)]
            if len(withheld_rows):
                # Reviewed source errors: these contributions exist, amount unknown.
                donor["withheld"] = _withheld_entries(withheld_rows)
            donors[name] = donor
        missing_donors = set(withheld.loc[withheld.year == year, "donor_name"]) - set(donors)
        if missing_donors:
            raise ValueError(f"Withheld rows for contributors without other {year} records: {sorted(missing_donors)}")
        (OUT / f"donors-{year}.json").write_text(json.dumps(donors, indent=2, allow_nan=False) + "\n")
        print(f"donors-{year}.json: {len(donors)} contributors")


def load_financing_controls():
    controls = revenue_controls(pd.read_csv("data/ceb/clean/revenue.csv"))
    control_labels = {
        "Assessed contributions": "Assessed", "Assessed Contributions": "Assessed",
        "Voluntary core (un-earmarked) contributions": "Voluntary un-earmarked",
        "Voluntary non-core (earmarked) contributions": "Voluntary earmarked",
        "Revenue from other activities": "Other",
    }
    controls["rev_cat"] = controls.rev_type.map(
        lambda value: control_labels[value] if value in control_labels else rev_category(value))
    return controls


def export_entity_revenue_json(df):
    control_years = set(pd.read_csv("data/ceb/clean/revenue.csv").calendar_year)
    controls = load_financing_controls()
    control_codes = revenue_control_source_codes()
    withheld = load_withheld()
    category_notes = negative_aggregate_notes(df, controls)
    for year in sorted(control_years):
        entities = {}
        for entity, rows in df[df.year == year].groupby("entity", sort=True):
            entity_controls = controls[(controls.agency == entity) & (controls.calendar_year == year)]
            by_type = entity_controls.groupby("rev_cat").amount.sum().to_dict()
            by_donor = []
            for name, observations in rows.groupby("donor_name", sort=True):
                observed = observations.copy()
                observed["rev_cat"] = observed.rev_cat.fillna("Unresolved")
                unresolved = observed[observed.rev_cat == "Unresolved"]
                entry = {"donor": name, "total": float(observed.amount.sum()),
                         "record_kind": _kind(observations.iloc[0]),
                         **{key: float(value) for key, value in observed.groupby("rev_cat").amount.sum().items()},
                         "unresolvedTotal": float(unresolved.amount.sum()), "financingIncomplete": not unresolved.empty,
                         "source_codes": _source_codes(observations), "source_names": _source_names(observations)}
                missing = sum(_missing_cells(observations).values())
                if missing:
                    entry.update(partial=True, missingSourceCells=missing)
                if (int(year), entity, name) in category_notes:
                    entry["notes"] = category_notes[(int(year), entity, name)]
                if "withheld_source_cells" in observations and observations.withheld_source_cells.sum() > 0:
                    # Withheld rows (reviewed source errors) are in this balance.
                    entry["withheldSourceCells"] = int(observations.withheld_source_cells.sum())
                by_donor.append(entry)
            entities[entity] = {"total": float(rows.amount.sum()), "year": int(year),
                                "by_type": by_type, "by_donor": sorted(by_donor, key=lambda row: (-row["total"], row["donor"])),
                                "source_codes": sorted(set(_source_codes(rows)) | control_codes.get((int(year), entity), set()))}
            withheld_rows = withheld[(withheld.year == year) & (withheld.entity == entity)]
            if len(withheld_rows):
                notes = sorted(set(withheld_rows.note))
                entities[entity]["withheldDetail"] = {
                    "rows": int(len(withheld_rows)), "contributors": int(withheld_rows.donor_name.nunique()),
                    "byType": {str(k): int(v) for k, v in withheld_rows.groupby("rev_cat").size().items()},
                    "notes": notes}
            blanks = entity_controls.groupby("rev_cat")["missing_cells"].sum() if "missing_cells" in entity_controls else pd.Series(dtype=int)
            if (blanks > 0).any():
                # The financing control sums the reported cells; blanks are unknown.
                entities[entity]["partialControls"] = {str(k): int(v) for k, v in blanks.items() if v > 0}
        (OUT / f"entity-revenue-{year}.json").write_text(json.dumps(entities, indent=2, allow_nan=False) + "\n")
        print(f"entity-revenue-{year}.json: {len(entities)} organizations")


def export_coverage_json():
    sources = {key: set(pd.read_csv(f"data/ceb/clean/{name}.csv").calendar_year)
               for key, name in {"controls": "revenue", "government": "revenue_government_donors",
                                 "nonGovernment": "revenue_non_gov_donors"}.items()}
    fused = pd.read_csv("data/ceb/fused/revenue_by_contributor.csv")
    coverage = {}
    for year in YEARS:
        unresolved = fused[(fused.year == year) & fused.rev_type.isna() & (fused.record_kind != "calculated_balance")]
        notes = []
        if year not in sources["government"]:
            notes.append("Government donor detail is unavailable. Remaining revenue is Unattributed, not non-government funding.")
        # Member States with no contributor row at all in a year with
        # government detail (C-05: Côte d'Ivoire 2013-2017, under any spelling).
        present = {member_state_name(name) for name in fused.loc[fused.year == year, "donor_name"].unique()}
        missing_states = sorted(MEMBER_STATE_NAMES - present) if year in sources["government"] else []
        coverage[year] = {key: year in values for key, values in sources.items()} | {
            "note": " ".join(notes) or None, "unresolvedFinancingRows": len(unresolved),
            "unresolvedFinancingAmount": float(unresolved.amount.sum()),
            "memberStatesWithoutRecords": missing_states,
        }
    (OUT / "revenue-coverage.json").write_text(json.dumps(coverage, indent=2) + "\n")


def _point(rows, year):
    observed = rows.copy()
    observed["rev_cat"] = observed.rev_cat.fillna("Unresolved")
    point = {"year": int(year), **dict.fromkeys(FINANCING_KEYS.values(), 0), "total": float(observed.amount.sum())}
    for category, amount in observed.groupby("rev_cat").amount.sum().items():
        point[FINANCING_KEYS[category]] = float(amount)
    unresolved = observed[observed.rev_cat == "Unresolved"]
    point["unresolvedTotal"] = float(unresolved.amount.sum())
    point["financingIncomplete"] = not unresolved.empty
    return point


def _observed_point(rows, year):
    point = _point(rows, year)
    if rows.empty:
        point["available"] = False
    return point


def export_contributor_trends_json(df):
    controls = load_financing_controls()
    balance = (df.donor_name == "Unattributed") & (df.apply(_kind, axis=1) == "calculated_balance")
    attributed = df[~balance]
    nongov = attributed[attributed.donor_type != "Government"]
    categories = sorted(nongov.donor_type.unique().tolist())
    aggregates = {key: [] for key in ["gov", "non-gov", "unattributed", "all", *[f"cat:{category}" for category in categories]]}
    government_years = set(pd.read_csv("data/ceb/clean/revenue_government_donors.csv").calendar_year)
    for year in YEARS:
        rows = df[df.year == year]
        year_balance = (rows.donor_name == "Unattributed") & (rows.apply(_kind, axis=1) == "calculated_balance")
        government = (rows.donor_type == "Government") & ~year_balance
        groups = {"gov": rows[government], "non-gov": rows[~government & ~year_balance],
                  "unattributed": rows[year_balance], "all": rows}
        groups.update({f"cat:{category}": rows[(rows.donor_type == category) & ~year_balance] for category in categories})
        for key, group in groups.items():
            point = _point(group, year)
            if key.startswith("cat:") and group.empty:
                # No observation of this source category in this year (the CEB
                # category scheme changed in 2018 and 2021): unknown, not zero.
                point = {**dict.fromkeys(point, None), "year": int(year), "available": False}
            if key == "gov" and year not in government_years:
                # No government detail in the source this year (C-14): unknown, not zero.
                point = {**dict.fromkeys(point, None), "year": int(year), "available": False}
            if key == "all":
                # Overall instrument totals come directly from the main revenue
                # file, independent of missing contributor financing attribution.
                attribution_incomplete = point["financingIncomplete"]
                year_controls = controls[controls.calendar_year == year]
                point = _point(year_controls, year)
                point["attributionIncomplete"] = attribution_incomplete
                blanks = int(year_controls["missing_cells"].sum()) if "missing_cells" in year_controls else 0
                if blanks:
                    point.update(partial=True, missingControlCells=blanks)
            aggregates[key].append(point)
    contributors = {}
    for name, rows in df.groupby("donor_name", sort=True):
        contributors[name] = []
        for year in YEARS:
            observations = rows[rows.year == year]
            point = _observed_point(observations, year)
            contributors[name].append(point)
    category_contributors = {}
    for category, rows in attributed.groupby("donor_type", sort=True):
        category_contributors[category] = {
            name: [_observed_point(observations[observations.year == year], year) for year in YEARS]
            for name, observations in rows.groupby("donor_name", sort=True)
        }
    output = {"meta": {"years": YEARS,
                        "governmentContributors": sorted(attributed[attributed.donor_type == "Government"].donor_name.unique().tolist()),
                        "nonGovContributors": sorted(nongov.donor_name.unique().tolist()),
                        "nonGovCategories": {category: sorted(nongov[nongov.donor_type == category].donor_name.unique().tolist()) for category in categories}},
              "aggregates": aggregates, "contributors": contributors, "categoryContributors": category_contributors}
    (OUT / "contributor-trends.json").write_text(json.dumps(output, indent=2, allow_nan=False) + "\n")
    print(f"contributor-trends.json: {len(contributors)} contributors, {len(categories)} source categories")


if __name__ == "__main__":
    frame, states = load_data()
    export_coverage_json()
    export_donors_json(frame, states)
    export_entity_revenue_json(frame)
    export_contributor_trends_json(frame)
