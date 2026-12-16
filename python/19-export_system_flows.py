"""Export independent CEB spending dimensions without inferring cross-allocations.

Revenue is loaded separately by the frontend. Geography/SDGs describe organization
spending, not the destinations of any particular contributor's funding. Preserve
signed amounts, original geographic codes, and reporting discrepancies.
"""
import importlib.util
import json
from pathlib import Path

import pandas as pd
from ceb_data import GEOGRAPHIC_FIRST_YEAR, published_geographic_years, select_geographic_totals, select_sdg_expenses, resolve_geographic_reporting_entities
from utils import normalize_entity, GEOGRAPHIC_UN_SCOPE_INCLUDES, geographic_entity_label

# Country names and display regions come from the Locations export, so the
# two views group the same records in the same way.
spec = importlib.util.spec_from_file_location('geographic_export', Path(__file__).with_name('20-export_geographic_expenses.py'))
locations = importlib.util.module_from_spec(spec)
spec.loader.exec_module(locations)

SOURCE = Path('data/ceb/clean')
OUT = Path('public/data/system-flow-spending.json')
KINDS = {'COU': 'country', 'REG': 'region', 'SUB': 'subregion'}


def build_export(totals: pd.DataFrame, geography: pd.DataFrame, goals: pd.DataFrame) -> dict:
    # Flows start with the first published location year (owner decision D4).
    located = locations.locate_records(resolve_geographic_reporting_entities(geography, totals))
    frames = [totals[totals.calendar_year >= GEOGRAPHIC_FIRST_YEAR].copy(),
              published_geographic_years(select_geographic_totals(geography)),
              select_sdg_expenses(goals)]
    frames[2] = frames[2][frames[2].calendar_year >= GEOGRAPHIC_FIRST_YEAR].copy()
    frames[1] = resolve_geographic_reporting_entities(frames[1], frames[0])
    for frame in frames:
        if frame.amount.isna().any():
            raise ValueError('Missing spending amount')
        entity_column = 'entity_code' if 'entity_code' in frame else 'agency'
        frame['entity'] = frame[entity_column].map(normalize_entity)
    totals, geography, goals = frames
    # SDG reporting occasionally uses an alternative code or a sub-agency.
    # CEB's DPO alias denotes UN-DPO here, not the Secretariat department.
    # Infer parentage only from the same year's expense source, and only when
    # no agency with that code exists.
    goals.loc[goals.entity_code == 'DPO', 'entity'] = normalize_entity('UN-DPO')
    if 'sub_agency' in totals:
        for year, rows in totals.groupby('calendar_year'):
            agencies = set(rows.agency)
            parent_candidates = {}
            for _, row in rows.dropna(subset=['sub_agency']).iterrows():
                code = str(row.sub_agency)
                candidates = {code}
                prefix = str(row.agency) + '-'
                if code.startswith(prefix):
                    candidates.add(code[len(prefix):])
                for candidate in candidates:
                    parent_candidates.setdefault(candidate, set()).add(row.entity)
            for code, parents in parent_candidates.items():
                if code not in agencies and len(parents) == 1:
                    goals.loc[(goals.calendar_year == year) & (goals.entity_code == code), 'entity'] = next(iter(parents))
    unknown = set(geography.location_type) - set(KINDS)
    if unknown:
        raise ValueError(f'Unknown geography types: {unknown}')
    years = sorted(int(year) for year in set(totals.calendar_year) | set(geography.calendar_year) | set(goals.calendar_year))
    result = []
    anomaly_count = 0
    for year in years:
        t, g, s = [frame[frame.calendar_year == year] for frame in frames]
        entities = {}
        for entity in sorted(set(t.entity) | set(g.entity) | set(s.entity)):
            total_rows = t[t.entity == entity]
            total = float(total_rows.amount.sum()) if not total_rows.empty else None
            geos = []
            geographic_rows = g[g.entity == entity].fillna('')
            for (kind, name, region), rows in geographic_rows.groupby(['location_type', 'country/territory', 'region']):
                # Name, level and display region of the Locations record (M49
                # region; source parent kept in sourceRegion).
                record = located[(int(year), kind, name, region)]
                anomaly = record['region'] == 'Unresolved geographic classification'
                anomaly_count += int(anomaly)
                source_types = sorted(set(rows.source_location_type))
                notes = []
                if any(source_type != kind for source_type in source_types):
                    notes.append(f'Source location type {", ".join(source_types)} corrected to {kind} using the reviewed geographic-area crosswalk.')
                if anomaly:
                    notes.append('Source reports this location under Africa; geographic classification is inconsistent.')
                geos.append({'key': record['iso3'], 'label': record['name'],
                             'region': record['region'],
                             'sourceRegion': region, 'sourceLabel': name,
                             'sourceEntities': sorted(set(rows.source_agency)),
                             'sourceLocationTypes': source_types, 'note': ' '.join(notes) or None,
                             'kind': record['level'], 'amount': float(rows.amount.sum())})
            sdgs = []
            goal_rows = s[s.entity == entity].copy()
            goal_rows['goal'] = goal_rows.sdg_goal.astype(str).str.strip().str.lower()
            for key, rows in goal_rows.groupby('goal'):
                if key != 'x00' and key not in {str(n) for n in range(1, 18)}:
                    raise ValueError(f'Unknown SDG classification: {key}')
                sdgs.append({'key': 'unallocated' if key == 'x00' else key,
                             'label': 'Non-SDG' if key == 'x00' else f'SDG {key}',
                             'amount': float(rows.amount.sum())})
                if 'type_of_financial_information' in rows:
                    sdgs[-1]['financialInformationTypes'] = {
                        code: float(group.amount.sum())
                        for code, group in rows.groupby('type_of_financial_information')
                    }
            entities[entity] = {
                'total': total, 'geography': geos, 'goals': sdgs,
                'geographyDifference': None if total is None or year not in set(geography.calendar_year) else total - sum(row['amount'] for row in geos),
                'goalsDifference': None if total is None or year not in set(goals.calendar_year) else total - sum(row['amount'] for row in sdgs),
            }
        # The geographic "UN" code includes another organization in some
        # years (as labelled on Locations). The geography of both is compared
        # with the total of both; the included organization has no own
        # difference (in 2019 it also reports a small part separately).
        included = GEOGRAPHIC_UN_SCOPE_INCLUDES.get(year)
        owner = normalize_entity('UN')
        if included and (owner in entities or included in entities):
            if (owner not in entities or included not in entities
                    or entities[owner]['geographyDifference'] is None or entities[included]['geographyDifference'] is None):
                raise ValueError(f'Unexpected geographic scope of {owner} in {year}')
            entities[owner]['geographyScope'] = {'label': geographic_entity_label(owner, year), 'includes': [included]}
            entities[owner]['geographyDifference'] += entities[included]['geographyDifference']
            entities[included]['geographyIncludedIn'] = owner
            entities[included]['geographyDifference'] = None
        result.append({'year': year, 'availability': {
            'total': year in set(totals.calendar_year),
            'geography': year in set(geography.calendar_year),
            'goals': year in set(goals.calendar_year),
        }, 'entities': entities})
    return {
        'meta': {
            'source': 'CEB Financial Statistics', 'years': years, 'geographicAnomalyCount': anomaly_count,
            'sourceUrls': {
                'total': 'https://unsceb.org/assets/data/FS/expenses_sub_agency.csv',
                'geography': 'https://unsceb.org/assets/data/FS/expenses_by_country_region_sub_agency.csv',
                'goals': 'https://unsceb.org/assets/data/FS/expenses_sdgs.csv',
            },
            'notes': [
                'Independent reported expenditure dimensions; not traced allocations of contributor funding.',
                'All available years use the current CEB release; source vintage and hashes are recorded in ceb-source.json. Geography selects E06 total expense records.',
                'SDG DPO is normalized to UN-DPO; separately reported sub-agencies are rolled into the same-year CEB expense-source parent where uniquely identified.',
                'SDGs include EXP accrual expenses and BUD/legacy BUG budgetary-basis expenditure. Original financial-information codes and signed differences are retained.',
                'Country names and display regions follow the Locations export (M49 region; the source parent is kept as sourceRegion).',
                'In 2012-2017 the geographic UN code includes UN-Habitat and in 2018-2019 peacekeeping; geographyScope gives the label and geographyDifference compares with the total of both.',
                'Source labels and original location codes are retained. Known geographic areas reported as COU use the reviewed region/subregion crosswalk; correction notes disclose the change.',
                'X00/x00 is retained as not allocated to a goal; signed reporting differences are not allocated to goals.',
                'Net amounts include negative adjustments. Inter-agency transfers are not eliminated.',
            ],
        }, 'data': result,
    }


if __name__ == '__main__':
    output = build_export(*[pd.read_csv(SOURCE / name) for name in (
        'expenses_sub_agency.csv', 'expenses_by_country_region_sub_agency.csv', 'expenses_sdgs.csv')])
    OUT.write_text(json.dumps(output, separators=(',', ':'), allow_nan=False) + '\n')
    print(f'{OUT}: {len(output["data"])} years')
