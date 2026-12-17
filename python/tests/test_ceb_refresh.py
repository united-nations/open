"""CEB release hazards: incomplete attribution, overlapping totals and coverage."""
import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import pandas as pd

# Fixtures have no rows withheld by a reviewed correction (step 02).
NO_WITHHELD = pd.DataFrame(columns=["file", "source_row", "correction_id"])

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'python'))
from ceb_data import normalize_frame, revenue_controls, resolve_reporting_entities, select_geographic_totals, select_sdg_expenses

spec = importlib.util.spec_from_file_location('revenue_refresh', ROOT / 'python/03-fuse_ceb_revenue.py')
revenue = importlib.util.module_from_spec(spec)
spec.loader.exec_module(revenue)
spec = importlib.util.spec_from_file_location('ceb_refresh_source', ROOT / 'python/02-fetch_ceb_data.py')
source = importlib.util.module_from_spec(spec)
spec.loader.exec_module(source)


class CebRefreshTests(unittest.TestCase):
    def test_source_comparison_keeps_unknown_secondary_amounts_unknown(self):
        main = pd.DataFrame({
            'calendar_year': [2025, 2025], 'agency': ['UNDP', 'WHO'],
            'rev_type': ['Revenue from other activities'] * 2, 'amount': [100.0, 90.0],
        })
        detail = main.copy()
        detail['amount'] = [None, 80.0]
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            raw = base / 'raw'
            clean = base / 'clean'
            raw.mkdir()
            clean.mkdir()
            for filename in source.ceb_files:
                frame = main if filename == 'revenue.csv' else detail if filename == 'revenue_sub_agency.csv' else main.assign(amount=0.0)
                frame.to_csv(raw / filename, index=False)
            register = base / 'ceb-source.json'
            corrections = base / 'corrections.json'
            corrections.write_text('{"corrections": []}')
            with patch.object(source, 'CORRECTIONS', corrections), patch.object(source, 'raw', raw), patch.object(source, 'clean', clean), \
                    patch.object(source, 'FIRST_YEARS', dict.fromkeys(source.ceb_files, 2025)), \
                    patch.object(source, 'Path', return_value=register):
                source.clean_and_validate(raw)
            provenance = json.loads(register.read_text())
            controls = revenue_controls(pd.read_csv(clean / 'revenue.csv')).set_index('agency')
        self.assertEqual(provenance['revenuePresentationDifferences'], [
            {'year': 2025, 'entity': 'WHO', 'instrument': 'Revenue from other activities', 'difference': 10.0},
        ])
        missing = next(item for item in provenance['files'] if item['file'] == 'revenue_sub_agency.csv')['missingAmounts']
        self.assertEqual(len(missing), 1)
        self.assertEqual(controls.loc['UNDP', 'amount'], 100)
        self.assertEqual(controls.loc['WHO', 'amount'], 90)

    def test_blank_stays_unknown_and_infinity_fails(self):
        frame = normalize_frame(pd.DataFrame({'Calendar Year': [2025], 'USD Amount': [None]}))
        self.assertTrue(frame.amount.isna().all())
        with self.assertRaises(ValueError):
            normalize_frame(pd.DataFrame({'calendar_year': [2025], 'amount': [float('inf')]}))

    def test_missing_donor_uses_unattributed_remainder_with_original_instrument(self):
        controls = pd.DataFrame([dict(calendar_year=2025, agency='UNDP', rev_type='R03E', amount=100)])
        gov = pd.DataFrame([
            dict(calendar_year=2025, entity='UNDP', government_donor='Austria', rev_type='R03E', amount=None),
            dict(calendar_year=2025, entity='UNDP', government_donor='Germany', rev_type='R03E', amount=70),
        ])
        nongov = pd.DataFrame(columns=['calendar_year', 'entity', 'donor', 'contrib_type', 'rev_type', 'amount'])
        ct = pd.DataFrame(columns=['calendar_year', 'entity', 'contrib_type', 'rev_type', 'amount'])
        breakdown = pd.DataFrame(columns=['calendar_year', 'entity', 'sub_entity'])
        expenses = pd.DataFrame(columns=['calendar_year', 'agency', 'sub_agency'])
        sources = {'revenue.csv': controls,
                   'revenue_government_donors.csv': gov, 'revenue_non_gov_donors.csv': nongov,
                   'revenue_contrib_type.csv': ct,
                   'revenue_by_financing_instruments_and_government_contributors.csv': breakdown,
                   'expenses_sub_agency.csv': expenses}
        with patch.object(revenue, 'load', side_effect=lambda name: sources.get(name, NO_WITHHELD).copy()), patch.object(pd.DataFrame, 'to_csv'):
            result = revenue.fuse_revenue()
        self.assertNotIn('Austria', set(result.donor_name))
        residual = result[result.donor_name == 'Unattributed'].iloc[0]
        self.assertEqual(residual.amount, 30)
        self.assertEqual(residual.rev_type, 'R03')
        self.assertEqual(result.amount.sum(), 100)
        self.assertTrue(result.amount.notna().all())
        # A signed discrepancy must not be clipped or reassigned to Other financing.
        gov.loc[1, 'amount'] = 120
        with patch.object(revenue, 'load', side_effect=lambda name: sources.get(name, NO_WITHHELD).copy()), patch.object(pd.DataFrame, 'to_csv'):
            result = revenue.fuse_revenue()
        self.assertEqual(result.loc[result.donor_name == 'Unattributed', 'amount'].iloc[0], -20)

    def test_revenue_controls_use_main_file_amounts_without_imputing_blanks(self):
        summary = pd.DataFrame([
            dict(calendar_year=2024, agency='UNRWA', rev_type='R03E', amount=None),
            dict(calendar_year=2024, agency='UNRWA', rev_type='R03E', amount=70),
            dict(calendar_year=2024, agency='UNRWA', rev_type='R02A', amount=20),
        ])
        controls = revenue_controls(summary).set_index('rev_type')
        self.assertEqual(controls.loc['R03E', 'amount'], 70)
        self.assertEqual(controls.loc['R02A', 'amount'], 20)
        self.assertTrue(pd.isna(summary.amount.iloc[0]))
        with self.assertRaises(ValueError):
            revenue_controls(summary.iloc[:1])

    def test_total_plus_component_geography_is_not_double_counted(self):
        frame = pd.DataFrame([dict(calendar_year=2025, expenses_type=t, amount=a) for t,a in
                              [('E06',100),('E06A',30),('E06B',50),('E06C',20)]])
        self.assertEqual(select_geographic_totals(frame).amount.sum(), 100)
        for invalid in [None, 'E99']:
            frame.loc[0, 'expenses_type'] = invalid
            with self.assertRaises(ValueError):
                select_geographic_totals(frame)

    def test_sdg_includes_accrual_and_budgetary_expenditure_with_source_codes(self):
        frame = pd.DataFrame({'calendar_year': [2024,2024,2024], 'type_of_financial_information': ['EXP','BUD','BUG'], 'amount': [50,100,-10]})
        actuals = select_sdg_expenses(frame)
        self.assertEqual(actuals.amount.sum(),140)
        pd.testing.assert_frame_equal(actuals, frame)
        self.assertNotIn(2025,set(actuals.calendar_year))
        for code, amount in [('BUD', None), ('BUG', None), ('UNKNOWN', 10)]:
            invalid = pd.DataFrame({'type_of_financial_information': [code], 'amount': [amount]})
            with self.assertRaises(ValueError):
                select_sdg_expenses(invalid)

    def test_parent_resolution_keeps_standalone_reporting_and_rejects_unknowns(self):
        controls = pd.DataFrame({'calendar_year': [2024,2024], 'agency': ['UN', 'UNRISD']})
        frame = pd.DataFrame({'calendar_year': [2024,2024], 'entity': ['UN-Tech Bank','UNRISD']})
        result = resolve_reporting_entities(frame,'entity',controls,[])
        self.assertEqual(list(result.entity),['UN Secretariat','UNRISD'])
        frame.loc[0,'entity']='Unknown agency'
        with self.assertRaises(ValueError):
            resolve_reporting_entities(frame,'entity',controls,[])

    def test_published_2025_controls_and_dataset_availability(self):
        def read(name):
            return json.loads((ROOT/'public/data'/name).read_text())
        manifest = read('manifest.json')
        for key in ['donors','entityRevenue','entitySpending','geographicExpenses','countryExpenses']:
            self.assertEqual(manifest[key]['default'],2025)
        self.assertEqual(manifest['sdgExpenses']['max'],2025)
        self.assertTrue((ROOT/'public/data/sdg-expenses-2025.json').exists())
        entities = read('entity-revenue-2025.json')
        # CEB added ITC 2025 on 20 November 2026; the non-reporting flag clears.
        self.assertAlmostEqual(entities['ITC']['total'],205162560.0,places=2)
        self.assertEqual(read('ceb-source.json')['nonReporting'],{})
        self.assertAlmostEqual(sum(e['total'] for e in entities.values()),63176145477.32867,places=2)
        self.assertAlmostEqual(sum(e['amount'] for e in read('entity-spending-2025.json')),64580424634.987045,places=2)
        self.assertAlmostEqual(sum(e['total'] for e in read('geographic-expenses-2025.json')),64580424639.12447,places=2)
        # CEB prints the government Miscellaneous aggregate as MISC in 2025.
        self.assertNotIn('MISC', read('donors-2025.json'))
        self.assertEqual(read('donors-2025.json')['Miscellaneous']['record_kind'], 'reported_aggregate')
        self.assertFalse(read('donors-2025.json')['Miscellaneous']['is_other'])
        # Austria/UNDP is blank in both government-detail presentations.
        self.assertEqual(sum(len(f['missingAmounts']) for f in read('ceb-source.json')['files']),5)
        # Raw source unknowns remain unknown, rather than ad hoc zero replacements;
        # the reviewed withheld local-currency rows are unknown too.
        withheld = sum(item['rows'] for item in read('ceb-source.json')['reviewedCorrections']
                       if item['action'] in {'withhold_detail', 'withhold_row', 'set_amount_rows'})
        self.assertEqual(withheld, 34)
        self.assertEqual(pd.read_csv(ROOT/'data/ceb/clean/revenue_government_donors.csv').amount.isna().sum(),1 + withheld)


if __name__ == '__main__':
    unittest.main()
