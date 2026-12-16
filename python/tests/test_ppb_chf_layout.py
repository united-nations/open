"""Printed CHF evidence, consistent USD conversions, and main-view year policy."""
from decimal import Decimal, ROUND_HALF_UP
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'python'))
from fetch_un_chf_rates import annual_usd_per_chf

def read(path): return json.loads((ROOT / path).read_text())

class CHFCoverageTest(unittest.TestCase):
    def test_main_ranges_start_with_the_2021_edition(self):
        # The 2020 edition (A/74/6) is not exported: the release leaves out
        # sections 6, 13 and 29A-C.
        manifest = read('public/data/manifest.json')
        for key, stage, start, stop in [('budgetPpb','expenditure',2019,2025), ('budgetPpbApproved','approved',2020,2026), ('budgetPpbProposed','proposed',2021,2027)]:
            self.assertEqual(manifest[key]['years'],list(range(start,stop+1)))
            self.assertEqual(manifest[key]['default'],stop)
            self.assertNotIn('earlierPartialYears',manifest[key])
            self.assertFalse((ROOT/'public/data'/f'budget-ppb-{stage}-{start-1}.json').exists())

    def test_operational_rate_inverse_and_leap_year_weighting(self):
        rows=[{'effectiveDate':'2019-12-01','chfPerUsd':'1'},
              {'effectiveDate':'2020-07-01','chfPerUsd':'2'},
              {'effectiveDate':'2021-01-01','chfPerUsd':'3'}]
        self.assertAlmostEqual(Decimal(annual_usd_per_chf(rows,2020)),(Decimal(182)+Decimal(184)/2)/366)
        with self.assertRaises(ValueError): annual_usd_per_chf(rows,2021)

    def test_every_chf_control_is_original_and_converted_once_for_all_values(self):
        controls = read('data/ppb-chf-source-controls.json')
        rates = read('data/itc-chf-expenditure-rates.json')
        # Owner decision B3: the rate that each ITC budget document applies to
        # the same year's expenditure (UN share in CHF / its USD equivalent).
        reviewed = ['0.9952', '0.9379', '0.9135', '0.9532', '0.8984', '0.8758', '0.8322']
        for control in controls:
            year=control['expenditureYear']
            data=read(f'public/data/budget-ppb-expenditure-{year}.json')
            node=next(n for n in data['nodes'] if n['tier']=='budget_unit' and n.get('entity',{}).get('acronym')=='ITC')
            chf=node['chf']
            self.assertEqual(chf['amount'],control['amountChf'])
            self.assertEqual(chf['sourceCell'],control['sourceCell'])
            self.assertEqual(chf['source']['pdfPage'],control['pdfPage'])
            rate=rates['ratesByExpenditureYear'][str(year)]
            self.assertEqual(rate['rule'],'budget_document_expenditure_year')
            self.assertEqual(rate['chfPerUsd'],reviewed[year-2019])
            printed=(Decimal(rate['printedChf'])/Decimal(rate['printedUsd'])).quantize(Decimal('0.0001'), rounding=ROUND_HALF_UP)
            self.assertEqual(str(printed),rate['chfPerUsd'])
            self.assertEqual(chf['rateYear'],year)
            self.assertEqual(chf['rateRule'],'budget_document_expenditure_year')
            self.assertEqual(chf['chfPerUsd'],rate['chfPerUsd'])
            self.assertEqual(chf['rateSource']['symbol'],rate['symbol'])
            self.assertEqual(chf['rateSource']['pdfPage'],rate['pdfPage'])
            expected=(Decimal(chf['amount'])/Decimal(rate['chfPerUsd'])).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
            self.assertEqual(Decimal(str(chf['usdEquivalent'])),expected)
            self.assertEqual(node['values']['extrabudgetary'],float(expected))
            self.assertAlmostEqual(node['amount'],node['publishedUsdAmount']+float(expected))
            for ancestor in [n for n in data['nodes'] if n.get('chf')]:
                self.assertEqual(ancestor['chf'],chf)
                self.assertAlmostEqual(ancestor['amount'],ancestor['publishedUsdAmount']+float(expected),places=4)
                self.assertEqual(ancestor['amount'],ancestor['metricAmounts']['expenditure'])
                self.assertEqual(ancestor['values'],ancestor['metricValues']['expenditure'])
            root=next(n for n in data['nodes'] if n['parentId'] is None)
            self.assertEqual(root['chf'],chf)
            self.assertAlmostEqual(data['meta']['total']-data['meta']['publishedUsdTotal'],float(expected),places=4)
            self.assertEqual(data['meta']['publishedChfTotal'],chf['amount'])
            # Budget views continue to use the UN grant in USD; no full ITC
            # regular budget (including WTO's share) is imported from CHF tables.
            for metric,offset in [('approved',1),('proposed',2)]:
                budget=read(f'public/data/budget-ppb-{metric}-{year+offset}.json')
                self.assertTrue(all('chf' not in n for n in budget['nodes']))
                self.assertEqual(budget['meta']['fundingSources'],['regular_budget'])

    def test_2025_uses_current_operands_in_correct_direction(self):
        data=read('public/data/budget-ppb-expenditure-2025.json')
        root=next(n for n in data['nodes'] if n['parentId'] is None)
        self.assertEqual(root['chf']['usdEquivalent'],131470920.45)
        # Includes the net resident coordinator system XB of 186,446,400.
        self.assertEqual(root['values']['extrabudgetary'],8530401820.45)
        self.assertEqual(data['meta']['total'],12402988520.45)


class ITCRateRuleTest(unittest.TestCase):
    """Owner decision B3: one ITC rate per expenditure year on every page."""

    def test_overview_rows_use_the_reviewed_rate(self):
        import reconcile_arwo_chf_rates as reconcile
        rows = {r['expenditureYear']: r for r in reconcile.check()}
        rates = read('data/itc-chf-expenditure-rates.json')['ratesByExpenditureYear']
        for year in range(2021, 2026):
            self.assertEqual(rows[year]['chfPerUsd'], rates[str(year)]['chfPerUsd'])
            ppb = read(f'public/data/budget-ppb-expenditure-{year}.json')
            chf = next(n for n in ppb['nodes'] if n.get('chf'))['chf']
            self.assertEqual(chf['chfPerUsd'], rates[str(year)]['chfPerUsd'])
            # Overview rows are whole dollars; the PPB keeps cents.
            self.assertLess(abs(Decimal(rows[year]['sourceUsd']) - Decimal(str(chf['usdEquivalent']))), 1)

    def test_a_row_with_the_following_years_budget_rate_fails(self):
        import reconcile_arwo_chf_rates as reconcile
        from unittest import mock
        stale = [{'expenditureYear': 2025, 'status': 'division_matches_within_source_rounding',
                  'chfPerUsd': '0.7737', 'reviewedChfPerUsd': '0.8322'}]
        with mock.patch.object(reconcile, 'reconcile', return_value=stale):
            with self.assertRaises(ValueError):
                reconcile.check()

    def test_fallback_rule_uses_the_following_years_budget_rate(self):
        import ppb_chf_layout
        from unittest import mock
        table = read('data/itc-chf-expenditure-rates.json')
        table['ratesByExpenditureYear']['2025'] = {'rule': 'following_year_budget_rate'}
        with mock.patch.object(ppb_chf_layout.json, 'loads',
                               side_effect=[table, read('data/un-chf-budget-rates.json')]):
            record = ppb_chf_layout.itc_rate(2025)
        self.assertEqual((record['chfPerUsd'], record['rateYear']), ('0.7737', 2026))
