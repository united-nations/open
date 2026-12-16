"""No PPB file cites a preliminary source document.

financial-data-v1.11 replaces the preliminary A/81/6 (Sect. 1) and Sect. 3
Add.1-4 of edition 2027 with the final documents. The exporter still notes a
section (meta.preliminarySources) when the release marks a document as
preliminary; with this release it must emit nothing.
"""
import json
import unittest
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / 'public' / 'data'


class PreliminarySourceTest(unittest.TestCase):
    def test_no_file_claims_a_preliminary_source(self):
        paths = sorted(DATA.glob('budget-ppb-*.json'))
        self.assertTrue(paths)
        for path in paths:
            with self.subTest(name=path.name):
                text = path.read_text()
                self.assertNotIn('preliminarySources', json.loads(text)['meta'])
                self.assertNotIn(' PRELIMINARY', text)


if __name__ == '__main__':
    unittest.main()
