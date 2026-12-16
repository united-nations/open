"""Independent-dimension reconciliation and preservation of source limitations."""
import importlib.util
import sys
import unittest
from pathlib import Path

import pandas as pd
from ceb_data import select_geographic_totals, select_sdg_expenses

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'python'))
spec = importlib.util.spec_from_file_location('flow_export', ROOT / 'python/19-export_system_flows.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class FlowTests(unittest.TestCase):
    def test_goal_flows_include_budgetary_expenditure_and_retain_basis(self):
        totals = pd.DataFrame([dict(calendar_year=2024, agency='UN', amount=100)])
        geography = pd.DataFrame([
            {'calendar_year': 2024, 'agency': 'UN', 'amount': 100, 'location_type': 'COU', 'country/territory': 'France', 'region': 'Europe'},
        ])
        goals = pd.DataFrame([
            dict(calendar_year=2024, entity_code='UN', amount=20, sdg_goal='1', type_of_financial_information='EXP'),
            dict(calendar_year=2024, entity_code='UN', amount=70, sdg_goal='1', type_of_financial_information='BUD'),
            dict(calendar_year=2024, entity_code='UN', amount=10, sdg_goal='x00', type_of_financial_information='BUG'),
        ])
        entity = module.build_export(totals, geography, goals)['data'][0]['entities']['UN Secretariat']
        self.assertEqual(entity['goalsDifference'], 0)
        goal = next(row for row in entity['goals'] if row['key'] == '1')
        self.assertEqual(goal['amount'], 90)
        self.assertEqual(goal['financialInformationTypes'], {'BUD': 70, 'EXP': 20})

    def test_corrected_geography_retains_source_codes_and_discloses_change(self):
        totals = pd.DataFrame([dict(calendar_year=2024, agency='UN', amount=100)])
        geography = pd.DataFrame([
            {'calendar_year': 2024, 'agency': 'UN', 'amount': 70, 'location_type': 'COU', 'country/territory': 'Southern Africa', 'region': 'Africa'},
            {'calendar_year': 2024, 'agency': 'UN', 'amount': 30, 'location_type': 'COU', 'country/territory': 'South Africa', 'region': 'Africa'},
        ])
        goals = pd.DataFrame([dict(calendar_year=2024, entity_code='UN', amount=100, sdg_goal='1')])
        rows = module.build_export(totals, geography, goals)['data'][0]['entities']['UN Secretariat']['geography']
        corrected = next(row for row in rows if row['label'] == 'Southern Africa')
        country = next(row for row in rows if row['label'] == 'South Africa')
        self.assertEqual(corrected['kind'], 'subregion')
        self.assertEqual(corrected['sourceLocationTypes'], ['COU'])
        self.assertIn('corrected to SUB', corrected['note'])
        self.assertEqual(country['kind'], 'country')
        self.assertEqual(country['sourceLocationTypes'], ['COU'])
        self.assertIsNone(country['note'])
        self.assertEqual(sum(row['amount'] for row in rows), 100)

    def test_signed_amounts_unallocated_and_missing_reports(self):
        totals = pd.DataFrame([dict(calendar_year=2024, agency='UN', amount=100)])
        geography = pd.DataFrame([
            {'calendar_year': 2024, 'agency': 'UN', 'amount': 80, 'location_type': 'COU', 'country/territory': 'France', 'region': 'Europe'},
            {'calendar_year': 2024, 'agency': 'UN', 'amount': -10, 'location_type': 'REG', 'country/territory': 'Global', 'region': 'Global'},
        ])
        goals = pd.DataFrame([
            dict(calendar_year=2024, entity_code='UN', amount=75, sdg_goal='1'),
            dict(calendar_year=2024, entity_code='UN', amount=10, sdg_goal='x00'),
            dict(calendar_year=2024, entity_code='UN', amount=5, sdg_goal='X00'),
        ])
        e = module.build_export(totals, geography, goals)['data'][0]['entities']['UN Secretariat']
        self.assertEqual(e['geographyDifference'], 30)
        self.assertEqual(e['goalsDifference'], 10)
        self.assertEqual(next(g['amount'] for g in e['goals'] if g['key'] == 'unallocated'), 15)
        self.assertTrue(any(g['amount'] < 0 for g in e['geography']))

    def test_locations_names_regions_and_scope(self):
        totals = pd.DataFrame([dict(calendar_year=2018, agency='UN', amount=60),
                               dict(calendar_year=2018, agency='UN-DPO', amount=40)])
        geography = pd.DataFrame([
            {'calendar_year': 2018, 'agency': 'UN', 'amount': 50, 'location_type': 'COU', 'country/territory': 'Turkey', 'region': 'Asia'},
            {'calendar_year': 2018, 'agency': 'UN', 'amount': 30, 'location_type': 'COU', 'country/territory': 'Pakistan', 'region': 'Africa'},
            {'calendar_year': 2018, 'agency': 'UN', 'amount': 20, 'location_type': 'REG', 'country/territory': 'Eastern Africa', 'region': 'Americas'},
        ])
        goals = pd.DataFrame([dict(calendar_year=2018, entity_code='UN', amount=60, sdg_goal='1')])
        entities = module.build_export(totals, geography, goals)['data'][0]['entities']
        rows = {row['label']: row for row in entities['UN Secretariat']['geography']}
        # Names and display regions as on Locations; source parents retained.
        self.assertEqual(rows['Türkiye']['key'], 'TUR')
        self.assertEqual(rows['Pakistan']['region'], 'Asia')
        self.assertEqual(rows['Pakistan']['sourceRegion'], 'Africa')
        self.assertEqual(rows['Eastern Africa']['region'], 'Africa')
        # 2018: the geographic UN code includes peacekeeping.
        self.assertEqual(entities['UN Secretariat']['geographyScope'],
                         {'label': 'UN Secretariat incl. peacekeeping', 'includes': ['Peacekeeping Operations']})
        self.assertEqual(entities['UN Secretariat']['geographyDifference'], 0)
        self.assertEqual(entities['Peacekeeping Operations']['geographyIncludedIn'], 'UN Secretariat')
        self.assertIsNone(entities['Peacekeeping Operations']['geographyDifference'])

    def test_all_source_years_reconcile_independently(self):
        sources = [pd.read_csv(ROOT / 'data/ceb/clean' / name) for name in (
            'expenses_sub_agency.csv', 'expenses_by_country_region_sub_agency.csv', 'expenses_sdgs.csv')]
        sources[1] = select_geographic_totals(sources[1])
        sources[2] = select_sdg_expenses(sources[2])
        result = module.build_export(*sources)
        self.assertEqual(result['meta']['years'], list(range(2012, 2026)))  # D4
        self.assertEqual(result['meta']['geographicAnomalyCount'], 0)
        for year in result['data']:
            for dimension, source in [('geography', sources[1]), ('goals', sources[2])]:
                expected = source[source.calendar_year == year['year']].amount.sum()
                actual = sum(sum(r['amount'] for r in e[dimension]) for e in year['entities'].values())
                self.assertAlmostEqual(actual, expected, places=3)
                for e in year['entities'].values():
                    if e[dimension + 'Difference'] is not None:
                        # A geography scope compares both organizations with their total.
                        scope = [year['entities'][name] for name in e.get('geographyScope', {}).get('includes', [])] if dimension == 'geography' else []
                        self.assertAlmostEqual(sum(r['amount'] for x in [e, *scope] for r in x[dimension]) + e[dimension + 'Difference'],
                                               sum(x['total'] for x in [e, *scope]), places=4)
        # DPO is the 2023 SDG alias of UN-DPO. UNRISD is a 2018 UN
        # sub-agency, not a separate organization in the spending backbone.
        self.assertNotIn('DPO', next(y for y in result['data'] if y['year'] == 2023)['entities'])
        # Same-year source establishes the parent in 2018; geographic source
        # aliases roll into it while retaining their original agency metadata.
        entities_2018 = next(y for y in result['data'] if y['year'] == 2018)['entities']
        self.assertNotIn('UNRISD', entities_2018)
        self.assertTrue(any('UNRISD' in row['sourceEntities'] for row in entities_2018['UN Secretariat']['geography']))
        # 2017 UNRISD has no control and no published parent: as a Secretariat
        # unit it reports through the UN Secretariat (Standard I), as in the
        # revenue and SDG views.
        entities_2017 = next(y for y in result['data'] if y['year'] == 2017)['entities']
        self.assertNotIn('UNRISD', entities_2017)
        self.assertTrue(any('UNRISD' in row['sourceEntities'] for row in entities_2017['UN Secretariat']['geography']))
        self.assertAlmostEqual(sum(g['amount'] for g in next(y for y in result['data'] if y['year'] == 2018)['entities']['UN Secretariat']['goals']), 2207230)
        # Source-only reporters may have no backbone control; retain them explicitly.
        self.assertTrue(all(e['geographyDifference'] is None for y in result['data'] for e in y['entities'].values() if e['total'] is None))
        self.assertTrue(all(r['label'] for y in result['data'] for e in y['entities'].values() for r in e['geography']))
        women = result['data'][-1]['entities']['UN Women']
        anomalies = [r for r in women['geography'] if r['note'] and 'classification is inconsistent' in r['note']]
        # The new source no longer reports these two records as subregions of Africa.
        self.assertEqual(anomalies, [])


if __name__ == '__main__':
    unittest.main()
