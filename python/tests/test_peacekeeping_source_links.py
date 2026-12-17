"""2025/26 mission links: the issued circular, else the statement PDFs.

PK-04: a mission read from Umoja statements links to its first statement
PDF, not to the index page. PKO-06: once its circular is issued, a mission
links to the circular document that its symbol names.
"""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[2]
PRIOR_INDEX = "https://www.un.org/en/ga/contributions/prior.shtml"
CIRCULAR_URL = "https://documents.un.org/api/symbol/access?"


def load(year: int) -> dict:
    return json.loads((ROOT / f"public/data/peacekeeping-contributors-{year}.json").read_text())


class PeacekeepingSourceLinkTests(unittest.TestCase):
    def test_2025_missions_link_to_the_document_of_their_symbol(self):
        data = load(2025)
        by_code = {item["mission_code"]: item for item in data["meta"]["source_documents"]}
        for document in by_code.values():
            statements = [item["url"] for item in document.get("statement_documents", [])]
            if statements:
                # No circular issued yet: the statements carry the symbol.
                self.assertEqual(document["url"], statements[0], document["mission_code"])
                self.assertEqual(
                    {item["symbol"] for item in document["statement_documents"]},
                    {document["symbol"]},
                )
            else:
                self.assertTrue(document["url"].startswith(CIRCULAR_URL), document["url"])
                self.assertIn(document["symbol"].replace("/", "%2F"), document["url"])
        for contributor in data["contributors"]:
            for mission in contributor["missions"]:
                document = by_code[mission["code"]]
                self.assertNotEqual(mission["source_url"], PRIOR_INDEX)
                self.assertEqual(mission["source_symbol"], document["symbol"])
                self.assertEqual(mission["source_url"], document["url"])
                if document.get("statement_documents"):
                    self.assertTrue(mission["source_url"].endswith(".pdf"), mission["source_url"])
                    self.assertEqual(mission["source_url"], mission["source_statement_urls"][0])
                else:
                    self.assertNotIn("source_statement_urls", mission)

    def test_summary_net_is_the_printed_circular_total(self):
        """PKO-05: the field holds the circular's printed net in every cycle.

        The Member State net rows exceed it by the United States share of the
        staff assessment (the exporter checks the size of that share).
        Statement-only missions have no printed circular net.
        """
        for year in (2022, 2023, 2024, 2025):
            data = load(year)
            for document in data["meta"]["source_documents"]:
                printed = document["summary"]["net_before_us_tax_credit"]
                if document.get("statement_documents"):
                    self.assertIsNone(printed, (year, document["mission_code"]))
                    continue
                rows = sum(
                    mission["net_assessment"]
                    for contributor in data["contributors"]
                    for mission in contributor["missions"]
                    if mission["code"] == document["mission_code"]
                ) + sum(
                    item["net"]
                    for item in data["meta"]["verification"]["unitemized_in_source"]
                    if item["mission_code"] == document["mission_code"]
                )
                self.assertIsInstance(printed, int)
                self.assertGreater(rows, printed, (year, document["mission_code"]))


if __name__ == "__main__":
    unittest.main()
