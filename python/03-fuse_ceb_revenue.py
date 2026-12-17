"""Fuse CEB revenue data from multiple sources into unified contributor breakdown.

Tiered approach:
- 2009-2010: partial non-government donor observations without system controls
- 2011-2020: available named donors + unattributed residual per financing instrument
- 2021 onwards: contributor-type detail, reconciled to entity/instrument controls
"""
import pandas as pd
from pathlib import Path
from revenue_categories import rev_category, UNRESOLVED_FINANCING_CODES
from ceb_data import revenue_controls, select_contributor_reporting_entities, revenue_control_source_codes, join_source_codes, split_source_codes
from utils import normalize_entity
from utils import clean_ceb_donor_name, GENERIC_DONORS

ceb = Path("data/ceb")
clean, fused = ceb / "clean", ceb / "fused"
fused.mkdir(exist_ok=True)

def load(filename: str) -> pd.DataFrame:
    return pd.read_csv(clean / filename)

def load_contrib_mapping() -> tuple[dict, dict]:
    """Load C-code mapping including alt_descriptors for normalization."""
    df = pd.read_csv(ceb / "contrib_types_mapping.csv")
    # `name` is the current CEB category name; `label` is the displayed name.
    # The labels drop CEB's "Other - " prefixes and name C09 by its CEB
    # description, as ENTITY_MAPPING relabels UN and UN-DPO.
    code_to_name = dict(zip(df["code"], df["label"]))
    desc_to_code = dict(zip(df["name"], df["code"]))
    desc_to_code.update(zip(df["label"], df["code"]))
    for _, row in df.iterrows():
        if pd.notna(row.get("alt_descriptors")) and row["alt_descriptors"]:
            for desc in str(row["alt_descriptors"]).split("|"):
                desc_to_code[desc.strip()] = row["code"]
    return code_to_name, desc_to_code

def balance_label(category: str) -> str:
    """Calculated balance of a category: its total less its named contributors."""
    return f"{category} (not itemized)"

def load_rev_type_mapping() -> dict:
    """Load rev_type text -> R-code mapping."""
    # Text descriptions to R-codes
    return {
        "Assessed Contributions": "R01", "Assessed contributions": "R01",
        "Voluntary core (un-earmarked) contributions": "R02",
        "Voluntary non-core (earmarked) contributions": "R03",
        "Revenue from other activities": "R04",
    }

def normalize_rev_type(rt: str, mapping: dict) -> str:
    """Normalize rev_type to R-code."""
    if pd.isna(rt): raise ValueError("Missing financing instrument")
    rt = str(rt).strip()
    if rt.startswith("R") and len(rt) <= 4:
        return rt.upper()
    return mapping[rt]

def normalize_contrib_type(ct: str, desc_to_code: dict) -> str | None:
    """Normalize contrib_type to C-code."""
    if pd.isna(ct): return None
    ct = str(ct).strip()
    if ct.startswith("C") and len(ct) <= 4: return ct
    if ct in ["1", "2"]: return None
    if ct not in desc_to_code:
        raise ValueError(f"Unknown source contributor category: {ct}")
    return desc_to_code[ct]

def get_donor_info(donor_name: str, contrib_code: str | None, code_to_name: dict) -> tuple[str, str, str, bool]:
    """Get normalized donor info: (name, contrib_code, donor_type, is_other)."""
    missing_name = pd.isna(donor_name)
    name = "Unidentified non-government contributors" if missing_name else clean_ceb_donor_name(donor_name)
    is_other = missing_name or name in GENERIC_DONORS
    
    code = contrib_code
    dtype = code_to_name.get(code, "Non-Government") if code else "Non-Government"
    return name, code or "Unknown", dtype, is_other


def align_government_financing(gov: pd.DataFrame, instruments: pd.DataFrame) -> pd.DataFrame:
    """Take a government row's financing type from the financing-instrument file.

    Two CEB files give the same government detail. When one government's
    amount is equal in both files but the financing type differs (UNITAR 2023:
    R04C in the donor file, R03E in the financing-instrument file and in the
    printed T2A), the financing-instrument file wins. Each corrected row must
    match exactly one row of that file; anything else fails loudly.
    """
    gov = gov.copy()
    if instruments.empty:
        return gov  # No second source to compare (reduced test inputs).
    detail = instruments[instruments.contributor_type == "C01"].copy()
    detail["entity"] = detail.entity.map(normalize_entity).replace({"DPO": normalize_entity("UN-DPO")})
    detail["rev_code"] = detail.revenue_code.map(lambda code: canonical_code(code))
    entity = gov.entity.map(normalize_entity)
    years = set(detail.calendar_year)
    keys = ["calendar_year", "entity", "donor"]
    left = gov.assign(entity=entity, donor=gov.government_donor)[gov.calendar_year.isin(years)]
    right = detail.rename(columns={"contributor_name": "donor"})
    by_type = lambda frame: frame.groupby(keys + ["rev_code"]).amount.sum().round(2)
    totals = lambda frame: frame.groupby(keys).amount.sum().round(2)
    same_total = totals(left).subtract(totals(right)).abs() < 1
    split = by_type(left).subtract(by_type(right), fill_value=0)
    split = split[split.abs() >= 1]
    changed = []
    for key in sorted({index[:3] for index in split.index}):
        if not same_total.get(key, False):
            continue
        rows = left[(left.calendar_year == key[0]) & (left.entity == key[1]) & (left.donor == key[2])]
        for index, row in rows.iterrows():
            match = right[(right.calendar_year == key[0]) & (right.entity == key[1]) & (right.donor == key[2])
                          & ((right.amount - row.amount).abs() < 1)]
            codes = set(match.rev_code)
            if len(codes) != 1:
                raise ValueError(f"Government financing type differs between CEB files without a unique match: {key} {row.amount}")
            code = codes.pop()
            if code != row.rev_code:
                gov.loc[index, "rev_code"] = code
                changed.append((key, row.rev_code, code, row.amount))
    if changed:
        print(f"Government financing types taken from the financing-instrument file: {len(changed)} rows, "
              f"{sorted({(key[0], key[1]) for key, *_ in changed})}")
    return gov


def align_government_category_financing(contrib_type: pd.DataFrame, instruments: pd.DataFrame) -> pd.DataFrame:
    """Same rule for the Government (C01) category totals of revenue_contrib_type.csv.

    When an organization-year's C01 total equals the financing-instrument
    file's government total but the split by financing type differs, take the
    split from the financing-instrument file (UNITAR 2023). When the totals
    differ, coverage differs, so the source split is kept and listed.
    """
    if instruments.empty:
        return contrib_type
    detail = instruments[instruments.contributor_type == "C01"].copy()
    detail["entity"] = detail.entity.map(normalize_entity).replace({"DPO": normalize_entity("UN-DPO")})
    detail["rev_code"] = detail.revenue_code.map(canonical_code)
    years = set(detail.calendar_year) & set(contrib_type.calendar_year)
    government = contrib_type[(contrib_type.contrib_type == "C01") & contrib_type.calendar_year.isin(years)]
    keys = ["calendar_year", "entity"]
    left = government.groupby(keys + ["rev_code"]).amount.sum()
    right = detail.groupby(keys + ["rev_code"]).amount.sum()
    split = left.subtract(right, fill_value=0)
    # Rounded source cells differ by a few dollars; a financing-type
    # disagreement moves at least USD 1,000 between types.
    reported = {key[:2] for key in left.index}
    changed = sorted({key[:2] for key in split[split.abs() >= 1000].index} & reported)
    replacements = []
    for year, entity in changed:
        mine = government[(government.calendar_year == year) & (government.entity == entity)]
        theirs = detail[(detail.calendar_year == year) & (detail.entity == entity)]
        if abs(mine.amount.sum() - theirs.amount.sum()) >= 1000:
            print(f"Government category totals differ between CEB files; source split kept: {year} {entity} "
                  f"{mine.amount.sum():.0f} vs {theirs.amount.sum():.0f}")
            continue
        template = mine.iloc[0]
        for code, amount in theirs.groupby("rev_code").amount.sum().items():
            replacements.append({**template.to_dict(), "rev_code": code, "amount": amount,
                                 "rev_type": "financing-instrument file"})
        contrib_type = contrib_type.drop(mine.index)
        print(f"Government category financing split taken from the financing-instrument file: {year} {entity}")
    return pd.concat([contrib_type, pd.DataFrame(replacements)], ignore_index=True) if replacements else contrib_type


def drop_secretariat_unit_duplicates(gov: pd.DataFrame, nongov: pd.DataFrame, contrib_type: pd.DataFrame,
                                     desc_to_code: dict) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Drop Secretariat-unit rows that the UN's own rows already contain.

    Unit rows ("UN-UNDRR", ...) count under the UN Secretariat. Where CEB
    reports a contributor-category control for the UN and the rows labelled
    `UN` alone already equal it (within USD 1), the unit rows of that category
    and financing type repeat amounts inside the UN rows (2025: European
    Union and private-sector rows of UNDRR, UNIDIR, UNRISD and the Technology
    Bank, USD 5.20 million). Unit rows of other categories fill the category
    (2025: World Bank Group, Asian Development Bank, MPTF Office).
    """
    secretariat = normalize_entity("UN")
    if gov.empty and nongov.empty:
        return gov, nongov
    gov_codes = gov.get("contrib_type", pd.Series("Government", index=gov.index)).map(
        lambda value: normalize_contrib_type(value, desc_to_code))
    parts = [(gov, gov_codes), (nongov, nongov["contrib_code"])]
    unit = [(frame.entity == secretariat) & (frame.source_entity.map(normalize_entity) != secretariat)
            for frame, _ in parts]
    controls = contrib_type[contrib_type.entity == secretariat].groupby(
        ["calendar_year", "contrib_type", "rev_code"]).amount.sum()
    own = pd.concat([frame.loc[(frame.entity == secretariat) & ~is_unit, ["calendar_year", "rev_code", "amount"]]
                     .assign(code=codes) for (frame, codes), is_unit in zip(parts, unit)])
    own = own.groupby(["calendar_year", "code", "rev_code"]).amount.sum()
    result, dropped = [], []
    for (frame, codes), is_unit in zip(parts, unit):
        keys = list(zip(frame.calendar_year, codes, frame.rev_code))
        duplicate = pd.Series([bool(flag) and key in controls.index and abs(controls[key] - own.get(key, 0.0)) < 1
                               for flag, key in zip(is_unit, keys)], index=frame.index, dtype=bool)
        dropped.append(frame[duplicate])
        result.append(frame[~duplicate].copy())
    dropped = pd.concat(dropped)
    if len(dropped):
        print(f"Secretariat-unit rows already inside the UN rows, not counted again: {len(dropped)} rows, "
              f"{ {int(y): round(float(a), 2) for y, a in dropped.groupby('calendar_year').amount.sum().items()} }")
    return result[0], result[1]


def canonical_code(code: str) -> str:
    canonical = {"Assessed": "R01", "Voluntary un-earmarked": "R02", "Voluntary earmarked": "R03", "Other": "R04"}
    return "" if code in UNRESOLVED_FINANCING_CODES else canonical[rev_category(code)]


def fuse_revenue():
    code_to_name, desc_to_code = load_contrib_mapping()
    rev_type_map = load_rev_type_mapping()
    
    revenue = revenue_controls(load("revenue.csv")).rename(columns={"agency": "entity"})
    gov = load("revenue_government_donors.csv")
    gov["rev_code"] = gov["rev_type"].apply(lambda x: normalize_rev_type(x, rev_type_map))
    
    nongov = load("revenue_non_gov_donors.csv")
    nongov["source_row"] = nongov.index + 2
    gov["source_row"] = gov.index + 2
    # Rows withheld by a reviewed correction (step 02) are unknown, but not
    # source blanks: count them apart and list them for the exports.
    withheld_rows = load("withheld_rows.csv")
    for frame, filename in ((gov, "revenue_government_donors.csv"), (nongov, "revenue_non_gov_donors.csv")):
        marked = withheld_rows[withheld_rows.file == filename].set_index("source_row").correction_id
        frame["withheld_by"] = frame.source_row.map(marked)
        if frame.loc[frame.withheld_by.notna(), "amount"].notna().any():
            raise ValueError(f"Withheld rows of {filename} still have amounts")
    withheld_records = []
    nongov["contrib_code"] = nongov["contrib_type"].apply(lambda x: normalize_contrib_type(x, desc_to_code))
    nongov["rev_code"] = nongov["rev_type"].apply(lambda x: normalize_rev_type(x, rev_type_map))
    
    contrib_type = load("revenue_contrib_type.csv")
    unknown = set(contrib_type["contrib_type"].dropna()) - set(code_to_name)
    unknown.update(set(nongov["contrib_code"].dropna()) - set(code_to_name))
    if unknown:
        raise ValueError(f"Unknown CEB contributor codes: {sorted(unknown)}")
    
    # Reconcile at the four financing instruments: donor sources do not all
    # retain the detailed R-subtype, so subtype-level residuals would be false precision.
    revenue["rev_code"] = revenue["rev_type"].map(lambda value: normalize_rev_type(value, rev_type_map))
    contrib_type["rev_code"] = contrib_type["rev_type"].map(lambda value: normalize_rev_type(value, rev_type_map))
    # Keep each detail row's CEB entity code as printed; control codes come
    # from the raw revenue file, because the clean one is already renamed.
    for frame in [gov, nongov, contrib_type]:
        frame["source_entity"] = frame["entity"].astype(str)
    control_codes = revenue_control_source_codes()
    for frame in [revenue, gov, nongov, contrib_type]:
        frame["entity"] = frame["entity"].map(normalize_entity)
        frame["rev_code"] = frame["rev_code"].map(canonical_code)
    instruments = load("revenue_by_financing_instruments_and_government_contributors.csv")
    gov = align_government_financing(gov, instruments)
    contrib_type = align_government_category_financing(contrib_type, instruments)
    control_years = set(revenue["calendar_year"])
    years = sorted(control_years | set(nongov["calendar_year"]))
    reporting_controls = revenue.rename(columns={"entity": "agency"})
    early_nongov = nongov[~nongov.calendar_year.isin(control_years)].copy()
    gov, nongov, contrib_type = [select_contributor_reporting_entities(
        frame[frame.calendar_year.isin(control_years)], "entity", reporting_controls)
        for frame in (gov, nongov, contrib_type)]
    gov, nongov = drop_secretariat_unit_duplicates(gov, nongov, contrib_type, desc_to_code)
    nongov = pd.concat([nongov, early_nongov], ignore_index=True)
    results = []
    keys = set(map(tuple, revenue[["calendar_year", "entity"]].to_numpy()))
    keys.update(map(tuple, early_nongov[["calendar_year", "entity"]].to_numpy()))
    for year, entity in sorted(keys):
        controls = revenue[(revenue.calendar_year == year) & (revenue.entity == entity)]
        rows = []
        entity_control_codes = control_codes.get((int(year), entity), set())
        def codes_of(selected):
            return set().union(*(split_source_codes(r["source_entity_codes"]) for r in selected))
        def add(code, rev, name, amount, kind, dtype=None, source=None, source_file=None, codes=None, missing=0, withheld=0):
            if pd.isna(amount):
                return
            # A reported zero is an observation, not missing coverage. Suppress
            # only floating-point-zero calculated balances.
            if kind == "calculated_balance" and abs(amount) < 0.000001:
                return
            source = source if source is not None else {}
            rows.append({"entity": entity, "year": year, "contrib_code": code,
                         "rev_type": rev, "donor_type": dtype or code_to_name.get(code, "Unattributed"),
                         "donor_name": name, "amount": float(amount), "record_kind": kind,
                         "is_other": kind == "calculated_balance", "financing_resolved": bool(rev),
                         "source_donor_name": source.get("government_donor", source.get("donor")),
                         "source_contrib_type": source.get("contrib_type"),
                         "source_rev_type": source.get("rev_type"),
                         "source_row": source.get("source_row"), "source_file": source_file,
                         "source_entity_codes": join_source_codes(codes if codes is not None else [source["source_entity"]]),
                         # Blank source cells behind a calculated figure: it is partial.
                         "missing_source_cells": int(missing),
                         # Rows withheld by a reviewed correction behind this balance.
                         "withheld_source_cells": int(withheld)})
        g = gov[(gov["calendar_year"] == year) & (gov["entity"] == entity)]
        n = nongov[(nongov["calendar_year"] == year) & (nongov["entity"] == entity)]
        for _, row in g.dropna(subset=["amount"]).iterrows():
            name = clean_ceb_donor_name(row["government_donor"])
            code = normalize_contrib_type(row.get("contrib_type", "Government"), desc_to_code)
            if code is None:
                raise ValueError(f"Unknown government source category: {row.get('contrib_type')}")
            kind = "reported_aggregate" if name in GENERIC_DONORS else "reported_named"
            add(code, row["rev_code"], name, row["amount"], kind, source=row,
                source_file="revenue_government_donors.csv")
        for _, row in n.dropna(subset=["amount"]).iterrows():
            name, code, dtype, aggregate = get_donor_info(row.get("donor"), row.get("contrib_code"), code_to_name)
            add(code, row["rev_code"], name, row["amount"],
                "reported_aggregate" if aggregate else "reported_named", dtype, row,
                "revenue_non_gov_donors.csv")
        if year >= 2021:
            ct = contrib_type[(contrib_type["calendar_year"] == year) & (contrib_type["entity"] == entity)]
            # Presence of detail is checked across financing types for this
            # organization/year, including zero, blank and unresolved records.
            # A net-zero breakdown is still a breakdown.
            detailed_categories = set(n["contrib_code"].dropna())
            detailed_categories.update(
                normalize_contrib_type(value, desc_to_code)
                for value in g.get("contrib_type", pd.Series("Government", index=g.index))
            )
            for (code, rev), group in ct.groupby(["contrib_type", "rev_code"]):
                # Contributor-category controls supply identity detail, never
                # override the authoritative entity/instrument control below.
                named_rows = [r for r in rows if r["contrib_code"] == code and r["rev_type"] == rev]
                named = sum(r["amount"] for r in named_rows)
                group_codes = set(group["source_entity"])
                category = code_to_name.get(code, code)
                total = group["amount"].sum(min_count=1)
                blanks = int(group["amount"].isna().sum())
                if code in detailed_categories:
                    add(code, rev, balance_label(category), total - named, "calculated_balance",
                        codes=group_codes | codes_of(named_rows), missing=blanks)
                else:
                    # Without contributor detail this is the reported category
                    # total itself, rather than a remainder within the category.
                    add(code, rev, category, total, "reported_aggregate",
                        source={"contrib_type": code, "rev_type": rev},
                        source_file="revenue_contrib_type.csv", codes=group_codes, missing=blanks)
        amounts = controls.groupby("rev_code")["amount"].sum().to_dict()
        # Blank control cells and blank donor cells leave the balance partial.
        unknown_detail = pd.concat([g[g["amount"].isna()], n[n["amount"].isna()]])
        blank_detail = unknown_detail[unknown_detail.withheld_by.isna()]
        withheld_detail = unknown_detail[unknown_detail.withheld_by.notna()]
        detail_blanks = len(blank_detail)
        detail_blanks_by_rev = blank_detail.groupby("rev_code").size().to_dict() if detail_blanks else {}
        withheld_by_rev = withheld_detail.groupby("rev_code").size().to_dict() if len(withheld_detail) else {}
        for _, row in withheld_detail.iterrows():
            is_gov = "government_donor" in row and pd.notna(row.get("government_donor"))
            name = clean_ceb_donor_name(row["government_donor"]) if is_gov else get_donor_info(row.get("donor"), row.get("contrib_code"), code_to_name)[0]
            code = normalize_contrib_type(row.get("contrib_type", "Government"), desc_to_code) if is_gov else row.get("contrib_code")
            withheld_records.append({"year": year, "entity": entity, "donor_name": name,
                                     "donor_type": code_to_name.get(code, code), "rev_type": row["rev_code"],
                                     "source_row": int(row["source_row"]), "correction_id": row["withheld_by"]})
        control_blanks = controls.groupby("rev_code")["missing_cells"].sum().to_dict() if "missing_cells" in controls else {}
        if year in control_years:
            if any(not r["financing_resolved"] for r in rows):
                # Preserve known donor amounts without guessing their financing
                # allocation. The remaining unattributed balance is unresolved
                # too; organization-level financing controls remain separate.
                residual = sum(amounts.values()) - sum(r["amount"] for r in rows)
                add("Unknown", "", "Unattributed", residual, "calculated_balance", "Unattributed",
                    codes=entity_control_codes | codes_of(rows), missing=detail_blanks + sum(control_blanks.values()),
                    withheld=len(withheld_detail))
            else:
                for rev in sorted(set(amounts) | {r["rev_type"] for r in rows}):
                    rev_rows = [r for r in rows if r["rev_type"] == rev]
                    residual = amounts.get(rev, 0) - sum(r["amount"] for r in rev_rows)
                    add("Unknown", rev, "Unattributed", residual, "calculated_balance", "Unattributed",
                        codes=entity_control_codes | codes_of(rev_rows), missing=detail_blanks_by_rev.get(rev, 0) + control_blanks.get(rev, 0),
                        withheld=withheld_by_rev.get(rev, 0))
        results.extend(rows)

    df = pd.DataFrame(results)
    df = df.sort_values(["year", "entity", "donor_type", "rev_type", "amount"], ascending=[True, True, True, True, False])
    validate(df, revenue, years)
    df.to_csv(fused / "revenue_by_contributor.csv", index=False)
    withheld = pd.DataFrame(withheld_records, columns=["year", "entity", "donor_name", "donor_type", "rev_type",
                                                       "source_row", "correction_id"])
    if len(withheld) != len(withheld_rows):
        raise ValueError(f"{len(withheld_rows)} withheld source rows, {len(withheld)} listed for the exports")
    withheld.to_csv(fused / "withheld_contributions.csv", index=False)
    print(f"Wrote {len(df)} rows to {fused / 'revenue_by_contributor.csv'}")
    
    return df

def validate(df: pd.DataFrame, revenue: pd.DataFrame, years: list):
    """Run validation assertions on fused data."""
    print("\n=== Validation ===")
    
    controlled = df[df.year.isin(revenue.calendar_year.unique())]
    totals = revenue.groupby(["calendar_year", "entity"]).amount.sum()
    actual_totals = controlled.groupby(["year", "entity"]).amount.sum()
    totals.index.names = actual_totals.index.names
    assert actual_totals.subtract(totals, fill_value=0).abs().max() < 0.01
    unresolved = set(map(tuple, controlled.loc[~controlled.financing_resolved, ["year", "entity"]].to_numpy()))
    controls = revenue[revenue["calendar_year"].isin(years)].groupby(["calendar_year", "entity", "rev_code"])["amount"].sum()
    actual = controlled[controlled.financing_resolved].groupby(["year", "entity", "rev_type"])["amount"].sum()
    controls = controls[[key[:2] not in unresolved for key in controls.index]]
    actual = actual[[key[:2] not in unresolved for key in actual.index]]
    controls.index.names = actual.index.names
    difference = actual.subtract(controls, fill_value=0)
    assert difference.empty or difference.abs().max() < 0.01, difference[difference.abs() >= 0.01].to_dict()
    assert df["amount"].notna().all(), "Missing fused amounts"
    assert set(years) == set(df["year"].unique()), "Missing years"
    print(f"\nAll {len(years)} years validated.")

if __name__ == "__main__":
    fuse_revenue()
