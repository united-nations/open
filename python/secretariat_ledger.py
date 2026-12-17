"""Annual-report occurrences: exact amounts, orthogonal classifications, no joins on money."""
from __future__ import annotations
import json
from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from utils import ENTITY_MAPPING, normalize_entity
from trust_fund_entity_crosswalk import normalize_fund_name
from secretariat_input_corrections import corrected_dict_rows, corrected_sha256

INPUTS = [Path("data/un-secretariat-expenses.csv"),
          *[Path(f"data/un-secretariat-expenses-{y}.csv") for y in (2024, 2025)]]
FAMILIES = {
    "programme": "Programme budget", "peacekeeping": "Peacekeeping budget",
    "irmct": "IRMCT assessed budget", "trust_funds": "Trust funds",
    "treaty": "Treaty/convention financing",
    "unitemized": "Unitemized extrabudgetary resources",
    "unresolved": "Unresolved convention identity",
}
SOURCES = {"Regular assessed": "regular_budget", "Other Assessed": "other_assessed",
           "Voluntary": "extrabudgetary"}
MISSION = {"A/74/736", "A/75/786", "A/76/717", "A/77/779", "A/78/726", "A/79/788", "A/80/643"}
SUPPORT = {"A/74/743", "A/75/656", "A/76/596", "A/77/631", "A/78/638", "A/79/680", "A/80/631"}
# IRMCT documents that print the expenditure of a year (data/secretariat-
# expenses-reviewed-corrections.json): budget reports, and for 2025 the audited
# statements (A/81/5/Add.15, statement V, actual expenditure on budget basis).
IRMCT = {"A/75/383", "A/76/411", "A/77/528", "A/78/534", "A/79/555", "A/80/505", "A/81/5/Add.15"}
# Reviewed rows whose amount is expenditure that a budget document prints in
# Swiss francs, divided by the rate that the row note states. The rate must be
# the reviewed rate of the expenditure year (data/itc-chf-expenditure-rates.json;
# python/reconcile_arwo_chf_rates.py fails the build otherwise):
# (entity code, year, SOURCE_TYPE) -> (REFERENCE as the input cites it, source).
CONVERTED_EXPENDITURE = {
    ("ITC", 2019, "Voluntary"): ("A/75/6", "A/75/6 (Sect. 13), table 13.3"),
    ("ITC", 2020, "Voluntary"): ("A/76/6", "A/76/6 (Sect. 13), table 13.4"),
    ("ITC", 2021, "Voluntary"): ("A/77/6", "A/77/6 (Sect. 13)"),
    ("ITC", 2022, "Voluntary"): ("A/78/6", "A/78/6 (Sect. 13)"),
    ("ITC", 2023, "Voluntary"): ("A/79/6", "A/79/6 (Sect. 13)"),
    ("ITC", 2024, "Voluntary"): ("A/80/6", "A/80/6 (Sect. 13), table 13.4"),
    ("ITC", 2025, "Voluntary"): ("A/81/6", "A/81/6 (Sect. 13)"),
}
# 2025 regular-budget rows add up to less than the A/81/6 (Introduction)
# section totals: a preliminary extract (DECISION S2 keeps the values).
PRELIMINARY_REGULAR_BUDGET_YEARS = {2025}


def unreconciled_sections() -> dict[tuple[int, str], dict]:
    """Regular-budget sections whose rows do not add up to the printed
    Introduction total (reviewed list; DECISION S2 keeps the values). Their rows
    must not be labelled as the cited document's expenditure."""
    reviewed = json.loads((Path(__file__).resolve().parents[1]
                           / "data/secretariat-overview-reviewed-differences.json").read_text())
    return {(r["year"], r["key"]): r for r in reviewed["differences"]
            if r["check"] == "regular_budget_section" and r["status"] in {"decision_S2", "open"}
            and r["year"] not in PRELIMINARY_REGULAR_BUDGET_YEARS}


def read_json(path: str) -> dict:
    return json.loads(Path(path).read_text())


def funding(row: dict, arrangements: dict) -> dict:
    source, reference = row["SOURCE_TYPE"], row["REFERENCE"]
    if source == "Voluntary":
        return arrangements[normalize_fund_name(row["NOTE"])]
    if source == "Regular assessed":
        family = "programme"
    elif source == "Other Assessed" and reference in MISSION | SUPPORT:
        family = "peacekeeping"
    elif source == "Other Assessed" and reference in IRMCT and normalize_entity(row["ENTITY"]) == "MICT":
        family = "irmct"
    else:
        raise ValueError(f"Unclassified financing: {source} / {reference}")
    return {"id": family, "family": family, "label": FAMILIES[family],
            "subtype": "budget", "evidence": f"Annual-report source: {source}; {reference}"}


def amount_basis(code: str, year: int, raw: dict) -> dict:
    """What the amount measures, for every record (no record is left unlabelled)."""
    source, reference = raw["SOURCE_TYPE"], raw["REFERENCE"]
    rule = CONVERTED_EXPENDITURE.get((code, year, source))
    if rule is not None:
        cited, document = rule
        if reference != cited:
            raise ValueError(f"{code} {year}: input cites {reference}, reviewed {cited}; review the rule")
        return {"amountBasis": "converted_expenditure", "basisSource": document}
    if source == "Voluntary":
        if not reference.startswith("Financial Statement"):
            raise ValueError(f"{code} {year}: voluntary row cites {reference}; add a reviewed basis")
        return {"amountBasis": "financial_statement_expenses", "basisSource": reference}
    if source == "Regular assessed":
        if year in PRELIMINARY_REGULAR_BUDGET_YEARS:
            # Review r6b (SEC6B-07): the amounts are the compilation's own
            # (accounting extract in cents), not the figures printed in the
            # document that the compilation cites.
            return {"amountBasis": "preliminary_expenditure",
                    "basisSource": (f"UN Secretariat annual-report compilation for {year}: preliminary "
                                    f"regular-budget expenditure (the compilation cites {reference})")}
        entry = UNRECONCILED.get((year, raw.get("SECTION_ID")))
        if entry is not None and (not entry.get("entities") or raw["ENTITY"] in entry["entities"]):
            return {"amountBasis": "unreconciled_expenditure",
                    "basisSource": (f"{reference} (not equal: the section {raw['SECTION_ID']} rows add up to "
                                    f"{entry['difference']:+,} US dollars against the printed section total)")}
        return {"amountBasis": "budget_document_expenditure", "basisSource": reference}
    if reference in MISSION | SUPPORT:
        return {"amountBasis": "performance_report_expenditure", "basisSource": reference}
    if reference in IRMCT:
        # A/80/505 prints the 2025 appropriation, not 2025 expenditure.
        if year == 2025 and reference != "A/81/5/Add.15":
            raise ValueError(f"{code} 2025: cites {reference}; the 2025 expenditure is in A/81/5/Add.15")
        return {"amountBasis": "budget_document_expenditure", "basisSource": reference}
    raise ValueError(f"{code} {year}: no amount basis for {source} / {reference}")


UNRECONCILED = unreconciled_sections()


def financial_year(year: int, raw: dict) -> str:
    """July-June label for peacekeeping rows; the input prints only the ending
    year for 2020/21 and 2021/22 (keyed by the year in which the period ends)."""
    if raw["SOURCE_TYPE"] == "Other Assessed" and raw["REFERENCE"] in MISSION | SUPPORT:
        label = f"{year - 1}/{str(year)[-2:]}"
        if raw["FINANCIAL_YEAR"] not in {label, str(year)}:
            raise ValueError(f"{raw['ENTITY']} {year}: unexpected FINANCIAL_YEAR {raw['FINANCIAL_YEAR']}")
        return label
    if raw["FINANCIAL_YEAR"] != str(year):
        raise ValueError(f"{raw['ENTITY']} {year}: unexpected FINANCIAL_YEAR {raw['FINANCIAL_YEAR']}")
    return str(year)


def exact_amount(text: str) -> str:
    """The input amount as a decimal string, without binary float noise
    ("-349377.05000000005" -> "-349377.05"). Real sub-cent precision stays."""
    value = Decimal(text)
    cents = value.quantize(Decimal("0.01"))
    return str(cents) if abs(value - cents) < Decimal("1e-6") and value != cents else text


def check_entity_spelling(code: str) -> None:
    """An entity code that differs from a mapping key only in letter case would
    become a second entity (SASG-Cyp / SASG-CYP): fail instead."""
    folded = {key.casefold(): key for key in ENTITY_MAPPING}
    key = folded.get(code.casefold())
    if key is not None and key != code and code not in ENTITY_MAPPING.values():
        raise ValueError(f"Entity code {code!r} differs from {key!r} only in case; correct the input")


def cell_basis(rows: list[dict]) -> dict:
    bases = {r["amountBasis"] for r in rows}
    # A cell with some rows not equal to the cited document is not equal as a whole.
    if bases == {"budget_document_expenditure", "unreconciled_expenditure"}:
        bases = {"unreconciled_expenditure"}
    if len(bases) != 1:
        raise ValueError(f"Cell mixes amount bases: {sorted(bases)}")
    return {"amountBasis": bases.pop(),
            "basisSource": "; ".join(sorted({r["basisSource"] for r in rows}))}


def resolve_records() -> tuple[list[dict], dict, dict]:
    taxonomy = read_json("data/secretariat-overview-classification.json")
    arrangements = read_json("data/secretariat-funding-arrangements.json")
    spm = read_json("data/references/spm-catalogue.json")["records"]
    records, snapshots = [], {}
    for path in INPUTS:
        # The compiled input with the reviewed corrections applied
        # (data/secretariat-expenses-reviewed-corrections.json).
        digest = corrected_sha256(path)
        snapshots[path.name] = digest
        source_rows = corrected_dict_rows(path)
        for ordinal, raw in enumerate(source_rows, 1):
            check_entity_spelling(raw["ENTITY"])
            if "check" in raw["NOTE"].casefold().split():
                raise ValueError(f"{path.name}:{ordinal + 1}: internal check note in the input: {raw['NOTE']!r}")
            code, year = normalize_entity(raw["ENTITY"]), int(raw["YEAR"])
            entity = taxonomy["entities"][code].copy()
            overrides = [o for o in taxonomy["source_identity_overrides"] if
                         o["original_code"] == raw["ENTITY"] and o["first"] <= year <= o["last"]]
            assert len(overrides) <= 1, "Ambiguous dated identity"
            if overrides:
                entity.update(overrides[0])
            dated = [o for o in taxonomy["dated_reporting_labels"] if
                     o["code"] == code and o["first"] <= year <= o["last"]]
            assert len(dated) <= 1, "Ambiguous budget reporting identity"

            assert taxonomy["period"]["first"] <= year <= taxonomy["period"]["last"]
            arrangement = funding(raw, arrangements)
            membership = [r for r in spm if r["reportingYear"] == year and
                          (r["shortLabel"] == dated[0]["budget_code"] if dated else
                           r["entityId"] == entity["entity_id"]) and r["disposition"] == "named_member"]
            records.append({
                "id": f"{digest}:{ordinal}", "input": path.name, "ordinal": ordinal,
                "year": year, "financial_year": financial_year(year, raw),
                "original_code": raw["ENTITY"], "code": code, "entity_id": entity["entity_id"],
                "name": entity["name"], "group": entity["group"], "group_basis": entity["basis"],
                "budgetary_spm": (True if membership else False if entity["group"] != "spm" or code in {"UNOAU", "UNSCO"} else None),
                "budgetary_spm_status": ("named_source_row" if membership else
                    "outside_spm_budget_group" if entity["group"] != "spm" or code in {"UNOAU", "UNSCO"} else
                    "no_named_same_year_evidence"),
                "budget_reporting_identity": ({"id": membership[0]["entityId"], "name": membership[0]["canonicalName"],
                    "edition": membership[0]["edition"], "reportingYear": year,
                    "qualification": "Dated budget reporting label; does not establish operational succession date"} if membership else None),
                "identity_status": ("historical_source_context" if overrides else entity["identity_status"]),
                "spm_evidence": [r["source"].get("citationId") for r in membership],
                "priority_area": raw["PRIORITY_AREA"], "source_type": raw["SOURCE_TYPE"],
                "funding_source": SOURCES[raw["SOURCE_TYPE"]],
                "reference": raw["REFERENCE"], "note": raw["NOTE"],
                "amount_exact": exact_amount(raw["AMOUNT"]), "amount": float(Decimal(raw["AMOUNT"])),
                "arrangement": arrangement,
                **amount_basis(code, year, raw),
            })
    assert len({r["id"] for r in records}) == len(records)
    for (code, year, source), (_, document) in CONVERTED_EXPENDITURE.items():
        if not any(r["code"] == code and r["year"] == year and r["source_type"] == source for r in records):
            raise ValueError(f"Converted-expenditure rule matches no row: {code} {year} {source} ({document})")
    return records, taxonomy, snapshots


def exact_total(records: list[dict]) -> Decimal:
    return sum((Decimal(r["amount_exact"]) for r in records), Decimal(0))


def build_overview(year: int, records: list[dict], taxonomy: dict, snapshots: dict) -> dict:
    entities = []
    by_code = defaultdict(list)
    for row in records:
        by_code[row["code"]].append(row)
    for code, rows in sorted(by_code.items()):
        grouped = defaultdict(list)
        for row in rows:
            grouped[(row["priority_area"], row["funding_source"])].append(row)
        cells = [{"priority_area": p, "funding_source": s, "amount": float(exact_total(rs)),
                  "amount_exact": str(exact_total(rs)), "record_ids": [r["id"] for r in rs],
                  **cell_basis(rs)}
                 for (p, s), rs in sorted(grouped.items())]
        total = exact_total(rows)
        priorities = {p: exact_total([r for r in rows if r["priority_area"] == p]) for p, _ in grouped}
        assert sum((Decimal(c["amount_exact"]) for c in cells), Decimal(0)) == total
        entities.append({
            "code": code, "name": rows[0]["name"], "entity_id": rows[0]["entity_id"],
            "total": float(total), "amount_exact": str(total),
            "primary_priority": max(priorities, key=priorities.get),
            "split_across_priorities": True, "group": rows[0]["group"],
            "group_basis": rows[0]["group_basis"], "cells": cells,
        })
    total = exact_total(records)
    rounded = total.quantize(Decimal("0.01"))
    return {"meta": {
        "schema_version": 2, "year": year, "currency": "USD", "measure": "expenses",
        "total": float(total), "amount_exact": str(total), "display_total": str(rounded),
        "rounding_difference": str(rounded - total), "input_snapshots": snapshots,
        "priorities": sorted({r["priority_area"] for r in records}),
        "funding_sources": list(SOURCES.values()), "funding_families": FAMILIES,
        "groups": taxonomy["groups"], "classification_note": taxonomy["classification_note"],
        "source": {"label": "Annual Report on the Work of the Organization — expenditure",
                   "url": "https://www.un.org/annualreport/"}},
        "entities": entities, "records": records}


def export_overviews() -> None:
    records, taxonomy, snapshots = resolve_records()
    for year in sorted({r["year"] for r in records}):
        payload = build_overview(year, [r for r in records if r["year"] == year], taxonomy, snapshots)
        Path(f"public/data/secretariat-overview-{year}.json").write_text(
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"Resolved {len(records)} annual-report occurrences exactly once")


if __name__ == "__main__":
    export_overviews()
