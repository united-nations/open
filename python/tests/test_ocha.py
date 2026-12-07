"""Financial completeness and enrichment boundaries for the OCHA public CSVs."""
import importlib.util
import json
from pathlib import Path
import sys
import unittest
from decimal import Decimal

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "python"))
spec = importlib.util.spec_from_file_location("ocha", ROOT / "python/33-export_ocha.py")
ocha = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ocha)


def sector(**changes):
    return {"FundType": "CERF", "AllocationYear": "2024", "ChfProjectCode": "24-test", "PooledFundName": "Afghanistan", "ClusterBudget": "100.25", "Cluster": "Health", **changes}


def contribution(**changes):
    return {"FundType": "CERF", "FiscalYear": "2024", "PooledFundName": "CERF", "PaidAmt": "80.25", "PledgeAmt": "-0.01", "DonorName": "Norway", "DonorType": "Member State", **changes}


class OchaTests(unittest.TestCase):
    def test_missing_details_do_not_reduce_totals_or_invent_recipient(self):
        result = ocha.build_year(2024, [sector()], [], [contribution()], {}, {"Norway"}, {"UNDP"})
        fund = result["funds"]["cerf"]
        self.assertEqual(fund["allocations"], Decimal("100.25"))
        self.assertEqual(fund["organizations"][0]["name"], "Recipient not specified")
        self.assertIsNone(fund["organizations"][0]["portalName"])
        self.assertEqual(fund["pledged"], Decimal("-0.01"))

    def test_project_budget_does_not_override_allocation(self):
        detail = {**sector(), "Budget": "900", "OrganizationName": "United Nations Development Programme", "OrganizationType": "UN Agency", "AgencyShortName": "UNDP", "ProjectTitle": "Test project"}
        result = ocha.build_year(2024, [sector(), sector()], [detail], [], {}, set(), {"UNDP"})
        fund = result["funds"]["cerf"]
        self.assertEqual(fund["allocations"], Decimal("200.50"))
        self.assertEqual(fund["organizations"][0]["amount"], fund["allocations"])
        self.assertEqual(fund["projects"][0]["amount"], fund["allocations"])
        self.assertEqual(fund["projects"][0]["reportedProjectBudget"], Decimal("900"))
        self.assertIsNone(fund["paid"])
        self.assertEqual(fund["organizations"][0]["portalName"], "UNDP")

    def test_cerf_countries_are_one_fund(self):
        result = ocha.build_year(2024, [sector(), sector(PooledFundName="Sudan", ChfProjectCode="24-other")], [], [], {}, set(), set())
        self.assertEqual(list(result["funds"]), ["cerf"])
        self.assertEqual(len(result["funds"]["cerf"]["countries"]), 2)

    def test_optional_project_budget_can_be_missing(self):
        detail = {**sector(), "Budget": " ", "OrganizationName": "World Food Programme", "OrganizationType": "UN Agency"}
        result = ocha.build_year(2024, [sector()], [detail], [], {}, set(), {"WFP"})
        self.assertIsNone(result["funds"]["cerf"]["projects"][0]["reportedProjectBudget"])
        self.assertEqual(result["funds"]["cerf"]["allocations"], Decimal("100.25"))

    def test_old_country_and_new_regional_funds_stay_distinct(self):
        self.assertNotEqual(ocha.fund_identity("CBPF", "Haiti"), ocha.fund_identity("CBPF", "Haiti (RhPF)"))
        self.assertEqual(ocha.fund_identity("CBPF", "Haiti (RhPF)"), ocha.fund_identity("CBPF", "Haiti (RhPF-LAC)"))
        self.assertNotEqual(ocha.fund_identity("CBPF", "Pakistan"), ocha.fund_identity("CBPF", "Pakistan (AP-RHPF)"))

    def test_pakistan_reporting_ambiguity_is_disclosed_without_moving_money(self):
        registry = {}
        result = ocha.build_year(2025, [sector(FundType="CBPF", AllocationYear="2025", PooledFundName="Pakistan")], [], [contribution(FundType="CBPF", FiscalYear="2025", PooledFundName="Pakistan (AP-RHPF)")], registry, set(), set())
        self.assertEqual(len(result["funds"]), 2)
        self.assertEqual(result["funds"]["cbpf-pakistan"]["allocations"], Decimal("100.25"))
        self.assertIsNone(result["funds"]["cbpf-pakistan"]["paid"])
        self.assertIn("2025", registry["cbpf-pakistan"]["scopeNote"])

    def test_generic_recipient_cannot_link_to_un_organization(self):
        detail = {**sector(), "Budget": "100.25", "OrganizationName": "UN Agency", "OrganizationType": "UN Agency", "AgencyShortName": " "}
        result = ocha.build_year(2024, [sector()], [detail], [], {}, set(), {"UNDP"})
        self.assertIsNone(result["funds"]["cerf"]["organizations"][0]["portalName"])

    def test_reviewed_ilo_alias_links_same_year_organization(self):
        aliases = json.loads((ocha.DATA / "identity-aliases.json").read_text())
        detail = {**sector(), "Budget": "100.25", "OrganizationName": "International Labour Organization", "OrganizationType": "UN Agency", "AgencyShortName": " "}
        result = ocha.build_year(2024, [sector()], [detail], [], {}, set(), {"ILO"}, aliases)
        self.assertEqual(result["funds"]["cerf"]["organizations"][0]["portalName"], "ILO")
        result = ocha.build_year(2024, [sector()], [detail], [], {}, set(), set(), aliases)
        self.assertIsNone(result["funds"]["cerf"]["organizations"][0]["portalName"])

    def test_duplicate_project_details_fail(self):
        detail = {**sector(), "Budget": "100"}
        with self.assertRaisesRegex(ValueError, "Duplicate project"):
            ocha.build_year(2024, [sector()], [detail, detail], [], {}, set(), set())

    def test_missing_financial_amount_is_not_zero(self):
        for value in [None, "", " ", "NaN", "Infinity"]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                ocha.money(value)

    def test_retained_sources_and_all_published_years_reconcile(self):
        manifest = json.loads((ocha.DATA / "source-manifest.json").read_text())
        raw = {s["file"]: (ocha.DATA / "raw" / s["file"]).read_bytes() for s in manifest["sources"]}
        for s in manifest["sources"]:
            self.assertEqual(ocha.hashlib.sha256(raw[s["file"]]).hexdigest(), s["sha256"])
        payloads, checks = ocha.export(raw, manifest, 2025)
        self.assertEqual(set(checks), {str(y) for y in range(2019, 2026)})
        for year in range(2019, 2026):
            filename = f"ocha-funds-{year}.json"
            self.assertEqual(payloads[filename], (ocha.OUT / filename).read_text())
            value = json.loads(payloads[filename], parse_float=Decimal)
            for fund in value["funds"].values():
                for dimension in ["organizations", "sectors", "projects"]:
                    if fund["allocations"] is not None:
                        self.assertLessEqual(abs(sum(r["amount"] for r in fund[dimension]) - fund["allocations"]), Decimal("0.01"))
                if fund["paid"] is not None:
                    self.assertLessEqual(abs(sum(r["paid"] for r in fund["contributors"]) - fund["paid"]), Decimal("0.01"))
            self.assertNotIn("ocha-funds-2026.json", payloads)
        rows = {name: ocha.read_csv(body) for name, body in raw.items()}
        missing = [r for r in rows["sector-allocations.csv"] if not (r["FundType"] == "CERF" and r["AllocationYear"] == "2024")]
        with self.assertRaisesRegex(ValueError, "Missing portfolio coverage"):
            ocha.validate_year(2024, missing, rows["contributions.csv"], rows["allocation-controls.csv"], rows["contribution-controls.csv"])
        changed = [dict(row) for row in rows["sector-allocations.csv"]]
        changed_row = next(row for row in changed if row["FundType"] == "CERF" and row["AllocationYear"] == "2024")
        changed_row["ClusterBudget"] = str(ocha.money(changed_row["ClusterBudget"]) + 1000)
        with self.assertRaisesRegex(ValueError, "Allocation control mismatch"):
            ocha.validate_year(2024, changed, rows["contributions.csv"], rows["allocation-controls.csv"], rows["contribution-controls.csv"])
        changed = [dict(row) for row in rows["contributions.csv"]]
        changed_row = next(row for row in changed if row["FundType"] == "CERF" and row["FiscalYear"] == "2024")
        changed_row["PaidAmt"] = str(ocha.money(changed_row["PaidAmt"]) - 1000)
        with self.assertRaisesRegex(ValueError, "Contribution control mismatch"):
            ocha.validate_year(2024, rows["sector-allocations.csv"], changed, rows["allocation-controls.csv"], rows["contribution-controls.csv"])


if __name__ == "__main__":
    unittest.main()
