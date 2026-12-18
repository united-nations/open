"""Build the trust-fund-to-Secretariat-entity crosswalk, one row per fund and year.

The schedule supplies stable three-character fund codes. The internal annual
report compilation (ARWO; the compiled inputs ``data/un-secretariat-expenses*.csv``
with the reviewed corrections applied) tags each trust fund of a year with a
Secretariat entity. That year's tag is the fund's entity in that year.

An ARWO row is joined to a fund code by the schedule number that its reviewed
correction cites, by the exact normalized fund name, or by a reviewed name
alias. Fund-years without an ARWO row take the entity only where the reviewed
CSV records that the schedule title or annex names it (``schedule_entity``);
the others stay unresolved. Years outside the ARWO coverage have no entity
attribution at all (``not_attributed``).
"""

from __future__ import annotations

import argparse
import json
import re
import unicodedata
from pathlib import Path
from typing import Any

import pandas as pd
from utils import normalize_entity

DEFAULT_FUND_YEARS = Path("data/trust-fund-schedules/stage2/fund-years.csv")
DEFAULT_FACTS = Path("data/trust-fund-schedules/stage2/statement-facts.csv")
DEFAULT_REVIEW = Path("data/trust-fund-entity-crosswalk-review.csv")
DEFAULT_PPB_ENTITIES = Path("data/references/programme-budget-data-ppb-entities")
DEFAULT_OUTPUT = Path("data/trust-fund-schedules/crosswalk")

# Audited-extract identifiers and PPB entity-dimension acronyms are not one
# controlled vocabulary. These are institutional aliases, not fund mappings.
PPB_ENTITY_KEYS = {
    "DCO": "RC system",
    "OCT": "UNOCT",
    "OSC-SEA": "SEA Coordinator",
    "OSRSG-CAAC": "SRSG-CAAC",
    "OSRSG-SVC": "SRSG-SVC",
    "OSRSG-VAC": "SRSG-VAC",
    "UNOAU": "United Nations Office to the African Union",
    "VRA": "OVRA",
}


def normalize_fund_name(value: str) -> str:
    """Normalize presentation differences without deleting semantic words."""
    text = unicodedata.normalize("NFKD", str(value))
    text = text.encode("ascii", "ignore").decode("ascii").lower()
    text = text.replace("&", " and ")
    return " ".join(re.sub(r"[^a-z0-9]+", " ", text).split())


def joined(values: pd.Series) -> str:
    """Return sorted, pipe-delimited distinct non-null values."""
    return " | ".join(sorted({str(value) for value in values.dropna()}))


def load_ppb_dimension(directory: Path) -> dict[str, dict[str, Any]]:
    """Index the stable PPB entity dimension across every local edition."""
    by_key: dict[str, dict[str, Any]] = {}
    for path in sorted(directory.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        entities = payload.get("entityDimension", {}).get("entities", [])
        for entity in entities:
            keys = [
                entity.get("acronym"),
                entity.get("canonicalName"),
                *entity.get("aliases", []),
            ]
            for key in filter(None, keys):
                normalized = normalize_fund_name(str(key))
                existing = by_key.get(normalized)
                if existing and existing["entityId"] != entity["entityId"]:
                    continue
                by_key[normalized] = entity
    return by_key


def ppb_match(
    audited_entity_code: str | None, ppb_index: dict[str, dict[str, Any]]
) -> dict[str, Any]:
    if not audited_entity_code:
        return {
            "ppb_mapping_status": "not_applicable",
            "ppb_entity_id": None,
            "ppb_entity_name": None,
            "ppb_entity_acronym": None,
        }
    lookup = PPB_ENTITY_KEYS.get(audited_entity_code, audited_entity_code)
    entity = ppb_index.get(normalize_fund_name(lookup))
    if entity is None:
        return {
            "ppb_mapping_status": "not_in_ppb_dimension",
            "ppb_entity_id": None,
            "ppb_entity_name": None,
            "ppb_entity_acronym": None,
        }
    return {
        "ppb_mapping_status": "matched",
        "ppb_entity_id": entity["entityId"],
        "ppb_entity_name": entity["canonicalName"],
        "ppb_entity_acronym": entity.get("acronym"),
    }


SCHEDULE_REFERENCE = re.compile(r"trust-fund schedule (\d+\.\d+)")
STATUSES = ("mapped", "unresolved", "not_attributed")
MPTF_SCHEDULE = "8.1"


def load_arwo_rows() -> pd.DataFrame:
    """Named voluntary rows of the compiled ARWO inputs, reviewed corrections applied."""
    from secretariat_expenses import load_secretariat_expenses

    frame = load_secretariat_expenses()
    note = frame["NOTE"].fillna("").astype(str).str.strip()
    rows = frame.loc[frame["SOURCE_TYPE"].eq("Voluntary") & note.ne("")].copy()
    rows["NOTE"] = note.loc[rows.index]
    rows["YEAR"] = rows["YEAR"].astype(int)
    rows["audited_entity_code"] = rows["ENTITY"].map(normalize_entity)
    rows["normalized_fund_name"] = rows["NOTE"].map(normalize_fund_name)
    return rows.reset_index(drop=True)


def read_review(path: Path, codes: set[str]) -> pd.DataFrame:
    review = pd.read_csv(path)
    required = {"fund_code", "decision", "old_open_fund_name", "candidate_entity_code", "confidence", "reason"}
    missing = required - set(review.columns)
    if missing:
        raise ValueError(f"Review file is missing columns: {sorted(missing)}")
    unexpected = set(review["decision"]) - {"map", "schedule_entity", "unresolved"}
    if unexpected:
        raise ValueError(f"Unexpected review decisions: {unexpected}")
    unknown = set(review["fund_code"]) - codes
    if unknown:
        raise ValueError(f"Review decisions contain unknown codes: {unknown}")
    single = review.loc[review["decision"].ne("map")]
    unresolved = set(review.loc[review["decision"].eq("unresolved"), "fund_code"])
    if single["fund_code"].duplicated().any() or unresolved & set(review.loc[review["decision"].eq("map"), "fund_code"]):
        raise ValueError("A fund code has more than one non-alias review decision, or an alias and an unresolved decision")
    aliases = review.loc[review["decision"].eq("map"), "old_open_fund_name"].map(normalize_fund_name)
    if aliases.duplicated().any():
        raise ValueError(f"Review aliases repeat a label: {sorted(aliases[aliases.duplicated()])}")
    for row in single.itertuples():
        if row.decision == "schedule_entity" and (pd.isna(row.candidate_entity_code) or pd.isna(row.reason)):
            raise ValueError(f"Schedule entity review is incomplete for {row.fund_code}")
    return review


def match_arwo_rows(rows: pd.DataFrame, fund_years: pd.DataFrame, review: pd.DataFrame) -> pd.DataFrame:
    """Give each ARWO row the schedule fund code it reports, or none."""
    by_number = {(int(r.calendar_year), str(r.base_schedule_number)): r.fund_code for r in fund_years.itertuples()}
    by_name: dict[str, set[str]] = {}
    for row in fund_years.itertuples():
        by_name.setdefault(normalize_fund_name(row.fund_name), set()).add(row.fund_code)
    ambiguous = {name: codes for name, codes in by_name.items() if len(codes) > 1}
    if ambiguous:
        raise ValueError(f"Schedule fund names shared by several codes: {ambiguous}")
    by_alias = {normalize_fund_name(r.old_open_fund_name): r.fund_code
                for r in review.loc[review["decision"].eq("map")].itertuples()}
    codes, methods = [], []
    for row in rows.itertuples():
        found = {}
        reference = SCHEDULE_REFERENCE.search(str(row.REFERENCE))
        # Schedule 8.1 is the matrix of named MPTF accounts, which have no fund code.
        if reference and reference.group(1) != MPTF_SCHEDULE:
            key = (row.YEAR, reference.group(1))
            if key not in by_number:
                raise ValueError(f"ARWO row cites a schedule that the {row.YEAR} schedule lacks: {key}, {row.NOTE}")
            found["arwo_schedule_reference"] = by_number[key]
        if row.normalized_fund_name in by_name:
            found["arwo_exact_name"] = next(iter(by_name[row.normalized_fund_name]))
        if row.normalized_fund_name in by_alias:
            found["arwo_reviewed_alias"] = by_alias[row.normalized_fund_name]
        if len(set(found.values())) > 1:
            raise ValueError(f"ARWO row {row.YEAR} {row.NOTE!r} matches several fund codes: {found}")
        codes.append(next(iter(found.values()), None))
        methods.append(next(iter(found), None))
    matched = rows.copy()
    matched["fund_code"] = codes
    matched["mapping_method"] = methods
    return matched


def schedule_expenses(facts: pd.DataFrame) -> pd.Series:
    return facts.loc[
        facts["statement_type"].eq("financial_performance")
        & facts["line_item"].eq("Total expenses")
        & facts["calendar_year"].eq(facts["period_year"])
    ].groupby(["calendar_year", "fund_code"])["amount_usd"].sum()


def build_crosswalk(
    fund_years: pd.DataFrame,
    facts: pd.DataFrame,
    arwo: pd.DataFrame,
    review: pd.DataFrame,
    ppb_index: dict[str, dict[str, Any]],
) -> pd.DataFrame:
    """One row per schedule fund and year, with that year's ARWO entity."""
    if fund_years.duplicated(["calendar_year", "fund_code"]).any():
        raise ValueError("Schedule fund-years are not unique")
    matched = arwo.dropna(subset=["fund_code"])
    arwo_years = set(arwo["YEAR"])
    expenses = schedule_expenses(facts)
    decisions = review.loc[review["decision"].ne("map")].set_index("fund_code")
    stale = sorted(set(decisions.index[decisions["decision"].eq("unresolved")]) & set(matched["fund_code"]))
    if stale:
        raise ValueError(f"Funds reviewed as unresolved have ARWO rows; update the review: {stale}")
    groups = {key: group for key, group in matched.groupby(["YEAR", "fund_code"])}
    output: list[dict[str, Any]] = []
    for fund in fund_years.sort_values(["calendar_year", "fund_code"]).itertuples():
        year, code = int(fund.calendar_year), fund.fund_code
        expense = expenses.get((year, code))
        base: dict[str, Any] = {
            "calendar_year": year, "fund_code": code, "fund_name": fund.fund_name,
            "schedule_expense_usd": None if expense is None else int(expense),
            "mapping_status": "unresolved", "approved_for_aggregation": False,
            "mapping_method": None, "audited_entity_code": None, "arwo_entity_code": None,
            "arwo_note": None, "arwo_amount_usd": None, "priority_area": None, "section_ids": None,
            "mapping_reason": None, "candidate_entity_code": None,
        }
        decision = decisions.loc[code] if code in decisions.index else None
        rows = groups.get((year, code))
        if year not in arwo_years:
            base.update(mapping_status="not_attributed",
                        mapping_reason="The annual-report compilation (ARWO) does not cover this year.")
        elif rows is not None:
            entities = set(rows["audited_entity_code"])
            if len(entities) != 1:
                raise ValueError(f"ARWO tags {code} in {year} with several entities: {sorted(entities)}")
            entity = entities.pop()
            if decision is not None and decision["decision"] == "schedule_entity" \
                    and normalize_entity(str(decision["candidate_entity_code"])) != entity:
                raise ValueError(f"{code} {year}: ARWO entity {entity} differs from the reviewed schedule-title "
                                 f"entity {decision['candidate_entity_code']}")
            base.update(
                mapping_status="mapped", approved_for_aggregation=True,
                mapping_method=joined(rows["mapping_method"]), audited_entity_code=entity,
                arwo_entity_code=joined(rows["ENTITY"]), arwo_note=joined(rows["NOTE"]),
                arwo_amount_usd=round(float(rows["AMOUNT"].sum()), 2),
                priority_area=joined(rows["PRIORITY_AREA"]), section_ids=joined(rows["SECTION_ID"].astype(str)),
                mapping_reason=f"Entity tag of the {year} annual-report compilation (ARWO).",
            )
        elif decision is not None and decision["decision"] == "schedule_entity":
            base.update(
                mapping_status="mapped", approved_for_aggregation=True,
                mapping_method="reviewed_schedule_title",
                audited_entity_code=normalize_entity(str(decision["candidate_entity_code"])),
                mapping_reason=str(decision["reason"]),
            )
        elif decision is not None:
            base.update(
                mapping_reason=str(decision["reason"]),
                candidate_entity_code=None if pd.isna(decision["candidate_entity_code"])
                else str(decision["candidate_entity_code"]),
            )
        else:
            base["mapping_reason"] = f"The {year} annual-report compilation (ARWO) has no row for this fund."
        base.update(ppb_match(base["audited_entity_code"], ppb_index))
        output.append(base)
    crosswalk = pd.DataFrame(output)
    if len(crosswalk) != len(fund_years):
        raise ValueError("Crosswalk grain is not exactly one row per schedule fund and year")
    return crosswalk


def value_coverage(crosswalk: pd.DataFrame) -> list[dict[str, Any]]:
    rows = []
    for year, group in crosswalk.groupby("calendar_year"):
        amount = group["schedule_expense_usd"].fillna(0)
        mapped = group["approved_for_aggregation"].astype(bool)
        total, covered = int(amount.sum()), int(amount[mapped].sum())
        rows.append({
            "calendar_year": int(year),
            "attributed": bool(group["mapping_status"].ne("not_attributed").all()),
            "funds": len(group), "mapped_funds": int(mapped.sum()),
            "funds_by_method": {str(k): int(v) for k, v in group["mapping_method"].fillna("none").value_counts().sort_index().items()},
            "expenses_usd": total, "mapped_expenses_usd": covered, "unmapped_expenses_usd": total - covered,
            "mapped_absolute_share": (float(amount[mapped].abs().sum() / amount.abs().sum())
                                      if amount.abs().sum() else None),
        })
    return rows


def entity_changes(crosswalk: pd.DataFrame) -> list[dict[str, Any]]:
    mapped = crosswalk.loc[crosswalk["approved_for_aggregation"].astype(bool)]
    changes = []
    for code, group in mapped.groupby("fund_code"):
        if group["audited_entity_code"].nunique() > 1:
            changes.append({"fund_code": code, "entities_by_year": dict(zip(
                group["calendar_year"].astype(str), group["audited_entity_code"]))})
    return changes


def quality_profile(
    crosswalk: pd.DataFrame, arwo: pd.DataFrame, source_paths: dict[str, Any],
) -> dict[str, Any]:
    unmatched = arwo.loc[arwo["fund_code"].isna()]
    unmatched_labels = (
        unmatched.groupby(["audited_entity_code", "NOTE"])
        .agg(years=("YEAR", lambda s: " | ".join(map(str, sorted(set(s))))), amount_usd=("AMOUNT", "sum"))
        .reset_index().sort_values("amount_usd", ascending=False)
    )
    unresolved = crosswalk.loc[crosswalk["mapping_status"].eq("unresolved")]
    return {
        "validation_status": "pass",
        "expected_grain": "one row per Schedule of Individual Trust Funds fund_code and calendar year",
        "source": source_paths,
        "arwo_rows": {
            "named_voluntary_rows": len(arwo),
            "matched_rows_by_method": {str(k): int(v) for k, v in arwo["mapping_method"].fillna("none").value_counts().sort_index().items()},
            "years": sorted(int(y) for y in arwo["YEAR"].unique()),
            "rows_without_schedule_fund": [
                {"entity": r.audited_entity_code, "note": r.NOTE, "years": r.years, "amount_usd": round(float(r.amount_usd), 2)}
                for r in unmatched_labels.itertuples()
            ],
        },
        "value_coverage": value_coverage(crosswalk),
        "entity_changes_between_years": entity_changes(crosswalk),
        "unresolved": unresolved[["calendar_year", "fund_code", "fund_name", "schedule_expense_usd",
                                  "candidate_entity_code", "mapping_reason"]].to_dict("records"),
        "limitations": [
            "The ARWO tagging procedure is not published; the crosswalk reproduces its tags for each year but does not make them an official crosswalk.",
            "Years outside the ARWO coverage have no entity attribution; their funds are shown by schedule group only.",
            "A fund can move between entities from one year to the next when the annual-report tag changes.",
            "A trust-fund-to-entity relationship is organizational attribution. It does not prove that a donor financed a particular entity expense or subprogramme in the same year.",
            "The trust-fund schedule is gross fund accounting and contains transfers. Mapped amounts must not be added to PPB extrabudgetary expenditure or consolidated Secretariat totals.",
        ],
    }


def write_outputs(output: Path, crosswalk: pd.DataFrame, profile: dict[str, Any]) -> None:
    output.mkdir(parents=True, exist_ok=True)
    crosswalk.to_csv(output / "trust-fund-entity-crosswalk.csv", index=False)
    records = (
        crosswalk.astype(object).where(pd.notna(crosswalk), None).to_dict("records")
    )
    (output / "trust-fund-entity-crosswalk.json").write_text(
        json.dumps(records, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )
    crosswalk.loc[crosswalk["mapping_status"].eq("unresolved")].to_csv(
        output / "unresolved-review.csv", index=False
    )
    (output / "quality-profile.json").write_text(
        json.dumps(profile, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fund-years", type=Path, default=DEFAULT_FUND_YEARS)
    parser.add_argument("--statement-facts", type=Path, default=DEFAULT_FACTS)
    parser.add_argument("--review", type=Path, default=DEFAULT_REVIEW)
    parser.add_argument("--ppb-entities", type=Path, default=DEFAULT_PPB_ENTITIES)
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    from trust_fund_frontend_exports import read_stage2_csv
    from secretariat_input_corrections import CORRECTIONS, corrected_sha256, source_paths

    fund_years = read_stage2_csv(args.fund_years)
    facts = read_stage2_csv(args.statement_facts)
    review = read_review(args.review, set(fund_years["fund_code"]))
    arwo = match_arwo_rows(load_arwo_rows(), fund_years, review)
    crosswalk = build_crosswalk(fund_years, facts, arwo, review, load_ppb_dimension(args.ppb_entities))
    profile = quality_profile(crosswalk, arwo, {
        "schedule_fund_years": str(args.fund_years),
        "schedule_statement_facts": str(args.statement_facts),
        "arwo_inputs": {str(path): corrected_sha256(path) for path in source_paths()},
        "arwo_reviewed_corrections": str(CORRECTIONS),
        "review_decisions": str(args.review),
        "ppb_entity_dimension": str(args.ppb_entities),
    })
    write_outputs(args.output_dir, crosswalk, profile)
    print(json.dumps(profile["value_coverage"], indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
