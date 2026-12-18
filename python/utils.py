import json
import re
import unicodedata
from pathlib import Path

# CEB Standard I, March 2024, printed pp.6–7, footnote 6: these units
# report through UN. Use only when that year's source has no standalone control.
CEB_SECRETARIAT_REPORTING_UNITS = {
    "DCO", "DESA", "DGACM", "DGC", "DMSPC", "DOS", "DPPA", "DSS",
    "ECA", "ECE", "ECLAC", "ESCAP", "ESCWA", "OCHA", "OCT", "OHCHR",
    "UNCTAD", "UNDRR", "UNISDR", "UNIDIR", "UNRISD", "Tech Bank",
}

ENTITY_MAPPING = {
    "UN": "UN Secretariat",
    "UN-DPO": "Peacekeeping Operations",
    "UN-HABITAT": "UN-Habitat", "UNHABITAT": "UN-Habitat",
    "UNWOMEN": "UN Women", "UN-Women": "UN Women", "UNWTO": "UN Tourism",
    "DPKO": "Peacekeeping Operations",  # Former CEB peacekeeping aggregate code.
    "OHRLLS": "UN-OHRLLS", "POE-CAR": "PoE-CAR", "POE-HAITI": "PoE-Haiti",
    "POE-LIBYA": "PoE-Libya", "POE-SUDAN": "PoE-Sudan", "POE-YEMEN": "PoE-Yemen",
    "POS-SSUDAN": "PoE-S.Sudan", "SRSG-CAAC": "OSRSG-CAAC", "SRSG-SVC": "OSRSG-SVC",
    "SRSG-VAC": "OSRSG-VAC", "OSESG-MYAN": "OSESG-Myanmar", "SESG-MYAN": "OSESG-Myanmar",
    "SESG-HAFRICA": "OSESG-Horn", "SESG-YEMEN": "OSESG-Yemen", "SC-RES1559": "OSESG-SCRES1559",
    "SASG-CYP": "OSASG-Cyprus", "PESG-WSAHARA": "PESG-WS", "OSESG-BDI": "OSESG-FG",
    "GEXP-DRC": "GoE-DRC", "UNGCO": "UNGC", "OVRA": "VRA", "ETHICS": "EO",
    "AOJ": "OAJ", "IM-MYANMAR": "IIMM", "OSET": "ODET", "RCS": "DCO", "UN-RGID": "UNRGID",
    "UNROD": "UNRoD",
}

# Reported generic donor bucket; distinct from calculated "Private Sector (not itemized)".
PRIVATE_DONOR_LABEL = "Private Donors / Private Sector"

# UN/CEB terminology, shared by donor identities and geographic labels.
TAIWAN_NAME = "Taiwan Province of China"
TAIWAN_NAME_ALIASES = dict.fromkeys((
    "Taiwan", "Chinese Taipei", "Taiwan (Chinese Taipei)",
    "Taiwan (Province of China)", "Taiwan (Province of China)***",
    "Taiwan, Province of China", "China, Taiwan Province of China",
), TAIWAN_NAME)

# Explicit CEB contributor aliases; classification is preserved independently.
DONOR_MAPPING = {
    "Noway": "Norway",
    "Kosovo**": "Kosovo",
    # UN terminology (data/un-country-names.json, XKX); trust-fund schedule 2023, p. 264.
    "Republic of Kosovo": "Kosovo",
    **TAIWAN_NAME_ALIASES,
    "GAVI The Vaccine Alliance": "GAVI, The Vaccine Alliance",
    "GAVI, The Vaccine Alliance": "GAVI, The Vaccine Alliance",
    "Gavi Alliance": "GAVI, The Vaccine Alliance",
    "The Global Fund": "The Global Fund",
    "Global Fund to Fight": "The Global Fund",
    "The World Bank Group": "World Bank Group",
    "Multi Donor trust funds": "Multi Donor Trust Funds",
    "Private Donors": PRIVATE_DONOR_LABEL,
    "Private donor": PRIVATE_DONOR_LABEL,
    "Private Sector": PRIVATE_DONOR_LABEL,
    "UNDP": "United Nations Development Programme",
    "BLOOMBERG PHILANTHROPIES": "Bloomberg Philanthropies",
    # ITC 2025 spellings of names that the trust-fund schedules also use.
    "AFRICAN EXPORT IMPORT BANK": "African Export-Import Bank",
    "SWISS CONTACT": "Swisscontact",
    # Same contributor; CEB dropped the channel note from 2019.
    "Global Environment Facility (thru UNDP or UNEP)": "Global Environment Facility",
    # ITC 2025 bilingual spellings of the same organizations.
    "Programme des Nations Unies pour le Développement (PNUD)/The United Nations Development Programme":
        "United Nations Development Programme",
    "Organizacion Internacional para las Migraciones (OIM)/International Organization for Migration":
        "International Organization for Migration",
    "IOM": "International Organization for Migration",
    # The government "Miscellaneous" aggregate; CEB prints its code in 2025.
    "MISC": "Miscellaneous",
}

# CEB contributor aliases that other sources must not share: the trust-fund
# schedules name "United Nations Secretariat" in their own scope. In the CEB
# contributor file it is ITC's assessed share from the UN regular budget, which
# CEB names "United Nations" in 2010-2014 (applied by clean_ceb_donor_name).
CEB_DONOR_MAPPING = {
    "United Nations Secretariat": "United Nations",
}

# These are source-reported aggregates, distinct from calculated balances.
GENERIC_DONORS = {
    "MISC", PRIVATE_DONOR_LABEL, "Multi Donor Trust Funds",
    "Multi Partner Trust Fund Office", "UNDP Administered Trust Funds",
    "Miscellaneous", "Refunds to donors/Miscellaneous",
}

# One reviewed UN name per ISO3 code (data/un-country-names.json): Member
# States as the regular-budget scale roster prints them; other areas by M49.
UN_COUNTRY_NAMES_PATH = Path(__file__).resolve().parents[1] / "data/un-country-names.json"
_UN_COUNTRY_NAMES = json.loads(UN_COUNTRY_NAMES_PATH.read_text(encoding="utf-8"))
MEMBER_STATE_NAMES_BY_ISO3: dict[str, str] = _UN_COUNTRY_NAMES["memberStates"]
OTHER_AREA_NAMES_BY_ISO3: dict[str, str] = _UN_COUNTRY_NAMES["otherAreas"]
UN_COUNTRY_NAMES_BY_ISO3 = {**MEMBER_STATE_NAMES_BY_ISO3, **OTHER_AREA_NAMES_BY_ISO3}
MEMBER_STATE_NAMES = frozenset(MEMBER_STATE_NAMES_BY_ISO3.values())
if len(MEMBER_STATE_NAMES) != 193 or set(MEMBER_STATE_NAMES_BY_ISO3) & set(OTHER_AREA_NAMES_BY_ISO3):
    raise ValueError(f"{UN_COUNTRY_NAMES_PATH} must list 193 distinct Member States apart from other areas")


def name_key(name: str) -> str:
    """Comparison key: Unicode NFC, straight apostrophes, single spaces, no case."""
    text = unicodedata.normalize("NFC", str(name)).replace("\u2019", "'").replace("\u2018", "'")
    return " ".join(text.replace("*", " ").split()).casefold()


# Source spellings of Member State names (scale circulars, peacekeeping
# circulars, CEB, the UN membership page, MPTF, OCHA). Values must be roster
# names. Only unambiguous spellings belong here; source-specific short forms
# (for example OCHA "Korea") stay in that source's reviewed alias file.
MEMBER_STATE_NAME_ALIASES = {
    "Bahamas (The)": "Bahamas",
    "Bolivia": "Bolivia (Plurinational State of)",
    "Bolivia, Plurinational State of": "Bolivia (Plurinational State of)",
    "Cote d'Ivoire": "Côte d'Ivoire",
    "Czech Republic": "Czechia",
    "Democratic Republic of Congo": "Democratic Republic of the Congo",
    "Congo (the Democratic Republic of the)": "Democratic Republic of the Congo",
    "Congo, The Democratic Republic of the": "Democratic Republic of the Congo",
    "Gambia (Republic of The)": "Gambia",
    "Guinea Bissau": "Guinea-Bissau",
    "China (the People's Republic of)": "China",
    "Iran, Islamic Republic of": "Iran (Islamic Republic of)",
    "Iran (Islamic Rep. of)": "Iran (Islamic Republic of)",
    "Islamic Republic of Iran": "Iran (Islamic Republic of)",
    "Iran": "Iran (Islamic Republic of)",
    "Lao PDR": "Lao People's Democratic Republic",
    "Laos": "Lao People's Democratic Republic",
    "Micronesia": "Micronesia (Federated States of)",
    "Micronesia, Federated States of": "Micronesia (Federated States of)",
    "Moldova (Republic of)": "Republic of Moldova",
    "Moldova, Republic of": "Republic of Moldova",
    "Moldova (the Republic of)": "Republic of Moldova",
    "Korea (the Democratic People's Republic of)": "Democratic People's Republic of Korea",
    "Korea (the Republic of)": "Republic of Korea",
    "Naoero": "Nauru",
    "Netherlands (Kingdom of the)": "Netherlands",
    "Republic of Congo": "Congo",
    "Republic of the Sudan": "Sudan",
    "Republic of Yemen": "Yemen",
    "Sudan (the)": "Sudan",
    "Syria": "Syrian Arab Republic",
    "Tanzania (United Republic of)": "United Republic of Tanzania",
    "Tanzania, United Republic of": "United Republic of Tanzania",
    "The former Yugoslav Republic of Macedonia": "North Macedonia",
    "Timor - Leste": "Timor-Leste",
    "Turkey": "Türkiye",
    "United Kingdom": "United Kingdom of Great Britain and Northern Ireland",
    "United Kingdom of Great Britain and Northern Ireland (the)": "United Kingdom of Great Britain and Northern Ireland",
    "United States": "United States of America",
    "United States of America (the)": "United States of America",
    "Venezuela": "Venezuela (Bolivarian Republic of)",
    "Venezuela, Bolivarian Republic of": "Venezuela (Bolivarian Republic of)",
    "Vietnam": "Viet Nam",
    # Review r6b (SEC6B-04): UNODC Open Data for Partnerships and Funding 2023
    # and 2024; UN-Habitat interim statements of contributions (HSP/EB.2024/2).
    "USA": "United States of America",
    "Rep. of Korea": "Republic of Korea",
    "Korea - Republic of": "Republic of Korea",
    "Korea, Republic of": "Republic of Korea",
    "Russian Fed.": "Russian Federation",
    "Utd.Arab Emir.": "United Arab Emirates",
    "Slovak Republic": "Slovakia",
}
_MEMBER_STATE_KEYS = {name_key(name): name for name in MEMBER_STATE_NAMES}
for _alias, _canonical in MEMBER_STATE_NAME_ALIASES.items():
    if _canonical not in MEMBER_STATE_NAMES:
        raise ValueError(f"Member State alias target is not a roster name: {_canonical}")
    _MEMBER_STATE_KEYS.setdefault(name_key(_alias), _canonical)


def _ascii_key(key: str) -> str:
    return unicodedata.normalize("NFKD", key).encode("ascii", "ignore").decode()


# Accents are not a different name ("São Tomé and Príncipe", "Sao Tome and
# Principe"); a folded key must still name one Member State.
_MEMBER_STATE_ASCII_KEYS: dict[str, str] = {}
for _key, _canonical in _MEMBER_STATE_KEYS.items():
    if _MEMBER_STATE_ASCII_KEYS.setdefault(_ascii_key(_key), _canonical) != _canonical:
        raise ValueError(f"Accent-folded Member State spelling is ambiguous: {_key}")


def member_state_name(name: str) -> str | None:
    """Roster name of a Member State spelling, or None for any other name.

    ISO 3166 short names add " (the)" (MPTF: "Niger (the)"); that suffix is
    dropped when the rest is a Member State spelling. Accents are ignored.
    """
    key = _ascii_key(name_key(name))
    if key not in _MEMBER_STATE_ASCII_KEYS and key.endswith(" (the)"):
        key = key[: -len(" (the)")]
    return _MEMBER_STATE_ASCII_KEYS.get(key)


def canonical_member_state_name(name: str) -> str:
    """Roster name of a Member State spelling; fail loudly on any other name."""
    canonical = member_state_name(name)
    if canonical is None:
        raise ValueError(f"Not a reviewed Member State name: {name!r}")
    return canonical


# Reviewed CEB Government-category names (DECISIONS C3, option c).
# Territories and other non-member governments keep "Non-Member State".
NON_MEMBER_GOVERNMENT_NAMES = frozenset(OTHER_AREA_NAMES_BY_ISO3.values()) - {"State of Palestine", "Holy See"}
# Source names in the Government category that are not a State or territory.
# Their source category stays Government; only the status label differs.
NON_STATE_GOVERNMENT_NAMES = frozenset({
    "JUNIOR PROFESSIONAL OFFICERS PROGRAMME", "The Chinese Academy of Engineering",
    "MISC", "Miscellaneous", "Refunds to donors/Miscellaneous",
})


def un_country_name(iso3: str) -> str:
    """Reviewed UN name for an ISO3 code; fail loudly when it is not listed."""
    if iso3 not in UN_COUNTRY_NAMES_BY_ISO3:
        raise ValueError(f"No reviewed UN name for ISO3 {iso3!r}; add it to {UN_COUNTRY_NAMES_PATH}")
    return UN_COUNTRY_NAMES_BY_ISO3[iso3]


# Source short forms of listed non-member areas (trust-fund schedules print
# "Palestine"). Values must be names in data/un-country-names.json.
OTHER_AREA_NAME_ALIASES = {"Palestine": "State of Palestine"}
_UN_COUNTRY_KEYS = {name_key(name): iso3 for iso3, name in UN_COUNTRY_NAMES_BY_ISO3.items()}
for _alias, _canonical in OTHER_AREA_NAME_ALIASES.items():
    if _canonical not in OTHER_AREA_NAMES_BY_ISO3.values():
        raise ValueError(f"Area alias target is not a listed area name: {_canonical}")
    _UN_COUNTRY_KEYS.setdefault(name_key(_alias), _UN_COUNTRY_KEYS[name_key(_canonical)])
# Accents are not a different name ("Curacao", "Curaçao").
_UN_COUNTRY_ASCII_KEYS: dict[str, str] = {}
for _key, _iso3 in _UN_COUNTRY_KEYS.items():
    if _UN_COUNTRY_ASCII_KEYS.setdefault(_ascii_key(_key), _iso3) != _iso3:
        raise ValueError(f"Accent-folded country or area spelling is ambiguous: {_key}")


def canonical_country_name(name: str) -> str:
    """UN name for a Member State or listed area spelling; others unchanged."""
    state = member_state_name(name)
    if state is not None:
        return state
    iso3 = _UN_COUNTRY_ASCII_KEYS.get(_ascii_key(name_key(COUNTRY_NAME_OVERRIDES.get(name, name))))
    return UN_COUNTRY_NAMES_BY_ISO3[iso3] if iso3 else COUNTRY_NAME_OVERRIDES.get(name, name)

AMOUNT_DASHES = frozenset({"-", "–", "—"})
_ZERO_DASH = object()


def parse_accounting_amount(token: str, *, dash: str):
    """Parse a printed amount: thousands commas, accounting parentheses = negative.

    dash says what a printed dash means in the caller's table: "zero" (an
    explicit nil entry) or "unknown" (no figure). Any other text raises.
    Returns an int for whole numbers, else a float; None for an unknown dash.
    """
    if dash not in {"zero", "unknown"}:
        raise ValueError(f"Unknown dash policy: {dash!r}")
    text = token.replace(",", "").replace(" ", "").strip()
    if text in AMOUNT_DASHES:
        return 0 if dash == "zero" else None
    match = re.fullmatch(r"(\()?(-)?(\d+(?:\.\d+)?)(\))?", text)
    if not match or bool(match[1]) != bool(match[4]):
        raise ValueError(f"Not a printed amount: {token!r}")
    value = float(match[3]) if "." in match[3] else int(match[3])
    return -value if (match[1] or match[2]) else value


def repair_mojibake(text: str) -> str:
    """Undo UTF-8 text that was decoded as Latin-1/cp1252 ("CÃ´te" -> "Côte").

    Applied only when the text has the typical marker and the round trip
    decodes cleanly; other text is returned unchanged.
    """
    if "Ã" not in text and "Â" not in text:
        return text
    for encoding in ("cp1252", "latin-1"):
        try:
            return text.encode(encoding).decode("utf-8")
        except (UnicodeEncodeError, UnicodeDecodeError):
            continue
    return text


def clean_donor_name(name: str) -> str:
    """Clean and normalize donor name."""
    # Known source footnote markers are handled by explicit aliases above.
    # Preserve unfamiliar markers and meaningful parenthetical wording.
    cleaned = name.strip()
    # Apply mapping
    return DONOR_MAPPING.get(cleaned, cleaned)


def clean_ceb_donor_name(name: str) -> str:
    """clean_donor_name with the CEB-only contributor aliases."""
    cleaned = clean_donor_name(name)
    return CEB_DONOR_MAPPING.get(cleaned, cleaned)

def parse_amount(amount_str: str | float) -> float:
    if isinstance(amount_str, (int, float)): return float(amount_str)
    cleaned = str(amount_str).replace(",", "").replace(" ", "").strip()
    return 0.0 if cleaned in ("", "-", "N/A", "n/a") else float(cleaned)

def normalize_entity(entity: str) -> str:
    return ENTITY_MAPPING.get(entity, entity)

# TODO: integrate properly with systemchart

def include_ceb_aggregate_entities(entities: list[dict]) -> list[dict]:
    """Merge reference metadata into the entity export, keyed by canonical name."""
    by_name = {normalize_entity(row["entity"]): row.copy() for row in entities}
    reference_path = (
        Path(__file__).resolve().parents[1]
        / "data/references/ceb-aggregate-entities.json"
    )
    references = json.loads(reference_path.read_text(encoding="utf-8"))
    names = [normalize_entity(row["entity"]) for row in references]
    if len(names) != len(set(names)):
        raise ValueError(f"Duplicate CEB aggregate entities in {reference_path}")
    for reference, name in zip(references, names):
        row = by_name.setdefault(name, {})
        row.update(reference)
        row["entity"] = name
    return list(by_name.values())


def apply_system_grouping_corrections(entities: list[dict]) -> list[dict]:
    """Apply the reviewed System Chart grouping corrections.

    Each entry gives the grouping the Airtable fields produce. A change there
    fails here, so the reviewed file must be checked again.
    """
    path = Path(__file__).resolve().parents[1] / "data/system-grouping-corrections.json"
    corrections = json.loads(path.read_text(encoding="utf-8"))["corrections"]
    by_name = {row["entity"]: row for row in entities}
    for correction in corrections:
        name = correction["entity"]
        if not correction.get("citation"):
            raise ValueError(f"System grouping correction for {name} has no citation")
        row = by_name.get(name)
        if row is None:
            raise ValueError(f"System grouping correction: {name} is not in the entity data")
        if row.get("system_grouping") != correction["derived"]:
            raise ValueError(
                f"System grouping correction: {name} is {row.get('system_grouping')!r}, "
                f"not {correction['derived']!r}; review {path.name}"
            )
        row["system_grouping"] = correction["corrected"]
    return entities


# Observed encoding variants and the shared UN terminology aliases.
COUNTRY_NAME_OVERRIDES = {"Cura├ºao": "Curaçao", **TAIWAN_NAME_ALIASES,
                          # OCHA CERF label; CEB and M49 print the State of Palestine.
                          "occupied Palestinian territory": "State of Palestine",
                          # ISO-style MPTF labels for areas that are not Member States.
                          "Palestine, State of": "State of Palestine",
                          "Kosovo (As per UNSCR 1244)": "Kosovo", "Cook Islands (the)": "Cook Islands"}

def normalize_country_name(name: str) -> str:
    return COUNTRY_NAME_OVERRIDES.get(name, name)


# Reviewed geography names: REG = M49 macroregions; SUB = named subregions
# (including intermediate regions used by CEB). The pre-refresh CEB snapshot
# also reports the diagnosed names as SUB. Never infer a level from the parent
# column or fuzzy-match a country: South Africa and Türkiye remain countries.
GEOGRAPHIC_AREA_TYPES = {
    **dict.fromkeys(("Africa", "Americas", "Asia", "Europe", "Oceania"), "REG"),
    **dict.fromkeys((
        "Australia and New Zealand", "Caribbean", "Central America", "Central Asia",
        "Eastern Africa", "Eastern Asia", "Eastern Europe",
        "Latin America and the Caribbean", "Melanesia", "Micronesia", "Middle Africa",
        "Northern Africa", "Northern America", "Northern Europe", "Polynesia",
        "South America", "South-eastern Asia", "Southern Africa", "Southern Asia",
        "Southern Europe", "Sub-Saharan Africa", "Western Africa", "Western Asia",
        "Western Europe",
    ), "SUB"),
}
_GEOGRAPHIC_AREA_NAMES = {name.casefold(): name for name in GEOGRAPHIC_AREA_TYPES}


def canonical_geographic_area(name: str) -> str | None:
    """Conservative whitelist lookup; whitespace/case variants only."""
    return _GEOGRAPHIC_AREA_NAMES.get(" ".join(name.split()).casefold())


# M49 display grouping (data/m49-subregions.json): region of each country and
# parent region of each named area. CEB parents are kept as source notes.
_M49 = json.loads((Path(__file__).resolve().parents[1] / "data/m49-subregions.json").read_text(encoding="utf-8"))
M49_REGION_BY_ISO3 = {iso3: group["region"] for group in _M49["subregions"].values() for iso3 in group["countries"]}
# Kosovo has no own M49 code; CEB reports it in Europe (2022 also once under Asia).
M49_REGION_BY_ISO3.setdefault("XKX", "Europe")
M49_AREA_PARENTS = {
    **{name: group["region"] for name, group in _M49["subregions"].items()},
    # M49 subregions above the intermediate regions listed in the file.
    "Latin America and the Caribbean": "Americas", "Sub-Saharan Africa": "Africa",
    **{name: name for name, kind in GEOGRAPHIC_AREA_TYPES.items() if kind == "REG"},
}
if set(GEOGRAPHIC_AREA_TYPES) - set(M49_AREA_PARENTS):
    raise ValueError(f"Geographic areas without an M49 parent: {sorted(set(GEOGRAPHIC_AREA_TYPES) - set(M49_AREA_PARENTS))}")


# CEB's geographic "UN" code changed scope (DECISIONS C4; review C-09):
# 2012-2017 it includes UN-Habitat; in 2018-2019 it includes peacekeeping.
# (It also includes UN-Habitat in 2011, but Locations starts in 2012: D4.)
GEOGRAPHIC_UN_SCOPE_LABELS = {
    **dict.fromkeys(range(2012, 2018), "UN Secretariat incl. UN-Habitat"),
    **dict.fromkeys((2018, 2019), "UN Secretariat incl. peacekeeping"),
}
# The organization whose expenditure the geographic "UN" code includes in
# those years (keys as normalize_entity gives them).
GEOGRAPHIC_UN_SCOPE_INCLUDES = {
    **dict.fromkeys(range(2012, 2018), "UN-Habitat"),
    **dict.fromkeys((2018, 2019), "Peacekeeping Operations"),
}


def geographic_entity_label(entity: str, year: int) -> str:
    """Year-scoped display label of a CEB geographic reporting entity.

    Display only: the organization key stays the canonical entity name, so
    links (#entity=) and the organization sidebar still resolve.
    """
    if entity == normalize_entity("UN"):
        return GEOGRAPHIC_UN_SCOPE_LABELS.get(int(year), entity)
    return entity


def geographic_entity_labels(entities, year: int) -> dict[str, str]:
    """Display labels that differ from the key, for a record's entities."""
    return {entity: label for entity in entities
            if (label := geographic_entity_label(entity, year)) != entity}
