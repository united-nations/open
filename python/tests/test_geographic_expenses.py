"""Geographic export must preserve independent reported amounts across all years."""
import importlib.util
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
import pandas as pd
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'python'))
from ceb_data import normalize_frame, normalize_geographic_locations, published_geographic_years, select_geographic_totals, select_sdg_expenses
from utils import GEOGRAPHIC_AREA_TYPES, M49_AREA_PARENTS, M49_REGION_BY_ISO3, canonical_geographic_area, geographic_entity_label, normalize_entity
spec = importlib.util.spec_from_file_location('geographic_export', ROOT / 'python/20-export_geographic_expenses.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class GeographicTests(unittest.TestCase):
    def test_reviewed_areas_are_corrected_without_changing_money_or_countries(self):
        names = [*GEOGRAPHIC_AREA_TYPES, 'South Africa', 'Micronesia (Federated States of)', 'Türkiye', 'Global and Interregional', 'Unknown area']
        source = pd.DataFrame([
            dict(calendar_year=2025, agency='UN', **{'country/territory': name},
                 location_type='REG' if name.startswith('Global') else 'COU',
                 region='Source parent', amount=-5 if index % 2 else 100)
            for index, name in enumerate(names)
        ])
        prepared = normalize_geographic_locations(source)
        pd.testing.assert_frame_equal(prepared.drop(columns=['source_location_type', 'location_type']), source.drop(columns='location_type'), check_exact=True)
        self.assertEqual(prepared.source_location_type.tolist(), source.location_type.tolist())
        for index, name in enumerate(names):
            self.assertEqual(prepared.iloc[index].location_type, GEOGRAPHIC_AREA_TYPES.get(name, source.iloc[index].location_type))
        pd.testing.assert_frame_equal(normalize_geographic_locations(prepared), prepared)
        self.assertEqual(source.location_type.tolist(), ['REG' if name.startswith('Global') else 'COU' for name in names])

    def test_conservative_normalization_preserves_existing_classifications(self):
        source = pd.DataFrame({'country/territory': ['\xa0  eastern  EUROPE ', 'Eastern Europe', 'Northern America', 'Eastern Europe Office'],
                               'location_type': ['COU', 'SUB', 'REG', 'COU']})
        prepared = normalize_geographic_locations(source)
        self.assertEqual(prepared.location_type.tolist(), ['SUB', 'SUB', 'REG', 'COU'])
        self.assertEqual(prepared.source_location_type.tolist(), ['COU', 'SUB', 'REG', 'COU'])
        self.assertEqual(canonical_geographic_area(source.iloc[0]['country/territory']), 'Eastern Europe')
        self.assertIsNone(canonical_geographic_area('Eastern Europe Office'))

    def test_preparation_and_exports_correct_the_entire_historical_source(self):
        raw = pd.read_csv(ROOT / 'data/ceb/raw/expenses_by_country_region_sub_agency.csv')
        prepared = normalize_frame(raw)
        pd.testing.assert_frame_equal(prepared.drop(columns=['source_location_type', 'location_type']), raw.drop(columns='location_type'), check_exact=True)
        self.assertEqual(prepared.source_location_type.tolist(), raw.location_type.tolist())
        known = raw['country/territory'].map(canonical_geographic_area).notna()
        corrected = known & (raw.location_type == 'COU')
        self.assertTrue(corrected.any())
        self.assertFalse(((prepared.location_type == 'COU') & known).any())
        selected = published_geographic_years(select_geographic_totals(prepared))  # D4: from 2012
        for year, frame in selected.groupby('calendar_year'):
            rows = json.loads((ROOT / f'public/data/geographic-expenses-{year}.json').read_text())
            countries = json.loads((ROOT / f'public/data/country-expenses-{year}.json').read_text())
            self.assertFalse(any(canonical_geographic_area(row['name']) for row in countries))
            for row in rows:
                if canonical_geographic_area(row['name']):
                    self.assertNotEqual(row['level'], 'country')
                    self.assertNotEqual((row['lat'], row['long']), (-52, -135))
            raw_year = raw[(raw.calendar_year == year) & (raw.expenses_type == 'E06')]
            # Two published same-year expense parent relationships establish
            # these geographic reporting aliases. 2017 UNRISD stays separate:
            # that year's source does not establish a parent.
            parent_rollups = {(2018, 'UNRISD'): 'UN Secretariat', (2020, 'Tech Bank'): 'UN Secretariat'}
            identities = raw_year.agency.map(lambda name: parent_rollups.get((year, name), normalize_entity(name)))
            expected = raw_year.groupby(identities).amount.sum()
            actual = {}
            for row in rows:
                for entity, amount in row['entities'].items():
                    actual[entity] = actual.get(entity, 0) + amount
            self.assertEqual(set(actual), set(expected.index))
            for entity, amount in expected.items():
                self.assertAlmostEqual(actual[entity], amount, places=3)
            corrected_names = set(frame.loc[(frame.source_location_type == 'COU') & (frame.location_type != 'COU'), 'country/territory'])
            for name in corrected_names:
                matches = [row for row in rows if row['name'] == canonical_geographic_area(name)]
                self.assertTrue(matches)
                self.assertTrue(any('COU' in row['sourceLocationTypes'] for row in matches))
                self.assertTrue(any(any('classification conflict' in note for note in row['notes']) for row in matches))
            if year in (2024, 2025):
                # The 20 ocean-fallback labels plus two areas previously
                # misresolved by country_converter to real country ISO codes.
                self.assertEqual(len(corrected_names), 22)
                self.assertTrue({'Southern Africa', 'Micronesia'}.issubset(corrected_names))

    def test_every_year_preserves_source_totals_and_levels(self):
        source = published_geographic_years(select_geographic_totals(pd.read_csv(ROOT / 'data/ceb/clean/expenses_by_country_region_sub_agency.csv')))
        for year, frame in source.groupby('calendar_year'):
            rows = json.loads((ROOT / f'public/data/geographic-expenses-{year}.json').read_text())
            self.assertEqual(len(rows), len({r['iso3'] for r in rows}))
            self.assertAlmostEqual(sum(r['total'] for r in rows), frame.amount.sum(), places=3)
            for row in rows:
                self.assertAlmostEqual(row['total'], sum(row['entities'].values()), places=4)
            # Named areas take their level from the reviewed crosswalk (one node per area).
            kinds = [GEOGRAPHIC_AREA_TYPES.get(canonical_geographic_area(name) or '', kind)
                     for name, kind in zip(frame['country/territory'].fillna(''), frame.location_type)]
            for kind, level in [('COU', 'country'), ('SUB', 'subregion')]:
                self.assertAlmostEqual(sum(r['total'] for r in rows if r['level'] == level), frame.loc[[k == kind for k in kinds], 'amount'].sum(), places=3)
            # C-08: one node per named area and year.
            areas = [r['name'] for r in rows if r['level'] in ('region', 'subregion')]
            self.assertEqual(len(areas), len(set(areas)), year)
            for row in rows:
                if canonical_geographic_area(row['name']) and row['level'] != 'country':
                    self.assertEqual(row['region'], M49_AREA_PARENTS[row['name']])
            self.assertTrue(all(r['notes'] for r in rows if r['level'] != 'country'))

    def test_unknown_countries_stay_distinct_and_corrections_are_flagged(self):
        source = pd.DataFrame([
            {'calendar_year': 2024, 'agency': 'UN', 'country/territory': name, 'region': 'Africa', 'location_type': kind, 'amount': amount}
            for name, kind, amount in [('Unknown A', 'COU', 100), ('Unknown B', 'COU', -5), ('Eastern Europe', 'SUB', 10), ('Türkiye', 'SUB', 20)]
        ])
        with patch.object(module.expenses, 'get_iso3', return_value='not found'):
            rows = module.build_geography(source)[2024]
        self.assertEqual(len(rows), 4)
        self.assertEqual(sum(r['total'] for r in rows), 125)
        for row in rows:
            self.assertTrue(row['notes'])
            if row['level'] == 'subregion':
                self.assertNotEqual(row['region'], 'Africa')
                self.assertTrue(any('conflict' in note for note in row['notes']))

    def test_conflicting_country_parents_preserve_signed_entity_amounts_and_use_m49(self):
        source = pd.DataFrame([
            {'calendar_year': 2024, 'agency': entity, 'country/territory': label,
             'region': parent, 'location_type': 'COU', 'amount': amount}
            for label, parent, entity, amount in [
                ('Country A', 'Europe', 'UN', 100),
                ('Country A alias', 'Africa', 'UN', -5),
                ('Country A', 'Africa', 'UNICEF', 5),
            ]
        ])
        with patch.object(module.expenses, 'get_iso3', return_value='UKR'):
            rows = module.build_geography(source)[2024]
        self.assertEqual(len(rows), 1)
        row = rows[0]
        self.assertEqual(row['total'], 100)
        self.assertEqual(row['entities'], {'UN Secretariat': 95, 'UNICEF': 5})
        self.assertEqual(row['region'], 'Europe')  # M49 region of UKR (review C-07)
        self.assertEqual(row['name'], 'Ukraine')
        self.assertIsNone(row['sourceRegion'])
        # A net-zero parent is still a reported, conflicting classification.
        self.assertEqual(row['sourceRegions'], [
            {'region': 'Africa', 'total': 0, 'entities': {'UN Secretariat': -5, 'UNICEF': 5}},
            {'region': 'Europe', 'total': 100, 'entities': {'UN Secretariat': 100}},
        ])
        self.assertTrue(any('multiple parent regions' in note for note in row['notes']))
        self.assertEqual(row['sourceLabels'], ['Country A', 'Country A alias'])

    def test_all_country_exports_preserve_each_source_parent_and_entity(self):
        source = published_geographic_years(select_geographic_totals(pd.read_csv(ROOT / 'data/ceb/raw/expenses_by_country_region_sub_agency.csv')))
        source = source[source.location_type == 'COU'].copy()
        source['entity'] = source.agency.map(normalize_entity)
        # These same-year reporting parents are explicitly established by the
        # expense source (also checked independently above).
        for year, child in [(2018, 'UNRISD'), (2020, 'Tech Bank')]:
            source.loc[(source.calendar_year == year) & (source.agency == child), 'entity'] = 'UN Secretariat'
        conflicts = []
        for year, frame in source.groupby('calendar_year'):
            rows = json.loads((ROOT / f'public/data/geographic-expenses-{year}.json').read_text())
            for row in (row for row in rows if row['level'] == 'country'):
                country = frame[frame['country/territory'].isin(row['sourceLabels'])]
                expected = country.groupby(['region', 'entity']).amount.sum().to_dict()
                actual = {
                    (part['region'], entity): amount
                    for part in row['sourceRegions']
                    for entity, amount in part['entities'].items()
                }
                self.assertEqual(set(actual), set(expected), (year, row['name']))
                for key, amount in expected.items():
                    self.assertAlmostEqual(actual[key], amount, places=4, msg=f'{year} {row["name"]} {key}')
                for part in row['sourceRegions']:
                    self.assertAlmostEqual(part['total'], sum(part['entities'].values()), places=4)
                self.assertAlmostEqual(sum(part['total'] for part in row['sourceRegions']), row['total'], places=4)
                parents = set(country.region)
                if len(parents) > 1:
                    conflicts.append((int(year), row['iso3']))
                    self.assertEqual(row['region'], M49_REGION_BY_ISO3.get(row['iso3'], 'Unresolved geographic classification'))
                    self.assertIsNone(row['sourceRegion'])
                    self.assertTrue(any('multiple parent regions' in note for note in row['notes']))
                else:
                    self.assertEqual(row['sourceRegion'], next(iter(parents)))
        for iso3 in ['UKR', 'BEL', 'CHN']:
            self.assertIn((2022, iso3), conflicts)
        ukraine = next(row for row in json.loads((ROOT / 'public/data/geographic-expenses-2022.json').read_text()) if row['iso3'] == 'UKR')
        self.assertAlmostEqual(ukraine['total'], 2158286838.27, places=2)
        self.assertAlmostEqual(next(part['total'] for part in ukraine['sourceRegions'] if part['region'] == 'Africa'), 267861, places=2)

    def test_unallocated_sdgs_match_source(self):
        source = select_sdg_expenses(pd.read_csv(ROOT / 'data/ceb/clean/expenses_sdgs.csv'))
        for year, frame in source.groupby('calendar_year'):
            exported = json.loads((ROOT / f'public/data/sdg-expenses-{year}.json').read_text())
            self.assertAlmostEqual(exported['non_sdg']['total'], frame.loc[frame.sdg_goal.str.lower() == 'x00', 'amount'].sum(), places=3)
            control = json.loads((ROOT / f'public/data/entity-spending-{year}.json').read_text())
            self.assertAlmostEqual(sum(r['total'] for r in exported.values()), sum(row['amount'] for row in control), places=3)
            self.assertNotIn('unallocated', exported)

    def test_country_names_and_regions_agree_across_exports(self):
        # C-07 / C-10: one UN name and one M49 region per ISO3 in both exports.
        for path in sorted(ROOT.glob('public/data/country-expenses-*.json')):
            year = path.stem.rsplit('-', 1)[1]
            countries = {row['iso3']: row for row in json.loads(path.read_text())}
            geo = {row['iso3']: row for row in json.loads((ROOT / f'public/data/geographic-expenses-{year}.json').read_text()) if row['level'] == 'country'}
            self.assertEqual(set(countries), set(geo))
            for iso3, row in countries.items():
                self.assertEqual(row['name'], geo[iso3]['name'], (year, iso3))
                self.assertEqual(row['region'], geo[iso3]['region'], (year, iso3))
                self.assertNotEqual(row['region'], 'Unresolved geographic classification', (year, iso3))

    def test_un_code_scope_is_labelled_by_year(self):
        # C-09: the CEB "UN" geographic code includes UN-Habitat 2012-2017 and
        # peacekeeping 2018-2019. The key stays "UN Secretariat"; the scope is a label.
        # Owner decision D4: Locations starts in 2012.
        for family in ('geographic-expenses', 'country-expenses', 'function-geography'):
            self.assertFalse((ROOT / f'public/data/{family}-2010.json').exists())
            self.assertFalse((ROOT / f'public/data/{family}-2011.json').exists())
        for family in ('geographic-expenses', 'country-expenses'):
            for year in range(2012, 2026):
                rows = json.loads((ROOT / f'public/data/{family}-{year}.json').read_text())
                for row in rows:
                    labels = row.get('entityLabels', {})
                    if 'UN Secretariat' in row['entities'] and year <= 2019:
                        self.assertEqual(labels, {'UN Secretariat': geographic_entity_label('UN Secretariat', year)},
                                         (family, year, row['name']))
                    else:
                        self.assertEqual(labels, {}, (family, year, row['name']))

    def test_every_entity_key_resolves_to_an_organization_record(self):
        # #entity= links from the location panels open the organization sidebar,
        # which needs a financial record with the same key in that year.
        for family in ('geographic-expenses', 'country-expenses'):
            for path in sorted((ROOT / 'public/data').glob(f'{family}-*.json')):
                year = int(path.stem.rsplit('-', 1)[1])
                spending = ROOT / f'public/data/entity-spending-{year}.json'
                if not spending.exists():
                    continue
                organizations = {row['entity'] for row in json.loads(spending.read_text())}
                keys = {entity for row in json.loads(path.read_text()) for entity in row['entities']}
                keys |= {entity for row in json.loads(path.read_text())
                         for region in row.get('sourceRegions', []) for entity in region['entities']}
                # Reviewed exception: CEB reports UNRISD geography separately in
                # 2017, but its expenses only inside the UN aggregate (no
                # same-year parent row, so none is inferred). Pre-existing.
                known = {'UNRISD'} if year == 2017 else set()
                self.assertEqual(keys - organizations, known, path.name)

if __name__ == '__main__':
    unittest.main()
