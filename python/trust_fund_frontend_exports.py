"""Export validated trust-fund schedules into compact frontend datasets.

The entity view uses current-period ``Total expenses``.  The contributor view
uses named rows preceding the printed voluntary-contribution total that
reconciles to the financial-performance statement.  Rows after that total can
belong to a second transfer schedule on the same physical page and are not
treated as voluntary contributions; they are exported separately as transfers.
Schedule 8.1 contributes a separate aggregate without contributor names.
"""

from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

import pandas as pd
from domain_taxonomies import entity_short_name
from trust_fund_descriptions import extract_descriptions
from trust_fund_groups import annotate_groups
from trust_fund_schedules import COUNTERPARTY_GROUPS, REVIEWED_CATEGORY_SUBTOTALS, UNNAMED_CONTRIBUTOR
from utils import UN_COUNTRY_NAMES_BY_ISO3, canonical_country_name, clean_donor_name, member_state_name

DEFAULT_STAGE2 = Path("data/trust-fund-schedules/stage2")
DEFAULT_CROSSWALK = Path(
    "data/trust-fund-schedules/crosswalk/trust-fund-entity-crosswalk.csv"
)
DEFAULT_MANIFEST = Path("data/trust-fund-schedules/source-manifest.json")
DEFAULT_ENTITIES = Path("public/data/entities.json")
DEFAULT_OVERVIEW_CLASSIFICATION = Path("data/secretariat-overview-classification.json")
DEFAULT_OUTPUT = Path("public/data")


UNMAPPED_CODE = "UNMAPPED"
UNMAPPED_NAME = "Unmapped Trust Funds"
# Years outside the annual-report (ARWO) coverage: no entity attribution at all.
NOT_ATTRIBUTED_CODE = "NOT_ATTRIBUTED"
NOT_ATTRIBUTED_NAME = "Funds without entity attribution"
PSEUDO_ENTITY_NAMES = {UNMAPPED_CODE: UNMAPPED_NAME, NOT_ATTRIBUTED_CODE: NOT_ATTRIBUTED_NAME}
NOT_ATTRIBUTED_NOTE = ("The annual-report entity tags start in 2019. Funds of earlier years are shown "
                       "by schedule group only.")


def crosswalk_for_year(crosswalk: pd.DataFrame, year: int) -> tuple[pd.DataFrame, bool]:
    """The fund rows of one year and whether that year has entity attribution."""
    annual = crosswalk.loc[crosswalk["calendar_year"].eq(year)].drop(columns="calendar_year")
    if annual.empty:
        raise ValueError(f"The trust-fund entity crosswalk has no rows for {year}")
    if annual["fund_code"].duplicated().any():
        raise ValueError(f"The trust-fund entity crosswalk repeats fund codes in {year}")
    not_attributed = annual["mapping_status"].eq("not_attributed")
    if not_attributed.any() and not not_attributed.all():
        raise ValueError(f"Only part of {year} lacks entity attribution")
    return annual, not bool(not_attributed.all())
FLOW_LABELS = {
    "voluntary_contribution": "Voluntary contributions",
    "other_transfer_allocation_contributions": "Inter-agency contributions and transfers",
    "other_transfer_allocation_internal_transfers": "Internal transfers",
}

# Reviewed titles on physical pages 115, 437, 444 and 470 of the 2024
# schedule. Retain the extracted source title in the input tables.
REVIEWED_FUND_TITLES = {
    "IIT": "Trust Fund to Support the Iraq Investigative Team pursuant to UNSCR 2379 (2017)",
    "DJA": "Trust Fund for the Establishment of a Joint Investigative Mechanism (JIM) Pursuant to UNSCR 2235 (2015)",
    "OAU": "Trust Fund to Support the UNOAU Pursuant to Security Councils 2230 (2016), 2378 (2017) and 2457 (2019)",
    "HCB": "Host Country Agreements - UNHQ (Volume 1)",
    # Contents page 5 of the 2017 schedule; the extracted title has a damaged
    # font ("Resolution UOT (NVVP)") in every year 2017-2020.
    "IOA": "Voluntary Trust Fund to Support the Activities of the International Tribunal Established by Security Council Resolution 827 (1993)",
}
# Glyph runs that a damaged PDF font produces in extracted titles. A fund title
# that contains one needs a REVIEWED_FUND_TITLES entry (checked on export).
DAMAGED_TITLE = re.compile(r"\b(?:rken|rkp`o|UOT|NVVP|OOPR|OMNR)\b|[`^]")
# Decision C7: each year shows the fund title printed in that year. In the
# damaged font every character is 29 code points above the printed one
# ("rkp`o OPTV (OMNT)" is "UNSCR 2379 (2017)"). These runs are the reviewed
# ones (the REVIEWED_FUND_TITLES pages); an unknown run fails the export.
DAMAGED_FONT_RUNS = ("rkp`o", "rkl^r", "rken", "gfj", "OOPR", "OMNR", "OPTV", "OMNT",
                     "OOPM", "OMNS", "OPTU", "OQRT", "OMNV", "UOT", "NVVP")


def printed_fund_title(title: str) -> str:
    """The title as printed in that year's schedule, with damaged-font runs decoded."""
    text = compact(title)
    for run in DAMAGED_FONT_RUNS:
        printed = "".join(chr(ord(char) - 29) for char in run)
        text = re.sub(rf"(?<![\w`^]){re.escape(run)}(?![\w`^])", printed, text)
    if DAMAGED_TITLE.search(text):
        raise ValueError(f"Damaged-font fund title needs a reviewed run: {title}")
    return text
REVIEWED_SOURCE_ROW_LABELS = json.loads(
    (Path(__file__).resolve().parents[1] / "data/trust-fund-reviewed-row-labels.json")
    .read_text(encoding="utf-8")
)

COUNTERPARTY_ALIASES = {
    "other donors": "Other contributors (not individually identified)",
    "undp mptf": "UNDP Multi-Partner Trust Fund Office",
    "undp multi-partner trust fund - mptf": "UNDP Multi-Partner Trust Fund Office",
    "undp multi-partner trust fund mptf": "UNDP Multi-Partner Trust Fund Office",
    "undp multi-partner trust fund": "UNDP Multi-Partner Trust Fund Office",
    "europena union": "European Union",
    "republic of korea": "Republic of Korea",
    "united states of america": "United States of America",
    # Review S3-08: the foundation's full name; schedules also print the short form.
    "education above all": "Education Above All Foundation",
    # Decision C6 (review M-12): one name per contributor across years where
    # the schedules print the same contributor in two spellings. The target is
    # a printed spelling.
    "world bank - wb- wb": "World Bank",
    "flanders": "Government of Flanders",
    "internet corporation for assigned names & numbers - icann": "Internet Corporation for Assigned Names and Numbers - ICANN",
    "global energy interconnection group company ltd": "Global Energy Interconnection Group Company Limited",
    "port authority of valencia": "Port Authority of Valencia - Spain",
    "the autonomous port of cotonou": "Autonomous Port of Cotonou - Benin",
    "the autonomous port of dakar": "Autonomous Port of Dakar - Senegal",
    "the autonomous port of lome": "Autonomous Port of Lome - Togo",
    "the children's investment fund": "Children's Investment Fund Foundation",
    "pelindo i - pt persero pelabuhan indonesia i": "Pelindo I - Pt Pelabuhan Indonesia I Persero Indonesia",
    "pelindo ii - pt persero pelabuhan indonesia ii": "Pelindo II - Pt Pelabuhan Indonesia II Persero Indonesia",
    "pelindo iii - pt persero pelabuhan indonesia iii": "Pelindo III - Pt Pelabuhan Indonesia III Persero Indonesia",
    "pelindo iv - pt persero pelabuhan indonesia iv": "Pelindo IV - Pt Pelabuhan Indonesia IV Persero Indonesia",
    "omidyar network fund": "Omidyar Network Fund Inc",
    "open society": "Open Society Foundation",
    "vital strategies inc": "Vital Strategies",
    "basque": "Basque Government",
    "catalonia": "Catalonia Government",
    "new caledonia": "New Caledonia Government",
    "gibraltar": "Gibraltar Government",
    "african export import bank - afreximbank": "African Export-Import Bank",
    "patrick j mcgovern": "Patrick J. McGovern Foundation",
    "minderoo foundation ltd": "Minderoo Foundation Limited",
    # Review r6 (SEC-08..15): printed spellings of one counterparty. The
    # reported_names of each contributor keep the printed spelling.
    # 2017 schedule 6.12.1 (LSS), PDF p. 377: "Swizerland".
    "swizerland": "Switzerland",
    # 2024 schedule 3.34.1 (TXB), PDF p. 268: "Madlives".
    "madlives": "Maldives",
    # 2017 schedule 3.8.1 (ECE), PDF p. 182: "European Invesment Bank".
    "european invesment bank": "European Investment Bank",
    # The European Union succeeded the European Community (Treaty of Lisbon,
    # 2009); ECLAC fund BTS prints the old name in 2017, 2018 and 2020
    # (schedule 3.4.1, PDF pp. 170, 170, 196).
    "the european community": "European Union",
    # 2025 schedule 4.2.1 (CER), PDF p. 301: the Holy See's observer mission.
    "permanent observer mission of the holy see to the un": "Holy See",
    # ESCAP fund BKT (schedule 3.2.1): 2017 p. 163, 2018 p. 162, 2019 p. 175.
    # UN M49 name (data/un-country-names.json, MAC).
    "macau": "China, Macao Special Administrative Region",
    "macao special administrative region of the people's republic of china": "China, Macao Special Administrative Region",
    # ESCAP fund BKT: 2024 p. 188 prints "China/Hong Kong/Macao", 2025 p. 192
    # the full form. One contributor, kept apart from the Member State China.
    "china/hong kong/macao": "China (Mainland, Hong Kong, and Macao)",
    # 2024 schedule 6.22.1 (DSA), PDF p. 404: the Catalan Government.
    "catalunya": "Catalonia Government",
    # 2022 English name of EPFL; 2024 and 2025 print the French name.
    "swiss federal institute of technology lausanne": "Ecole Polytechnique Federale de Lausanne - EPFL",
    # 2023 p. 265, 2024 pp. 261 and 268, 2025 p. 270; 2025 p. 361 prints the name.
    "rockfeller philanthropy avisros inc": "Rockefeller Philanthropy Advisors Inc.",
    "rockefeller philanthropy avisros inc": "Rockefeller Philanthropy Advisors Inc.",
    # 2024 schedule 4.8.1 (DXA), PDF p. 317 prints the fund title twice.
    "trust fundtrust fund for human security (hya)": "Trust Fund for Human Security (HYA)",
    # The regular-budget transfer to the resident coordinator fund DSA
    # (schedule 6.22.1): 2019 p. 411 and 2024 p. 405 print "United Nations
    # Secretariat", 2020 p. 424, 2022 p. 391 and 2023 p. 403 "UN Secretariat";
    # 2021 and 2025 (p. 410) print the same transfer as "United Nations
    # General Fund (UNA)". The printed section (flow type) is kept.
    "united nations secretariat": "United Nations General Fund (UNA)",
    "un secretariat": "United Nations General Fund (UNA)",
}

# Review r6b (SEC6B-01): UN-system organizations and partners that the
# schedules print under several names. The 2017-2022 schedules mostly print
# the acronym only ("UNICEF"); from 2023 they print the name and the acronym.
# Spelling variants occur in the same year. One display name per
# organization in every year; the target is a printed spelling, and the
# printed names stay in each contributor's reported_names. Source pages
# (year, physical PDF page) of a variant are in the comments.
UN_SYSTEM_COUNTERPARTY_ALIASES = {
    # "UNICEF" 2017 p. 113 to 2022; "United Nations Children Fund" 2023 p. 403, 2024 p. 405.
    "unicef": "United Nations Children's Fund - UNICEF",
    "united nations children fund - unicef": "United Nations Children's Fund - UNICEF",
    # "World Food Program" 2017 p. 171 to 2024; "Programme" 2017 p. 170, 2022 p. 185.
    "world food program - wfp": "World Food Programme - WFP",
    # "Agriculture Development" 2017 p. 164 to 2024; "Agricultural" 2022 p. 397.
    "international fund for agriculture development - ifad": "International Fund for Agricultural Development - IFAD",
    # 2023 p. 33 "... Research Geneva"; 2025 p. 33 "UN Institute ... Geneva"; 2024 p. 33 the name.
    "united nations institute for disarmament research geneva - unidir": "United Nations Institute for Disarmament Research - UNIDIR",
    "un institute for disarmament research geneva - unidir": "United Nations Institute for Disarmament Research - UNIDIR",
    # 2025 p. 60 "Organisation de la Francophonie"; p. 338 the full name.
    "organisation de la francophonie - oif": "Organisation Internationale de la Francophonie - OIF",
    # "OHCHR" 2017 p. 164; "... for Right" 2022 p. 179, 2023 p. 94; 2025 p. 416 "Office of the ...".
    "ohchr": "Office of United Nations High Commissioner for Human Rights - OHCHR",
    "office of united nations high commissioner for right - ohchr": "Office of United Nations High Commissioner for Human Rights - OHCHR",
    "office of the united nations high commissioner for human rights - ohchr": "Office of United Nations High Commissioner for Human Rights - OHCHR",
    # 2021 p. 261, 2022 p. 257 short name; 2025 p. 270 "Secretariat, Convention ..."; 2023 p. 265 full name.
    "convention on international trade in endangered species - cites": "Secretariat for the Convention on International Trade in Endangered Species of Wild Fauna and Flora - CITES",
    "secretariat, convention on international trade in endangered species - cites": "Secretariat for the Convention on International Trade in Endangered Species of Wild Fauna and Flora - CITES",
    # 2019 p. 267 and 2020 p. 280: "Convention on International Trade in Endangered Species (CITES)".
    "convention on international trade in endangered species (cites)": "Secretariat for the Convention on International Trade in Endangered Species of Wild Fauna and Flora - CITES",
    # Acronym only in 2017-2022 (first pages: UNFPA 2017 p. 171, UNHCR 2017 p. 300,
    # UNOPS 2017 p. 164, UNESCO 2017 p. 164, UNIDO 2017 p. 260, UNODC 2017 p. 309,
    # UN Women 2017 p. 145, UNAIDS 2017 p. 311, UN Habitat 2017 p. 164, UNEP 2017
    # p. 171, UNCDF 2022 p. 397, UNDESA 2022 p. 90, MINUSCA 2019 p. 103, UNMISS 2019
    # p. 103, MONUSCO 2019 p. 103, OCHA 2021 p. 312, UNOCHA 2020 p. 405, UNRWA 2020
    # p. 356, UNFIP 2018 p. 378); the name and acronym from 2023 (2023 p. 403 and later).
    "unfpa": "United Nations Population Fund - UNFPA",
    "unhcr": "United Nations High Commissioner for Refugees - UNHCR",
    "unops": "United Nations Office for Project Services - UNOPS",
    "unesco": "United Nations Educational, Scientific and Cultural Organization - UNESCO",
    "unido": "United Nations Industrial Development Organization - UNIDO",
    "unodc": "United Nations Office on Drugs and Crime - UNODC",
    "un women": "United Nations Entity for Gender Equality and the Empowerment of Women - UNWOMEN",
    "unaids": "Joint United Nations Programme on HIV/AIDS - UNAIDS",
    "un habitat": "United Nations Human Settlements Programme - UNHABITAT",
    # 2018 pp. 163 and 203: "UN-Habitat".
    "un-habitat": "United Nations Human Settlements Programme - UNHABITAT",
    "unep": "United Nations Environment Programme - UNEP",
    "uncdf": "UN Capital Development Fund - UNCDF",
    "undesa": "United Nations Department of Economic and Social Affairs - UNDESA",
    "minusca": "United Nations Multidimensional Integrated Stabilization Mission in the Central African Republic - MINUSCA",
    "unmiss": "United Nations Mission in South Sudan - UNMISS",
    "monusco": "UN Organization Stabilization Mission in the Democratic Republic of the Congo-MONUSCO",
    "ocha": "United Nations Office for the Coordination of Humanitarian Affairs - OCHA",
    "unocha": "United Nations Office for the Coordination of Humanitarian Affairs - OCHA",
    "unrwa": "United Nations Relief and Works Agency - UNRWA",
    "unfip": "United Nations Fund for International Partnerships - UNFIP",
    # Typing errors: 2017 pp. 170-171 "Oroganization"; 2023 p. 403 "Intelellectual".
    "food and agriculture oroganization- fao": "Food and Agriculture Organization - FAO",
    "world intelellectual property organization - wipo": "World Intellectual Property Organization - WIPO",
}
COUNTERPARTY_ALIASES.update(UN_SYSTEM_COUNTERPARTY_ALIASES)

# Trailing acronyms that name a second institution, not the first one
# ("University of Lausanne - EPFL": EPFL is a separate school).
SEPARATE_INSTITUTION_SUFFIXES = {"EPFL"}

TRANSFER_PREFIX = r"(?:from/\(to\)|\(to\)/from|to/from)"
# Row labels that are adjustments in every printed subsection.
GENERAL_ADJUSTMENTS = re.compile(
    r"present value adjustment|discounting of non-current receivable|^add/\(less\):?\s*other adjustments", re.I)
ADJUSTMENT_PATTERNS = (
    GENERAL_ADJUSTMENTS,
    # A fund-to-fund transfer printed in the voluntary-contribution section
    # (with or without a space after the prefix).
    re.compile(rf"^{TRANSFER_PREFIX}", re.I),
)
FOOTNOTE_MARKER = re.compile(r"\s+(?:/[a-z]|[a-z]/)$")


def compact(value: Any) -> str:
    return " ".join(str(value).split())


UN_COUNTRY_AREA_NAMES = frozenset(UN_COUNTRY_NAMES_BY_ISO3.values())


def canonical_counterparty(value: str) -> str:
    name = compact(value)
    name = HEADING_PREFIX.sub("", name)
    name = re.sub(rf"^{TRANSFER_PREFIX}\s*", "", name, flags=re.I)
    name = FOOTNOTE_MARKER.sub("", name)
    name = COUNTERPARTY_ALIASES.get(name.casefold(), name)
    name = clean_donor_name(name)
    # Member States and listed areas take the roster name
    # (utils.MEMBER_STATE_NAME_ALIASES, utils.OTHER_AREA_NAME_ALIASES).
    # The printed label stays in reported_names and the row citations.
    area = canonical_country_name(name)
    return area if area in UN_COUNTRY_AREA_NAMES else name


def name_key(name: str) -> str:
    """One key per counterparty: Member States by roster name; other names
    ignore letter case, accents, punctuation, a leading "The", a trailing
    bracketed code ("(CER)", "(CERF)") and a trailing acronym ("- PBF") that
    is not a Member State name ("National Port Authority - Peru" stays)."""
    member = member_state_name(name)
    if member:
        return "member-state:" + member
    text = compact(name)
    # Repeated codes: "... (UNFIP) (QGA)".
    while re.search(r"\s*\([A-Za-z0-9]{2,6}\)$", text):
        text = re.sub(r"\s*\([A-Za-z0-9]{2,6}\)$", "", text)
    # A fund code printed without brackets after a long title ("... Action DGT").
    if len(text.split()) > 5:
        text = re.sub(r"\s+[A-Z]{3}$", "", text)
    suffix = re.search(r"\s*-\s*([A-Za-z]{2,6})$", text)
    if suffix and not member_state_name(suffix[1]) and suffix[1] not in SEPARATE_INSTITUTION_SUFFIXES:
        text = text[: suffix.start()]
    # "Trust Fund Central Emergency Response Fund" is the Fund itself.
    text = re.sub(r"^trust fund\s+(?!for\b|in\b|to\b|of\b)", "", text, flags=re.I)
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().casefold()
    plain = re.sub(r"\bcentre\b", "center", plain)
    plain = re.sub(r"\bthe\b", " ", plain)
    return re.sub(r"[^a-z0-9]+", "", plain)


# The subsection heading "Internal Transfers" can join the first row label.
HEADING_PREFIX = re.compile(rf"^Internal\s+(?={TRANSFER_PREFIX})", re.I)


def merge_spelling_variants(names: pd.Series, weights: pd.Series, universe: pd.Series | None = None) -> pd.Series:
    """One name per key: the variant with most rows in ``universe`` (all years,
    so that one counterparty has one name in every year), then the first.
    A Member State always takes its roster name."""
    def choose(series: pd.Series) -> pd.Series:
        frame = pd.DataFrame({"name": series, "key": series.map(name_key)})
        counts = frame.groupby(["key", "name"]).size().reset_index(name="rows")
        return (counts.sort_values(["key", "rows", "name"], ascending=[True, False, True])
                .drop_duplicates("key").set_index("key")["name"])

    # The universe decides wherever it has the key, so the choice does not
    # depend on the year; other keys take this year's names.
    chosen = choose(names) if universe is None else choose(universe).combine_first(choose(names))
    keys = names.map(name_key)
    return keys.map(lambda key: key.removeprefix("member-state:") if key.startswith("member-state:") else chosen[key])


def merged_transfer_label(label: str, fund_names: dict[str, str], default_prefix: str) -> str:
    """Restore a transfer label that the extractor wrapped or joined.

    Two shapes occur: two transfer rows joined into one label, and the tail of
    a wrapped label on its own row ("Activities (DGA)"). The amount belongs to
    the fund whose bracketed code ends the first part, so that part becomes the
    fund's title. A tail must be the end of that title; a label that names no
    known fund stays as printed.
    """
    starts = [m.start() for m in re.finditer(TRANSFER_PREFIX, label, flags=re.I)]
    if len(starts) == 1 and starts[0] == 0:
        return label
    prefixed = bool(starts) and starts[0] == 0
    first = (label[: starts[1]] if prefixed else label[: starts[0]] if starts else label).strip()
    code = re.search(r"\(([A-Z0-9]{3})\)$", first)
    if code and code[1] in fund_names:
        head = re.sub(rf"^{TRANSFER_PREFIX}\s*", "", first[: code.start()], flags=re.I).strip()
        title = compact(fund_names[code[1]])
        if prefixed or title.casefold().endswith(head.casefold()):
            prefix = re.match(TRANSFER_PREFIX, label[starts[0]:], flags=re.I)[0] if prefixed else default_prefix
            return f"{prefix} {title} ({code[1]})"
    return first if prefixed else label


def reviewed_contributor_labels(rows: pd.DataFrame, year: int) -> pd.DataFrame:
    """Restore two printed names verified on the 2018 CER PDF, physical p. 289.

    The wrapped Catalan name was appended to the preceding complete Bulgaria
    row by the extractor, leaving only its final line (ACCD) on its own amount.
    Keep the raw extraction intact and correct this exact reviewed layout in
    the exported names and row locators, without changing amounts or groups.
    """
    if year != 2018:
        return rows
    corrected = rows.copy()
    scope = (
        corrected["fund_code"].eq("CER")
        & corrected["page"].eq(289)
        & corrected["flow_type"].eq("voluntary_contribution")
    )
    for extracted, printed, amount in [
        ("Bulgaria Catalan Agency of Cooperation to the Development -", "Bulgaria", 20000),
        ("ACCD", "Catalan Agency of Cooperation to the Development - ACCD", 291375),
    ]:
        match = scope & corrected["counterparty"].eq(extracted)
        if not corrected.loc[match, "effective_amount_usd"].eq(amount).all():
            raise ValueError(f"Reviewed 2018 CER contributor amount changed: {extracted}")
        corrected.loc[match, "counterparty"] = printed
    return corrected


def is_adjustment(value: str) -> bool:
    return any(pattern.search(value) for pattern in ADJUSTMENT_PATTERNS)


def as_int(value: Any) -> int:
    if pd.isna(value):
        return 0
    return int(round(float(value)))


def effective_flow_amount(row: pd.Series) -> int:
    """Return the printed row total across the two observed column layouts."""
    if pd.notna(row.get("total_usd")):
        return as_int(row["total_usd"])
    if pd.notna(row.get("refunds_transfers_adjustments_usd")):
        return as_int(row["refunds_transfers_adjustments_usd"])
    return as_int(row.get("monetary_usd")) + as_int(row.get("in_kind_usd"))


def source_for_year(manifest: list[dict[str, Any]], year: int) -> dict[str, Any]:
    return next(item for item in manifest if int(item["calendar_year"]) == year)


def json_dump(path: Path, payload: dict[str, Any]) -> None:
    path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False, allow_nan=False),
        encoding="utf-8",
    )


def entity_name(code: str, entity_names: dict[str, str]) -> str:
    """The site's one name of an entity (overview classification and entities.json)."""
    if code in PSEUDO_ENTITY_NAMES:
        return PSEUDO_ENTITY_NAMES[code]
    if code not in entity_names:
        raise ValueError(f"Trust-fund entity {code} has no name in the overview classification or entities.json")
    return compact(entity_names[code])


def entity_acronym(code: str) -> str:
    """The displayed short name (data/secretariat-taxonomies.json); `code` stays the key."""
    return PSEUDO_ENTITY_NAMES.get(code) or entity_short_name(compact(code))


def row_references(
    rows: pd.DataFrame, source: dict[str, Any], year: int, *, contributions: bool = False, position_label: str | None = None
) -> list[dict[str, Any]]:
    """Keep the physical PDF page of each contributing extracted source row.

    Pages in Stage 2 are one-based PDF pages, not printed page labels. Aggregates
    must retain every supporting row rather than presenting a single fund's page
    as the source for a calculated entity or contributor total.
    """
    references: list[dict[str, Any]] = []
    seen: set[str] = set()
    for row in rows.to_dict("records"):
        column = str(year)
        if contributions:
            if pd.notna(row.get("total_usd")):
                column = "Total"
            elif pd.notna(row.get("refunds_transfers_adjustments_usd")):
                column = "Refunds, transfers and adjustments"
            else:
                column = "Monetary + in-kind (calculated)"
        flow_label = FLOW_LABELS.get(row.get("flow_type"), "Contributions and transfers")
        label = flow_label if contributions else position_label or "Expenditure"
        row_label = compact(
            row.get("source_counterparty", row["counterparty"])
            if contributions else row["reported_line_item"]
        )
        if position_label and pd.notna(row.get("section")):
            row_label = f"{row['section']} — {row_label}"
        table_title = flow_label if contributions else "Financial position" if position_label else "Financial performance"
        reference = {
            "symbol": source["symbol"],
            "url": source.get("pdf_final_url") or source.get("source_pdf_url")
            or source["landing_page_url"],
            "label": f"{row['fund_code']} — {label}",
            "rowLabel": row_label,
            "columnHeader": column,
            "tableTitle": f"Schedule {row['schedule_number']} — {table_title}",
        }
        category_review = REVIEWED_CATEGORY_SUBTOTALS.get(row.get("source_table_id"))
        if (contributions and category_review is not None
            and year == category_review["calendar_year"]
            and row.get("source_row_index") in category_review["member_indexes"]
            and row.get("counterparty_group") == category_review["group"]):
            reference["label"] += (
                f"; category established by printed {category_review['subtotal_label']} "
                f"on PDF p. {category_review['page']}"
            )
        if pd.notna(row.get("page")):
            reference["pdfPage"] = int(row["page"])
            reference["pdfPageScope"] = "row"
            reference["pageStatus"] = "extracted_pdf_row"
        if row.get("reviewed_idp_sign") is True:
            reference.update(
                label="IDP — statement sign used. Transfer schedule p. 287 prints +$21,610",
                rowLabel="Other transfers and allocations",
                columnHeader="2023",
                tableTitle="Schedule 3.41 — Financial performance",
                pdfPage=285,
                pageStatus="reviewed_pdf_row",
            )
            references.append({
                **reference,
                "operand": {"amount": int(row["effective_amount_usd"]), "currency": "USD"},
            })
            continue
        if contributions:
            if column == "Monetary + in-kind (calculated)":
                for key, label in [("monetary_usd", "Monetary"), ("in_kind_usd", "In-kind")]:
                    if pd.notna(row.get(key)):
                        references.append({
                            **reference,
                            "columnHeader": label,
                            "operand": {
                                "amount": as_int(row[key]), "currency": "USD",
                                "rowSign": int(row["effective_amount_usd"] > 0) - int(row["effective_amount_usd"] < 0),
                            },
                        })
            else:
                references.append({
                    **reference,
                    "operand": {
                        "amount": as_int(row["total_usd"] if column == "Total" else row["refunds_transfers_adjustments_usd"]),
                        "currency": "USD",
                    },
                })
            continue
        if pd.notna(row.get("amount_usd")):
            reference["operand"] = {"amount": as_int(row["amount_usd"]), "currency": "USD"}
        key = json.dumps(reference, sort_keys=True)
        if key not in seen:
            references.append(reference)
            seen.add(key)
    return references


POSITION_LINES = {
    "cash": ("Cash and cash equivalents", {"cash and cash equivalents"}),
    "investments": ("Investments", {"investments"}),
    "contributionsReceivable": ("Contributions receivable", {"voluntary contributions receivable", "voluntary contributions receivables", "assessed contributions receivable"}),
    "otherReceivables": ("Other receivables", {"other receivables"}),
    "totalAssets": ("Total assets", {"total assets"}),
    "totalLiabilities": ("Total liabilities", {"total liabilities"}),
    "netAssets": ("Net assets", {"total net assets"}),
}


def financial_position(year: int, facts: pd.DataFrame, codes: list[str], source: dict[str, Any]) -> dict[str, Any]:
    """Year-end stocks, never revenue or spending capacity; omit incomplete totals."""
    annual = facts.loc[
        facts["calendar_year"].eq(year) & facts["period_year"].eq(year)
        & facts["statement_type"].eq("financial_position") & facts["fund_code"].isin(codes)
    ].copy()
    normalized = annual["line_item"].str.casefold()
    metrics = []
    for key, (label, aliases) in POSITION_LINES.items():
        rows = annual.loc[normalized.isin(aliases)]
        # Current and non-current balances are separate source rows and both belong
        # in the aggregate. Missing source facts must never silently become zero.
        # Some funds print one "Other receivables" line only (current or
        # non-current); the printed lines are then the whole balance.
        expected_rows = 2 if key in {"investments", "contributionsReceivable"} else 1
        per_fund = rows.groupby("fund_code").size()
        covered = int(per_fund.ge(expected_rows).sum())
        complete = bool(codes) and covered == len(codes)
        # Decision C7 (T5): where only some funds print the line, the sum of
        # those funds is shown as a partial sum ("N of M funds").
        partial_rows = rows.loc[rows["fund_code"].isin(per_fund[per_fund.ge(expected_rows)].index)]
        references = row_references(rows if complete or not covered else partial_rows,
                                    source, year, position_label=label)
        components = []
        if key in {"investments", "contributionsReceivable", "otherReceivables"} and "section" in rows:
            for section, component_label in [("Current assets", "Current"), ("Non-current assets", "Non-current")]:
                component_rows = rows.loc[rows["section"].str.endswith(section)]
                if component_rows["fund_code"].nunique() == len(codes):
                    components.append({"label": component_label, "amount": int(component_rows["amount_usd"].sum())})
        metric = {
            "key": key, "label": label,
            "amount": int(rows["amount_usd"].sum()) if complete else None,
            "fundsCovered": int(covered), "supportingSources": references, "components": components,
        }
        if not complete and covered:
            metric["partialAmount"] = int(partial_rows["amount_usd"].sum())
        metrics.append(metric)
    return {"asOf": f"{year}-12-31", "fundCount": len(codes), "metrics": metrics}


def build_entity_export(
    year: int,
    facts: pd.DataFrame,
    crosswalk: pd.DataFrame,
    source: dict[str, Any],
    entity_names: dict[str, str],
    funds: pd.DataFrame | None = None,
    descriptions: dict[str, dict[str, Any]] | None = None,
    schedule_groups: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    expenses = facts.loc[
        facts["calendar_year"].eq(year)
        & facts["period_year"].eq(year)
        & facts["statement_type"].eq("financial_performance")
        & facts["line_item"].eq("Total expenses")
    ].copy()
    if expenses.empty:
        raise ValueError(f"No current-period total expenses for {year}")
    if expenses.duplicated(["fund_code"]).any():
        raise ValueError(f"Duplicate total-expense facts for {year}")

    annual, attributed = crosswalk_for_year(crosswalk, year)
    joined = expenses.merge(annual, on="fund_code", how="left", validate="1:1")
    approved = joined["approved_for_aggregation"].eq(True)
    mapped = joined.loc[approved].copy()
    unmapped = joined.loc[~approved].copy()
    all_total = int(joined["amount_usd"].sum())
    mapped_total = int(mapped["amount_usd"].sum())

    # Preserve every source fund, including codes absent from the crosswalk.
    joined["audited_entity_code"] = joined["audited_entity_code"].astype(object)
    joined.loc[~approved, "audited_entity_code"] = UNMAPPED_CODE if attributed else NOT_ATTRIBUTED_CODE
    if funds is not None:
        joined["fund_name"] = joined["fund_name"].fillna(joined["fund_code"].map(funds.set_index("fund_code")["fund_name"]))
    joined["fund_name"] = joined["fund_name"].fillna(joined["fund_code"])
    joined["fund_name"] = joined["fund_code"].map(REVIEWED_FUND_TITLES).fillna(joined["fund_name"])
    # Decision C7: the title printed in this year's schedule, where there is one.
    printed = {code: printed_fund_title(group["fund_name"]) for code, group in (schedule_groups or {}).items()
               if isinstance(group.get("fund_name"), str)}
    joined["fund_name"] = joined["fund_code"].map(printed).fillna(joined["fund_name"])
    damaged = joined.loc[joined["fund_name"].str.contains(DAMAGED_TITLE), "fund_code"]
    if not damaged.empty:
        raise ValueError(f"{year}: damaged-font fund titles need a reviewed title: {sorted(damaged)}")

    root_id = "trust-funds"
    part_id = "trust-funds~xb"
    section_id = "trust-funds~entities"
    common_source = {
        "symbol": source["symbol"],
        "url": source["landing_page_url"],
        "rowLabel": "Total expenses",
        "columnHeader": str(year),
    }
    nodes: list[dict[str, Any]] = [
        {
            "id": root_id,
            "parentId": None,
            "tier": "whole",
            "kind": "whole",
            "code": None,
            "label": "Individual trust funds",
            "amount": all_total,
            "basis": "derived_from_printed_fund_totals",
            "values": {"extrabudgetary": all_total},
            "source": common_source,
        },
        {
            "id": part_id,
            "parentId": root_id,
            "tier": "part",
            "kind": "part",
            "code": "XB",
            "label": "Individual trust funds",
            "amount": all_total,
            "basis": "derived_from_printed_fund_totals",
            "values": {"extrabudgetary": all_total},
            "source": common_source,
        },
        {
            "id": section_id,
            "parentId": part_id,
            "tier": "section",
            "kind": "section",
            "code": "TF",
            "label": "Secretariat entities and unmapped funds",
            "amount": all_total,
            "basis": "derived_from_printed_fund_totals",
            "values": {"extrabudgetary": all_total},
            "source": common_source,
        },
    ]

    for code, group in joined.groupby("audited_entity_code", sort=True):
        first = group.iloc[0]
        amount = int(group["amount_usd"].sum())
        entity_id = f"trust-fund-entity:{code}"
        name = entity_name(code, entity_names)
        acronym = entity_acronym(code)
        entity_node = {
            "id": entity_id,
            "parentId": section_id,
            "tier": "budget_unit",
            "kind": "entity",
            "code": code,
            "label": name,
            "amount": amount,
            "basis": "derived_from_printed_fund_totals",
            "values": {"extrabudgetary": amount},
            "unitType": "entity",
            "role": "source_node",
            "entity": {
                "name": name,
                "acronym": acronym,
                "relationship": {UNMAPPED_CODE: "unmapped", NOT_ATTRIBUTED_CODE: "not_attributed"}.get(code, "trust_fund_crosswalk"),
            },
            "source": common_source,
        }
        if code == NOT_ATTRIBUTED_CODE:
            # A structural group, not an entity: panels and back links skip it.
            entity_node.update(detailGrouping=True, note=NOT_ATTRIBUTED_NOTE)
        nodes.append(entity_node)
        for fund in group.sort_values("amount_usd", ascending=False).itertuples():
            fund_amount = as_int(fund.amount_usd)
            nodes.append(
                {
                    "id": f"{entity_id}:fund:{fund.fund_code}",
                    "parentId": entity_id,
                    "tier": "detail",
                    "kind": "allocation",
                    "code": fund.fund_code,
                    "label": fund.fund_name,
                    "note": "Entity mapping is missing; shown under Unmapped Trust Funds." if code == UNMAPPED_CODE else None,
                    "amount": fund_amount,
                    "basis": "directly_printed",
                    "values": {"extrabudgetary": fund_amount},
                    "source": common_source,
                    "supportingSources": row_references(group.loc[group["fund_code"].eq(fund.fund_code)], source, year),
                }
            )

    for node in nodes:
        if node["tier"] == "detail":
            if schedule_groups is not None:
                group = schedule_groups[node["code"]]
                node["scheduleGroup"] = {
                    "code": group["schedule_group_code"],
                    "label": group["schedule_group_name"],
                    "source": {
                        "symbol": source["symbol"],
                        "url": source.get("pdf_final_url") or source.get("source_pdf_url") or source["landing_page_url"],
                        "pdfPage": int(group["heading_pdf_page"]),
                        "tableTitle": "Contents — schedule groups",
                        "rowLabel": group["schedule_group_name"],
                    },
                }
            if descriptions is not None:
                annotation = descriptions[node["code"]]
                node["description"] = annotation["description"]
                node["descriptionBlocks"] = annotation["description_blocks"]
                node["descriptionSources"] = [
                    {
                        "symbol": source["symbol"],
                        "url": source.get("pdf_final_url") or source.get("source_pdf_url") or source["landing_page_url"],
                        "label": f"{node['code']} — Fund description",
                        "tableTitle": "Annex — authority, goals and objectives",
                        "pdfPage": page,
                        "pdfPageScope": "section",
                        "pageStatus": "extracted_annex_text",
                    }
                    for page in annotation["pdf_pages"]
                ]
            position_codes = [node["code"]]
        elif node["tier"] == "budget_unit" and node["code"] != NOT_ATTRIBUTED_CODE:
            position_codes = joined.loc[joined["audited_entity_code"].eq(node["code"]), "fund_code"].tolist()
        else:
            continue  # Structural treemap nodes have no financial-position sidebar.
        node["financialPosition"] = financial_position(year, facts, position_codes, source)

    if sum(node["amount"] for node in nodes if node["parentId"] == section_id) != all_total:
        raise ValueError(f"Entity totals do not reconcile for {year}")

    return {
        "meta": {
            "stream": "trust_funds",
            "sourceKind": "trust_fund_schedule",
            "title": "Schedule of Individual Trust Funds",
            "label": f"Individual trust-fund expenses {year} (USD)",
            "measure": "IPSAS expenses",
            "year": year,
            "fiscalYear": str(year),
            "currency": "USD",
            "total": all_total,
            "scopeLabel": "Current-period expenses of all funds in the Schedule of Individual Trust Funds",
            "scopeWarning": (
                "This is gross fund-level accounting and is not additive to PPB or consolidated "
                "Secretariat expenditure. Funds without a verified entity assignment are shown under "
                "Unmapped Trust Funds; this is a display group, not a UN entity."
                if attributed else
                "This is gross fund-level accounting and is not additive to PPB or consolidated "
                "Secretariat expenditure. " + NOT_ATTRIBUTED_NOTE
            ),
            "entityAttribution": attributed,
            "fundingSources": ["extrabudgetary"],
            "fundingLabels": {"extrabudgetary": "Individual trust funds"},
            "documentSymbol": source["symbol"],
            "documentUrl": source["landing_page_url"],
            "verification": {
                "schedule_total_usd": str(all_total),
                "mapped_total_usd": str(mapped_total),
                "mapped_funds": str(len(mapped)),
                "unresolved_funds": str(len(unmapped)),
                "unresolved_fund_codes": ", ".join(sorted(unmapped["fund_code"])),
            },
            # Named, not linked: the site never refers to a repository.
            "source": {"release": "trust-fund schedule extraction"},
        },
        "nodes": nodes,
    }


def selected_contribution_rows(
    year: int, flows: pd.DataFrame, statements: pd.DataFrame
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Select named rows before each statement-reconciling printed total."""
    annual = flows.loc[
        flows["calendar_year"].eq(year)
        & flows["flow_type"].eq("voluntary_contribution")
    ].copy()
    annual["effective_amount_usd"] = annual.apply(effective_flow_amount, axis=1)
    statement = statements.loc[
        statements["calendar_year"].eq(year)
        & statements["period_year"].eq(year)
        & statements["statement_type"].eq("financial_performance")
        & statements["line_item"].isin(["Voluntary contributions", "Voluntary contribution"]),
        ["fund_code", "amount_usd"],
    ].copy()
    if statement.duplicated("fund_code").any():
        raise ValueError(f"Duplicate voluntary-contribution facts for {year}")

    selected: list[pd.DataFrame] = []
    reconciliation: list[dict[str, Any]] = []
    for fact in statement.itertuples(index=False):
        group = annual.loc[annual["fund_code"].eq(fact.fund_code)].sort_values(
            ["page", "source_y", "source_row_index"]
        )
        exact = group.loc[
            group["is_total"].astype(bool)
            & group["effective_amount_usd"].eq(int(fact.amount_usd))
        ]
        if exact.empty:
            if int(fact.amount_usd) != 0:
                raise ValueError(
                    f"{year} {fact.fund_code}: no printed total matches the statement"
                )
            rows = group.iloc[0:0]
        else:
            preferred = exact.loc[
                exact["counterparty"].str.casefold().isin({"total", "grand total"})
            ]
            total = (preferred if not preferred.empty else exact).iloc[0]
            rows = group.loc[
                (group["page"] < total["page"])
                | (
                    group["page"].eq(total["page"])
                    & (group["source_y"] < total["source_y"])
                )
            ]
            rows = rows.loc[~rows["is_total"].astype(bool)]
        named_total = int(rows["effective_amount_usd"].sum())
        reconciliation.append(
            {
                "fund_code": fact.fund_code,
                "statement_amount_usd": int(fact.amount_usd),
                "named_rows_amount_usd": named_total,
                "residual_usd": int(fact.amount_usd) - named_total,
            }
        )
        selected.append(rows)
    return (
        pd.concat(selected, ignore_index=True) if selected else annual.iloc[0:0],
        pd.DataFrame(reconciliation),
    )


def selected_funding_rows(
    year: int, flows: pd.DataFrame, statements: pd.DataFrame
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Keep disjoint voluntary and transfer rows; exclude balances and subtotals.

    Some continuation pages are parsed as voluntary tables throughout. Rows
    after their statement-matching voluntary total belong to transfer schedules.
    Their original page/row provenance and signed printed totals are retained.
    Unexplained reconciliation residuals are never assigned to a counterparty.
    """
    voluntary, reconciliation = selected_contribution_rows(year, flows, statements)
    reconciliation["flow_type"] = "voluntary_contribution"
    keys = ["fund_code", "page", "source_y", "source_row_index"]
    selected_keys = set(map(tuple, voluntary[keys].to_numpy()))
    annual = flows.loc[flows["calendar_year"].eq(year)].copy()
    transfers = annual.loc[
        annual["flow_type"].isin(FLOW_LABELS)
        & ~annual["is_total"].astype(bool)
        & ~annual[keys].apply(tuple, axis=1).isin(selected_keys)
    ].copy()
    # The printed subsection decides. The prefix decides only for rows that
    # the extractor kept in a voluntary-contribution table (continuation pages).
    internal = transfers["flow_type"].eq("other_transfer_allocation_internal_transfers") | (
        transfers["flow_type"].eq("voluntary_contribution")
        & transfers["counterparty"].str.match(rf"(?i)^{TRANSFER_PREFIX}")
    )
    transfers["flow_type"] = "other_transfer_allocation_contributions"
    transfers.loc[internal, "flow_type"] = "other_transfer_allocation_internal_transfers"
    transfers["effective_amount_usd"] = transfers.apply(effective_flow_amount, axis=1)
    facts = statements.loc[
        statements["calendar_year"].eq(year)
        & statements["period_year"].eq(year)
        & statements["statement_type"].eq("financial_performance")
        & statements["line_item"].eq("Other transfers and allocations")
    ]
    if facts.duplicated("fund_code").any():
        raise ValueError(f"Duplicate transfer facts for {year}")
    if year == 2023 and transfers["fund_code"].eq("IDP").any():
        # The only named transfer prints positive on p. 287. Both the current
        # performance statement and next year's comparative report it negative.
        idp = transfers["fund_code"].eq("IDP")
        if (idp.sum() != 1 or not (
            transfers.loc[idp, "page"].eq(287)
            & transfers.loc[idp, "counterparty"].eq("United Nations Development Programme - UNDP")
            & transfers.loc[idp, "flow_type"].eq("other_transfer_allocation_contributions")
            & transfers.loc[idp, "effective_amount_usd"].eq(21610)
        ).all()):
            raise ValueError("Reviewed 2023 IDP transfer schedule row changed")
        current = facts.loc[facts["fund_code"].eq("IDP") & facts["page"].eq(285), "amount_usd"]
        comparative = statements.loc[
            statements["calendar_year"].eq(2024)
            & statements["period_year"].eq(2023)
            & statements["fund_code"].eq("IDP")
            & statements["statement_type"].eq("financial_performance")
            & statements["line_item"].eq("Other transfers and allocations")
            & statements["page"].eq(288),
            "amount_usd",
        ]
        if current.tolist() != [-21610] or comparative.tolist() != [-21610]:
            raise ValueError("Reviewed 2023 IDP statement controls changed")
        transfers.loc[idp, "effective_amount_usd"] = int(current.iloc[0])
        transfers["reviewed_idp_sign"] = idp
    named = transfers.groupby("fund_code")["effective_amount_usd"].sum()
    if set(named.index) - set(facts["fund_code"]):
        raise ValueError(f"Transfers without a financial-performance statement for {year}")
    transfer_reconciliation = pd.DataFrame([
        {"fund_code": row.fund_code, "flow_type": "other_transfers_and_allocations",
         "statement_amount_usd": int(row.amount_usd),
         "named_rows_amount_usd": int(named.get(row.fund_code, 0)),
         "residual_usd": int(row.amount_usd) - int(named.get(row.fund_code, 0))}
        for row in facts.itertuples()
    ])
    return pd.concat([voluntary, transfers], ignore_index=True), pd.concat(
        [reconciliation, transfer_reconciliation], ignore_index=True
    )


def flow_breakdown(rows: pd.DataFrame, source: dict[str, Any], year: int) -> list[dict[str, Any]]:
    voluntary = rows["flow_type"].eq("voluntary_contribution")
    categories = rows["counterparty_group"]
    unrecognized = (voluntary & categories.notna()
                    & categories.astype(str).str.strip().ne("")
                    & ~categories.isin(COUNTERPARTY_GROUPS))
    if unrecognized.any():
        raise ValueError(
            "Unrecognized source contributor categories require review: "
            f"{sorted(set(categories.loc[unrecognized]))}"
        )
    government = rows["counterparty_group"].isin({"Government", "Governments"})
    other = rows["counterparty_group"].isin(COUNTERPARTY_GROUPS - {"Government", "Governments"})
    groups = [
        ("governments", "Government contributions", voluntary & government),
        ("other", "Other voluntary contributions", voluntary & other),
        ("category_unknown", "Category not reported", voluntary & ~(government | other)),
        ("inter_organizational", "Inter-organizational arrangements", rows["flow_type"].eq("other_transfer_allocation_contributions")),
        ("internal", "Internal transfers", rows["flow_type"].eq("other_transfer_allocation_internal_transfers")),
    ]
    return [
        {"type": rows.loc[mask, "flow_type"].iloc[0], "group": key, "label": label,
         "amount_usd": int(rows.loc[mask, "effective_amount_usd"].sum()),
         "supportingSources": row_references(rows.loc[mask], source, year, contributions=True)}
        for key, label, mask in groups if mask.any()
    ]


def build_contributor_export(
    year: int,
    flows: pd.DataFrame,
    statements: pd.DataFrame,
    funds: pd.DataFrame,
    crosswalk: pd.DataFrame,
    source: dict[str, Any],
    entity_names: dict[str, str],
    printed_titles: dict[str, str] | None = None,
) -> dict[str, Any]:
    rows, reconciliation = selected_funding_rows(year, flows, statements)
    rows = reviewed_contributor_labels(rows, year)
    fund_lookup = {**funds.set_index("fund_code")["fund_name"].to_dict(), **REVIEWED_FUND_TITLES}
    damaged = sorted(code for code, title in fund_lookup.items() if DAMAGED_TITLE.search(str(title)))
    if damaged:
        raise ValueError(f"Damaged-font fund titles need a reviewed title: {damaged}")
    annual, attributed = crosswalk_for_year(crosswalk, year)
    crosswalk_lookup = annual.set_index("fund_code")
    # Restore reviewed and merged labels first, then classify the printed row:
    # a fund-to-fund transfer in the voluntary section is an adjustment.
    rows["source_counterparty"] = rows["counterparty"]
    for review in REVIEWED_SOURCE_ROW_LABELS:
        if review["year"] != year:
            continue
        match = (
            rows["fund_code"].eq(review["fundCode"])
            & rows["page"].eq(review["pdfPage"])
            & rows["counterparty"].eq(review["extractedLabel"])
            & rows["effective_amount_usd"].eq(review["amountUsd"])
        )
        if "sourceTableId" in review:
            match &= rows["source_table_id"].eq(review["sourceTableId"])
        if "sourceRowIndex" in review:
            match &= rows["source_row_index"].eq(review["sourceRowIndex"])
        if match.sum() != 1:
            raise ValueError(f"Reviewed contributor row matches {int(match.sum())} rows: {review}")
        if review["printedLabel"] is None:
            if review["amountUsd"] != 0:
                raise ValueError(f"A removed continuation line must have zero amount: {review}")
            rows = rows.loc[~match].copy()
        else:
            rows.loc[match, "source_counterparty"] = review["printedLabel"]
    # The 2017 schedule prints "(To)/From"; later schedules print "From/(To)".
    default_prefix = "(To)/From" if year == 2017 else "From/(To)"
    rows["source_counterparty"] = rows["source_counterparty"].map(
        lambda label: merged_transfer_label(HEADING_PREFIX.sub("", compact(label)), fund_lookup, default_prefix))
    rows["is_adjustment"] = rows["source_counterparty"].str.contains(GENERAL_ADJUSTMENTS) | (
        rows["flow_type"].eq("voluntary_contribution") & rows["source_counterparty"].map(is_adjustment)
    )
    contributor_rows = rows.loc[~rows["is_adjustment"]].copy()
    adjustment_rows = rows.loc[rows["is_adjustment"]].copy()
    contributor_rows["name"] = contributor_rows["source_counterparty"].map(
        canonical_counterparty
    )
    # All years, with the reviewed printed labels, so a reviewed label also
    # takes the name that every year uses.
    reviewed_labels = pd.Series([r["printedLabel"] for r in REVIEWED_SOURCE_ROW_LABELS if r["printedLabel"]])
    universe = pd.concat([flows["counterparty"].dropna(), reviewed_labels], ignore_index=True).map(
        lambda label: canonical_counterparty(compact(label)))
    contributor_rows["name"] = merge_spelling_variants(
        contributor_rows["name"], contributor_rows["effective_amount_usd"], universe)
    # Review r6b (SEC6B-05): a row printed without a contributor name is not
    # one contributor across funds. Each fund's unnamed rows stay apart, so
    # unrelated rows (and their sections) are not added together.
    unnamed = contributor_rows["source_counterparty"].eq(UNNAMED_CONTRIBUTOR)
    contributor_rows.loc[unnamed, "name"] = (
        UNNAMED_CONTRIBUTOR + " (fund " + contributor_rows.loc[unnamed, "fund_code"] + ")")
    # In the same WKA schedule, receivables prints Norway and the
    # contribution row prints Noway. Keep that original spelling in evidence.
    if year == 2024:
        typo = (
            contributor_rows["fund_code"].eq("WKA")
            & contributor_rows["page"].eq(274)
            & contributor_rows["counterparty"].eq("Noway")
            & contributor_rows["effective_amount_usd"].eq(967660)
        )
        contributor_rows.loc[typo, "name"] = clean_donor_name("Noway")

    contributors: list[dict[str, Any]] = []
    for name, contributor in contributor_rows.groupby("name", sort=True):
        amount = int(contributor["effective_amount_usd"].sum())
        destinations: list[dict[str, Any]] = []
        for fund_code, destination in contributor.groupby("fund_code", sort=True):
            fund_amount = int(destination["effective_amount_usd"].sum())
            mapping = crosswalk_lookup.loc[fund_code] if fund_code in crosswalk_lookup.index else pd.Series(dtype=object)
            approved = pd.notna(mapping.get("approved_for_aggregation")) and bool(mapping.get("approved_for_aggregation", False))
            if not attributed:
                entity = {"entity_code": None, "entity_name": None, "entity_id": None,
                          "mapping_status": "not_attributed"}
            elif approved:
                entity = {"entity_code": mapping["audited_entity_code"],
                          "entity_name": entity_name(mapping["audited_entity_code"], entity_names),
                          "entity_id": f"trust-fund-entity:{mapping['audited_entity_code']}",
                          "mapping_status": "mapped"}
            else:
                entity = {"entity_code": UNMAPPED_CODE, "entity_name": UNMAPPED_NAME,
                          "entity_id": f"trust-fund-entity:{UNMAPPED_CODE}", "mapping_status": "unresolved"}
            destinations.append(
                {
                    "fund_code": fund_code,
                    "fund_name": (printed_titles or {}).get(fund_code, fund_lookup[fund_code]),
                    **entity,
                    "flows": flow_breakdown(destination, source, year),
                    "amount_usd": fund_amount,
                    "supportingSources": row_references(destination, source, year, contributions=True),
                }
            )
        groups = sorted(set(contributor["counterparty_group"].dropna()))
        contributors.append(
            {
                "name": name,
                "flows": flow_breakdown(contributor, source, year),
                "counterparty_group": groups[0] if len(groups) == 1 else "Mixed",
                "amount_usd": amount,
                "positive_amount_usd": int(
                    contributor.loc[
                        contributor["effective_amount_usd"] > 0,
                        "effective_amount_usd",
                    ].sum()
                ),
                "negative_amount_usd": int(
                    contributor.loc[
                        contributor["effective_amount_usd"] < 0,
                        "effective_amount_usd",
                    ].sum()
                ),
                "reported_names": sorted(set(contributor["source_counterparty"])),
                "destinations": sorted(
                    destinations, key=lambda item: item["amount_usd"], reverse=True
                ),
            }
        )
    contributors.sort(key=lambda item: item["amount_usd"], reverse=True)

    adjustments = [
        {
            "label": label,
            "amount_usd": int(group["effective_amount_usd"].sum()),
        }
        for label, group in adjustment_rows.groupby("source_counterparty", sort=True)
    ]
    statement_total = int(reconciliation["statement_amount_usd"].sum())
    named_total = int(reconciliation["named_rows_amount_usd"].sum())
    contributor_total = sum(item["amount_usd"] for item in contributors)
    adjustment_total = sum(item["amount_usd"] for item in adjustments)
    if contributor_total + adjustment_total != named_total:
        raise ValueError(f"Contributor rows do not reconcile for {year}")
    absolute_statement = int(reconciliation["statement_amount_usd"].abs().sum())
    absolute_residual = int(reconciliation["residual_usd"].abs().sum())
    completeness = (
        max(0.0, 1 - absolute_residual / absolute_statement)
        if absolute_statement
        else 1.0
    )
    unresolved_codes = set(fund_lookup) - set(
        annual.loc[annual["approved_for_aggregation"].astype(bool), "fund_code"]
    )
    unresolved_total = int(
        contributor_rows.loc[
            contributor_rows["fund_code"].isin(unresolved_codes),
            "effective_amount_usd",
        ].sum()
    )

    return {
        "meta": {
            "year": year,
            "currency": "USD",
            "measure": "Contributions and transfers",
            "statement_total_usd": statement_total,
            "named_rows_total_usd": named_total,
            "contributor_total_usd": contributor_total,
            "adjustment_total_usd": adjustment_total,
            "unallocated_residual_usd": statement_total - named_total,
            "named_row_completeness": round(completeness, 6),
            "unresolved_entity_amount_usd": unresolved_total if attributed else None,
            "entityAttribution": attributed,
            "source": {
                "symbol": source["symbol"],
                "url": source["landing_page_url"],
            },
            "method_note": (
                "Includes recognized voluntary contributions, inter-agency contributions and transfers "
                "(including UNDP MPTF), and internal transfers, net of reported refunds and adjustments. "
                "Receivable balances are excluded. Present-value and voluntary-schedule internal "
                "adjustments are reported separately. These are gross fund-level flows, not cash "
                "receipts or new external funding: transfers between funds can count the same money "
                "again. Unallocated extraction residuals are not assigned to contributors."
            ),
            "mapping_note": (
                "Each fund has the entity that the annual report data give it for this year. "
                "The entity does not prove that a donor financed a particular expense."
                if attributed else
                "The annual report data start in 2019, so the funds of this year have no entity."
            ),
        },
        "contributors": contributors,
        "adjustments": adjustments,
        "reconciliation": reconciliation.to_dict("records"),
    }


def overview_entity_names(path: Path = DEFAULT_OVERVIEW_CLASSIFICATION) -> dict[str, str]:
    """Display names of the Secretariat overview entities, keyed by entity code.

    Entities outside the system entity list (missions, offices, UNMAS, OTHER, ...)
    then show the same name as on the overview, not a bare code.
    """
    entities = json.loads(path.read_text(encoding="utf-8"))["entities"]
    return {code: compact(entity["name"]) for code, entity in entities.items() if entity.get("name")}


SCHEDULE_NUMBER_COLUMNS = {"schedule_number": str, "base_schedule_number": str}


def read_stage2_csv(path: Path) -> pd.DataFrame:
    """Read a stage-2 table with schedule numbers kept as printed text ("4.10", not 4.1)."""
    header = pd.read_csv(path, nrows=0).columns
    dtype = {column: kind for column, kind in SCHEDULE_NUMBER_COLUMNS.items() if column in header}
    return pd.read_csv(path, dtype=dtype)


def export_all(
    stage2: Path = DEFAULT_STAGE2,
    crosswalk_path: Path = DEFAULT_CROSSWALK,
    manifest_path: Path = DEFAULT_MANIFEST,
    entities_path: Path = DEFAULT_ENTITIES,
    output: Path = DEFAULT_OUTPUT,
    xb_stage2: Path | None = None,
    overview_classification_path: Path = DEFAULT_OVERVIEW_CLASSIFICATION,
) -> None:
    required = [
        stage2 / "funds.csv",
        stage2 / "fund-years.csv",
        stage2 / "statement-facts.csv",
        stage2 / "counterparty-flows.csv",
        crosswalk_path,
        manifest_path,
        entities_path,
    ]
    missing = [str(path) for path in required if not path.exists()]
    if missing:
        raise FileNotFoundError(f"Missing trust-fund pipeline inputs: {missing}")
    funds = pd.read_csv(stage2 / "funds.csv")
    fund_years = read_stage2_csv(stage2 / "fund-years.csv")
    facts = read_stage2_csv(stage2 / "statement-facts.csv")
    flows = read_stage2_csv(stage2 / "counterparty-flows.csv")
    crosswalk = pd.read_csv(crosswalk_path)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    fund_years, schedule_groups = annotate_groups(fund_years, manifest)
    from trust_fund_mptf import extract_bundle, entity_crosswalk, extend_contributors, extend_spending as extend_mptf
    mptf_facts = extract_bundle(manifest, stage2)
    mptf_controls = pd.read_csv(stage2 / "mptf-source-controls.csv")
    mptf_crosswalk = entity_crosswalk()
    (crosswalk_path.parent / "mptf-entity-crosswalk.json").write_text(
        json.dumps(mptf_crosswalk, indent=2), encoding="utf-8")
    entities = json.loads(entities_path.read_text(encoding="utf-8"))
    entity_names = overview_entity_names(overview_classification_path)
    entity_names.update({
        item["entity"]: compact(item["entity_long"])
        for item in entities
        if item.get("entity") and item.get("entity_long")
    })
    output.mkdir(parents=True, exist_ok=True)
    years = sorted(int(year) for year in facts["calendar_year"].unique())
    description_rows = []
    for year in years:
        source = source_for_year(manifest, year)
        annual_funds = fund_years.loc[fund_years.calendar_year.eq(year)]
        schedules = dict(zip(annual_funds.fund_code, annual_funds.base_schedule_number))
        descriptions = extract_descriptions(Path(source["pdf_path"]), schedules)
        for code, annotation in descriptions.items():
            description_rows.append({
                "calendar_year": year, "fund_code": code,
                "base_schedule_number": schedules[code],
                "description": annotation["description"],
                "pdf_pages": ";".join(map(str, annotation["pdf_pages"])),
            })
        groups_by_fund = annual_funds.set_index("fund_code").to_dict("index")
        spending = build_entity_export(year, facts, crosswalk, source, entity_names, funds, descriptions, groups_by_fund)
        mptf_scope = extract_descriptions(Path(source["pdf_path"]), {"mptf": "8.1"})["mptf"]
        mptf_heading = schedule_groups.loc[schedule_groups.calendar_year.eq(year) & schedule_groups.schedule_group_code.eq("8")].iloc[0].to_dict()
        spending = extend_mptf(spending, year, mptf_facts, source, mptf_heading, entity_names, mptf_scope, mptf_crosswalk)
        contributors = build_contributor_export(
            year, flows, facts, funds, crosswalk, source, entity_names,
            {code: printed_fund_title(name) for code, name in zip(annual_funds.fund_code, annual_funds.fund_name)},
        )
        extend_contributors(contributors, mptf_facts, source, spending, mptf_controls)
        if xb_stage2 is not None:
            from secretariat_xb_frontend import extend_spending
            spending = extend_spending(spending, year, xb_stage2)
        json_dump(output / f"budget-trust-funds-{year}.json", spending)
        json_dump(output / f"trust-fund-contributors-{year}.json", contributors)
    pd.DataFrame(description_rows).to_csv(stage2 / "fund-descriptions.csv", index=False)
    fund_years.to_csv(stage2 / "fund-years.csv", index=False)
    schedule_groups.to_csv(stage2 / "schedule-groups.csv", index=False)
    print(f"Exported {len(years)} trust-fund entity and contributor datasets; {len(description_rows)} annual fund descriptions")
