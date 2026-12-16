"""The 2020-edition files reconcile to Schedule 2 of A/74/6 (Introduction)."""
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTROLS = json.loads((ROOT / 'data' / 'ppb-2020-schedule2-controls.json').read_text())


class Edition2020Schedule2Test(unittest.TestCase):
    def test_published_plus_omitted_plus_incomplete_is_the_printed_total(self):
        for metric, year in CONTROLS['years'].items():
            with self.subTest(metric=metric):
                data = json.loads((ROOT / 'public' / 'data' / f'budget-ppb-{metric}-{year}.json').read_text())
                meta = data['meta']
                self.assertTrue(meta['partial'])
                nodes = {n['id']: n for n in data['nodes']}
                omitted = [o for o in meta['omitted'] if o['kind'] == 'section']
                printed = {code: x[metric] for code, x in CONTROLS['sections'].items()}
                for item in omitted:
                    self.assertEqual(item['printedAmount'], printed[item['code']])
                    self.assertEqual(item['values'], {})
                    self.assertTrue(item['reason'])
                    self.assertNotIn(f"section-{item['code']}", nodes)
                for item in meta['incompleteSections']:
                    node = nodes[item['id']]
                    self.assertEqual(item['publishedAmount'], node['values']['regular_budget'])
                    self.assertEqual(item['printedAmount'], printed[item['code']])
                    self.assertEqual(item['printedAmount'] - item['difference'], item['publishedAmount'])
                    self.assertEqual(node['controlDifference']['printedAmount'], item['printedAmount'])
                listed = {o['code'] for o in omitted} | {o['code'] for o in meta['incompleteSections']}
                for code, amount in printed.items():
                    if code not in listed:
                        self.assertEqual(nodes[f'section-{code}']['values']['regular_budget'], amount, code)
                omitted_amount = sum(o['printedAmount'] for o in omitted)
                partial_amount = sum(o['difference'] for o in meta['incompleteSections'])
                self.assertEqual(meta['total'] + omitted_amount + partial_amount, sum(printed.values()))
                self.assertLessEqual(abs(sum(printed.values()) - CONTROLS['whole'][metric]), 1000)
                self.assertEqual(meta['printedControl']['printedAmount'], CONTROLS['whole'][metric])

    def test_incomplete_sections_and_their_ancestors_are_never_complete(self):
        for metric, year in CONTROLS['years'].items():
            data = json.loads((ROOT / 'public' / 'data' / f'budget-ppb-{metric}-{year}.json').read_text())
            nodes = {n['id']: n for n in data['nodes']}
            starts = [item['id'] for item in data['meta']['incompleteSections']]
            starts += [o['parentId'] for o in data['meta']['omitted']
                       if o['kind'] == 'section' and o.get('printedAmount')]
            self.assertTrue(starts)
            for node_id in starts:
                while node_id:
                    self.assertNotEqual(nodes[node_id]['completeness'], 'complete', (metric, node_id))
                    node_id = nodes[node_id]['parentId']

    def test_section34_is_the_regular_budget_table(self):
        for metric, year in CONTROLS['years'].items():
            data = json.loads((ROOT / 'public' / 'data' / f'budget-ppb-{metric}-{year}.json').read_text())
            ids = {n['id']: n for n in data['nodes']}
            self.assertEqual(ids['section-34']['amount'], CONTROLS['sections']['34'][metric])
            self.assertNotIn('section-34~lower-level-allocation-not-itemized', ids)
            self.assertNotEqual(ids['section-3~lower-level-allocation-not-itemized']['label'],
                                'Lower-level allocation not itemized')


if __name__ == '__main__':
    unittest.main()
