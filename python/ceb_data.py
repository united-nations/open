"""Shared CEB source validation and selection of independent expense totals."""
import numpy as np
import pandas as pd
from utils import GEOGRAPHIC_AREA_TYPES, canonical_geographic_area


# CEB Standard II function names shared by the independent and geographic exports.
CEB_FUNCTIONS = {
    'Other (combined Normative and Technical Cooperation)': 'legacy-other',
    'Development Assistance': 'development',
    'Humanitarian Assistance': 'humanitarian',
    'Peace Operations': 'peace',
    'Global Agenda and Specialised Assistance': 'global',
    'Global Agenda and Specialized Assistance': 'global',
}


def normalize_geographic_locations(frame: pd.DataFrame) -> pd.DataFrame:
    """Repair known area names coded COU without changing rows or amounts.

    Preserve the downloaded code independently of the corrected display type.
    Other source classifications (including REG/SUB disagreements) are retained.
    Unknown country labels remain unresolved downstream; no country is guessed.
    """
    frame = frame.copy()
    if 'source_location_type' not in frame:
        frame['source_location_type'] = frame['location_type']
    areas = frame['country/territory'].map(
        lambda name: canonical_geographic_area(name) if isinstance(name, str) else None
    )
    corrected = (frame.location_type == 'COU') & areas.notna()
    frame.loc[corrected, 'location_type'] = areas[corrected].map(GEOGRAPHIC_AREA_TYPES)
    return frame


def normalize_frame(frame: pd.DataFrame) -> pd.DataFrame:
    frame = frame.copy()
    frame.columns = [str(c).strip().lower().replace(' ', '_').replace('usd_amount', 'amount') for c in frame.columns]
    frame['calendar_year'] = pd.to_numeric(frame.calendar_year, errors='raise').astype(int)
    # A blank remains unknown. It is never silently converted to a zero contribution.
    frame['amount'] = pd.to_numeric(frame.amount, errors='raise')
    if np.isinf(frame.amount).any():
        raise ValueError('Non-finite CEB amount')
    if {'location_type', 'country/territory'}.issubset(frame.columns):
        frame = normalize_geographic_locations(frame)
    return frame


# First published year of the CEB location data (owner decision D4). 2010
# covers 30 organizations with no organization controls; 2011 covers 80 per
# cent of the control (no peacekeeping). From 2012 the totals match the controls.
GEOGRAPHIC_FIRST_YEAR = 2012


def published_geographic_years(frame: pd.DataFrame) -> pd.DataFrame:
    """Rows of the years that the Locations exports publish (GEOGRAPHIC_FIRST_YEAR on)."""
    return frame[frame.calendar_year >= GEOGRAPHIC_FIRST_YEAR].copy()


def select_geographic_totals(frame: pd.DataFrame) -> pd.DataFrame:
    """E06 is the total; E06A/B/C are overlapping components, not additional money.

    Legacy archived schemas and synthetic fixtures have no expense-type column.
    An explicitly supplied but missing/unknown type fails rather than losing rows.
    """
    if frame.amount.isna().any():
        raise ValueError('Missing geographic expense amount')
    if 'expenses_type' not in frame:
        return normalize_geographic_locations(frame) if {'location_type', 'country/territory'}.issubset(frame.columns) else frame.copy()
    unknown = set(frame.expenses_type) - {'E06', 'E06A', 'E06B', 'E06C'}
    if unknown:
        raise ValueError(f'Unknown or missing CEB expense types: {unknown}')
    totals = frame[frame.expenses_type == 'E06'].copy()
    if set(totals.calendar_year) != set(frame.calendar_year):
        raise ValueError('Geographic expense year has no E06 total records')
    return normalize_geographic_locations(totals) if {'location_type', 'country/territory'}.issubset(totals.columns) else totals


def select_sdg_expenses(frame: pd.DataFrame) -> pd.DataFrame:
    """Keep accrual (EXP) and budgetary-basis (BUD/legacy BUG) expenditure.

    Standard V permits budgetary-basis expenditure, not planned budgets. Keep
    the original financial-information code for provenance, including mixed
    reporting within an entity/year; do not infer an allocation or drop a basis.
    """
    if 'type_of_financial_information' not in frame:
        return frame.copy()
    unknown = set(frame.type_of_financial_information) - {'EXP', 'BUD', 'BUG'}
    if unknown:
        raise ValueError(f'Unknown SDG financial information types: {unknown}')
    actuals = frame.copy()
    if actuals.amount.isna().any():
        raise ValueError('Missing SDG expense amount')
    return actuals


def revenue_controls(revenue: pd.DataFrame) -> pd.DataFrame:
    """Sum reported amounts from CEB's main revenue file."""
    from utils import normalize_entity
    revenue = revenue.copy()
    revenue['agency'] = revenue.agency.map(normalize_entity)
    keys = ['calendar_year', 'agency', 'rev_type']
    groups = revenue.groupby(keys).amount
    values = groups.sum(min_count=1)
    if values.isna().any():
        raise ValueError('Unresolved missing revenue control')
    # A blank cell inside a reported group is unknown. The control is the sum
    # of the reported cells and carries the count of blanks as a partial flag.
    missing = groups.apply(lambda amounts: int(amounts.isna().sum())).rename('missing_cells')
    return pd.concat([values.rename('amount'), missing], axis=1).reset_index()


def is_secretariat_unit(entity: str) -> bool:
    """A CEB recipient code for a UN Secretariat unit ("UN-OCHA", "UNRISD")."""
    from utils import normalize_entity, CEB_SECRETARIAT_REPORTING_UNITS
    name = normalize_entity(entity)
    return (name.startswith('UN-') and name[3:] in CEB_SECRETARIAT_REPORTING_UNITS) or name in CEB_SECRETARIAT_REPORTING_UNITS


def select_contributor_reporting_entities(frame, entity_column, controls):
    """Match contributor recipients to the same reported entity/year controls.

    A Secretariat unit without its own control that year ("UN-OCHA",
    "UN-UNDRR", UNRISD in 2017-2018) reports through the UN Secretariat
    (Standard I, March 2024 edition, printed p.7, footnote 6), so its rows
    count under the UN Secretariat. The source code stays in source_entity.
    """
    from utils import normalize_entity
    frame = frame.copy()
    # This alias belongs to CEB detail, not the shared Secretariat entity map.
    frame[entity_column] = frame[entity_column].map(normalize_entity).replace({'DPO': normalize_entity('UN-DPO')})
    keys = controls[['calendar_year', 'agency']].copy()
    keys['agency'] = keys.agency.map(normalize_entity)
    keys = keys.rename(columns={'agency': entity_column}).drop_duplicates()
    reporting = set(map(tuple, keys.to_numpy()))
    secretariat = normalize_entity('UN')
    units = [(year, entity) not in reporting and (year, secretariat) in reporting and is_secretariat_unit(entity)
             for year, entity in zip(frame.calendar_year, frame[entity_column])]
    frame.loc[units, entity_column] = secretariat
    return frame.merge(keys, on=['calendar_year', entity_column], how='inner', validate='many_to_one')


def resolve_reporting_entities(frame, entity_column, controls, breakdowns):
    """Resolve sub-entities through published parent rows, only without own controls."""
    from utils import normalize_entity, CEB_SECRETARIAT_REPORTING_UNITS
    frame = frame.copy()
    frame[entity_column] = frame[entity_column].map(normalize_entity)
    for year, rows in frame.groupby('calendar_year'):
        reporting = set(controls.loc[controls.calendar_year == year, 'agency'].map(normalize_entity))
        parents = {}
        for source, agency_column, sub_column in breakdowns:
            for _, row in source[source.calendar_year == year].dropna(subset=[sub_column]).iterrows():
                parent = normalize_entity(row[agency_column])
                child = str(row[sub_column])
                aliases = {child}
                if child.startswith('UN-'):
                    aliases.add(child[3:])
                for alias in aliases:
                    parents.setdefault(normalize_entity(alias), set()).add(parent)
        # Standard I lists UNRISD and the Technology Bank as reporting through UN
        # (March 2024 edition, printed p.7, footnote 6). Standalone controls win.
        for child in CEB_SECRETARIAT_REPORTING_UNITS:
            for alias in (child, 'UN-' + child):
                parents.setdefault(normalize_entity(alias), set()).add(normalize_entity('UN'))
        # CEB uses DPO for the peacekeeping aggregate in some detail files.
        # Elsewhere DPO identifies the Secretariat department, so scope it here.
        parents['DPO'] = {normalize_entity('UN-DPO')}
        for entity in rows[entity_column].unique():
            candidates = parents.get(entity, set()) & reporting
            if entity not in reporting:
                if len(candidates) != 1:
                    raise ValueError(f'Unresolved CEB reporting entity: {year} {entity}')
                frame.loc[(frame.calendar_year == year) & (frame[entity_column] == entity), entity_column] = next(iter(candidates))
    return frame


def resolve_geographic_reporting_entities(frame: pd.DataFrame, controls: pd.DataFrame) -> pd.DataFrame:
    """Use explicit same-year expense-source parents, retaining partial records.

    Geographic coverage starts earlier than expense controls. A source-only
    reporting unit without a published same-year relationship remains separate,
    except a UN Secretariat unit (UNRISD in 2017): when the UN Secretariat
    reports that year, the unit reports through it (Standard I, as for revenue
    and SDG expenses), so all views show it inside the UN Secretariat.
    """
    from utils import normalize_entity
    frame = frame.copy()
    if 'source_agency' not in frame:
        frame['source_agency'] = frame.agency
    frame['agency'] = frame.agency.map(normalize_entity)
    for year, rows in frame.groupby('calendar_year'):
        source = controls[controls.calendar_year == year]
        reporting = set(source.agency.map(normalize_entity))
        parents = {}
        if 'sub_agency' in source:
            for _, row in source.dropna(subset=['sub_agency']).iterrows():
                child = str(row.sub_agency)
                aliases = {child}
                prefix = str(row.agency) + '-'
                if child.startswith(prefix):
                    aliases.add(child[len(prefix):])
                for alias in aliases:
                    parents.setdefault(normalize_entity(alias), set()).add(normalize_entity(row.agency))
        for entity in rows.agency.unique():
            if entity in reporting:
                continue
            candidates = parents.get(entity, set()) & reporting
            if len(candidates) > 1:
                raise ValueError(f'Ambiguous geographic reporting parent: {year} {entity}')
            if not candidates and is_secretariat_unit(entity) and normalize_entity('UN') in reporting:
                candidates = {normalize_entity('UN')}
            if candidates:
                frame.loc[(frame.calendar_year == year) & (frame.agency == entity), 'agency'] = next(iter(candidates))
    return frame


# Source identifiers carried beside the Open UN organization names. A figure
# keeps every CEB entity code that its source rows print, so roll-ups of
# sub-entities and alias spellings (UNWTO, DPKO, DPO, UN-HABITAT) stay visible.
SOURCE_CODE_SEPARATOR = '|'


def join_source_codes(codes) -> str:
    return SOURCE_CODE_SEPARATOR.join(sorted({str(code) for code in codes}))


def split_source_codes(value) -> set[str]:
    if value is None or (isinstance(value, float) and np.isnan(value)) or value == '':
        return set()
    return set(str(value).split(SOURCE_CODE_SEPARATOR))


def source_codes_by_entity(frame: pd.DataFrame, entity_column: str, code_column: str) -> dict[str, list[str]]:
    """Sorted distinct source codes for each displayed organization in frame."""
    return {str(entity): sorted({str(code) for code in codes})
            for entity, codes in frame.groupby(entity_column, sort=True)[code_column]}


def revenue_control_source_codes(raw_path='data/ceb/raw/revenue.csv',
                                 clean_path='data/ceb/clean/revenue.csv') -> dict[tuple[int, str], set[str]]:
    """CEB agency codes of the revenue controls, read from the raw file.

    The clean revenue file already carries Open UN names. The raw file must
    give the same amounts for every year and organization, so the codes add
    identity only and never change a figure.
    """
    from utils import normalize_entity
    raw = pd.read_csv(raw_path)
    clean = pd.read_csv(clean_path)
    raw['name'] = raw.agency.map(normalize_entity)
    raw_totals = raw.groupby(['calendar_year', 'name']).amount.sum(min_count=1)
    clean_totals = clean.groupby(['calendar_year', 'agency']).amount.sum(min_count=1)
    clean_totals.index.names = raw_totals.index.names
    if set(raw_totals.index) != set(clean_totals.index):
        raise ValueError('Raw and clean CEB revenue controls cover different organizations or years')
    difference = raw_totals.subtract(clean_totals)
    if (difference.abs() > 0).any() or (raw_totals.isna() != clean_totals.reindex(raw_totals.index).isna()).any():
        raise ValueError('Raw and clean CEB revenue control amounts differ')
    return {(int(year), str(name)): set(rows.agency.astype(str))
            for (year, name), rows in raw.groupby(['calendar_year', 'name'])}
