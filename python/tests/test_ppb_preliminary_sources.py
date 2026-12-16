"""Section 1 of edition 2027 comes from a preliminary A/81/6 (Sect. 1); the files say so."""
import json
import unittest
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / 'public' / 'data'


class PreliminarySourceTest(unittest.TestCase):
    def test_edition_2027_section1_is_marked_preliminary(self):
        for name in ('proposed-2027', 'approved-2026', 'expenditure-2025'):
            with self.subTest(name=name):
                data = json.loads((DATA / f'budget-ppb-{name}.json').read_text())
                [entry] = data['meta']['preliminarySources']
                self.assertEqual(entry['symbol'], 'A/81/6 (Sect. 1)')
                self.assertEqual(entry['status'], 'preliminary')
                self.assertEqual(entry['sectionIds'], ['section-1'])
                section = next(n for n in data['nodes'] if n['id'] == 'section-1')
                self.assertIn('preliminary version of A/81/6 (Sect. 1)', section['note'])

    def test_no_other_file_claims_a_preliminary_source(self):
        for path in DATA.glob('budget-ppb-*.json'):
            if path.stem.endswith(('proposed-2027', 'approved-2026', 'expenditure-2025')):
                continue
            self.assertNotIn('preliminarySources', json.loads(path.read_text())['meta'], path.name)


if __name__ == '__main__':
    unittest.main()
