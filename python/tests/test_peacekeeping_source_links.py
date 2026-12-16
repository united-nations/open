"""PK-04: 2025/26 mission links go to the statement PDFs, not the index page."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
INDEX = "https://www.un.org/en/ga/contributions/prior.shtml"


class PeacekeepingSourceLinkTests(unittest.TestCase):
    def test_2025_missions_link_to_their_first_statement(self):
        data = json.loads((ROOT / "public/data/peacekeeping-contributors-2025.json").read_text())
        self.assertEqual(data["meta"]["source_page"], INDEX)
        for document in data["meta"]["source_documents"]:
            statements = [item["url"] for item in document["statement_documents"]]
            self.assertEqual(document["url"], statements[0], document["mission_code"])
        for contributor in data["contributors"]:
            for mission in contributor["missions"]:
                self.assertNotEqual(mission["source_url"], INDEX)
                self.assertTrue(mission["source_url"].endswith(".pdf"), mission["source_url"])
                self.assertEqual(mission["source_url"], mission["source_statement_urls"][0])


if __name__ == "__main__":
    unittest.main()
