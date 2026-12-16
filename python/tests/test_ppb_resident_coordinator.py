"""Resident coordinator system XB in the expenditure views (owner decision B1).

The RC unit shows the special purpose trust fund plus locally mobilized
resources, less the regular-budget grant of the same year. The grant stays the
RC regular-budget value; Section 1, Part I and the whole add the net XB once.
"""
import json
import unittest
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / 'public' / 'data'
RC = 'section-1~resident-coordinator-system'
# Expenditure year -> (net RC XB, RB grant), USD.
EXPECTED = {
    2019: (136239900, 13571800), 2020: (178312500, 13571800),
    2021: (193098200, 13571800), 2022: (213239200, 13442500),
    2023: (200625700, 13442500), 2024: (208342400, 13442500),
    2025: (186446400, 66842300),
}


class ResidentCoordinatorTest(unittest.TestCase):
    def test_net_xb_is_cited_and_counted_once(self):
        for year, (net, grant) in EXPECTED.items():
            with self.subTest(year=year):
                data = json.loads((DATA / f'budget-ppb-expenditure-{year}.json').read_text())
                nodes = {n['id']: n for n in data['nodes']}
                unit = nodes[RC]
                self.assertEqual(unit['values'], {'regular_budget': grant, 'extrabudgetary': net})
                self.assertEqual(unit['amount'], grant + net)
                operands = [s['operand']['amount'] for s in unit['metricSources']['expenditure']['extrabudgetary']]
                self.assertEqual(sum(operands), net)
                self.assertIn(-grant, operands)
                section = nodes['section-1']
                units = [n for n in data['nodes'] if n['parentId'] == 'section-1']
                self.assertEqual(section['values']['extrabudgetary'],
                                 sum(n['values'].get('extrabudgetary', 0) for n in units))
                self.assertEqual(section['amount'], sum(section['values'].values()))

    def test_other_stages_have_no_rc_xb(self):
        for path in DATA.glob('budget-ppb-*.json'):
            if path.name.startswith('budget-ppb-expenditure-'):
                continue
            nodes = {n['id']: n for n in json.loads(path.read_text())['nodes']}
            if RC in nodes:
                self.assertNotIn('extrabudgetary', nodes[RC]['values'], path.name)


if __name__ == '__main__':
    unittest.main()
