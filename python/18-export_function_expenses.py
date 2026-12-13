"""Export CEB Standard II functions, preserving the separate pre-2018 legacy category."""
import json
from pathlib import Path

import pandas as pd
from utils import normalize_entity
from ceb_data import CEB_FUNCTIONS as FUNCTIONS, source_codes_by_entity

SOURCE = Path('data/ceb/clean/expenses_sub_agency.csv')
OUT = Path('public/data/function-expenses.json')



def build_export(frame: pd.DataFrame) -> dict:
    frame = frame.copy()
    unknown = set(frame.transaction_type) - set(FUNCTIONS)
    if unknown:
        raise ValueError(f'Unrecognized CEB functions: {sorted(unknown)}')
    if frame.amount.isna().any():
        raise ValueError('Missing CEB expense amounts')
    frame['entity'] = frame.agency.map(normalize_entity)
    frame['function'] = frame.transaction_type.map(FUNCTIONS)
    years = []
    for year, rows in frame.groupby('calendar_year', sort=True):
        entities = {}
        for entity, values in rows.groupby('entity', sort=True):
            entities[entity] = {key: float(value) for key, value in values.groupby('function').amount.sum().items()}
        totals = {key: float(value) for key, value in rows.groupby('function').amount.sum().items()}
        years.append({'year': int(year), 'total': float(rows.amount.sum()), 'functions': totals, 'entities': entities,
                      'sourceCodes': source_codes_by_entity(rows, 'entity', 'agency')})
    return {'meta': {
        'source': 'CEB Financial Statistics — Standard II: UN system function',
        'sourceUrl': 'https://unsceb.org/statistics/expenses-by-function/',
        'downloadUrl': 'https://unsceb.org/assets/data/FS/expenses_sub_agency.csv',
        'years': [row['year'] for row in years],
        'classificationStartYear': 2018,
    }, 'data': years}


if __name__ == '__main__':
    result = build_export(pd.read_csv(SOURCE))
    OUT.write_text(json.dumps(result, indent=2) + '\n')
    print(f'Exported {len(result["data"])} years to {OUT}')
