"""Export OCHA's official downloadable CSVs, independently of MPTF and CEB.

Run with --fetch to refresh all sources, or without it to replay retained CSVs.
Financial coverage starts in 2019, when the Data Hub controls cover both CERF
and CBPF. Open calendar years are excluded. Details never determine totals.
"""
from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import io
import json
from pathlib import Path
import re
import urllib.request

from utils import canonical_country_name, clean_donor_name, member_state_name, normalize_entity

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data/ocha"
OUT = ROOT / "public/data"
BASE = "https://pfbi-webjob-contribution-prod-g7b3h4b9ftfahnbk.eastus2-01.azurewebsites.net/download/"
SOURCES = {
    "sector-allocations.csv": BASE + "loadAllocations/pfmb_allocations.csv",
    "project-details.csv": BASE + "loadAllocations/full_pfmb_allocations.csv",
    "contributions.csv": BASE + "loadContribution/pfmb_contributions.csv",
    "allocation-controls.csv": BASE + "loadAllocations/sectorSummarybyOrg.csv",
    "contribution-controls.csv": BASE + "loadContributionByCERFCBPFAll/contributionbycerfcbpfAll.csv",
}
# Explicit source-label equivalents, not fuzzy matching or a trust-fund crosswalk.
# Keep the old country funds distinct from newer regional country envelopes.
FUND_NAMES = {
    "CAR": "Central African Republic", "DRC": "Democratic Republic of the Congo",
    "oPt": "occupied Palestinian territory", "Republic of the Sudan": "Sudan",
    "Syrian Arab Republic": "Syria",
    "Syria Cross border": "Syria Cross-border",
    "Burkina Faso (RhPF-WCA)": "Burkina Faso", "Mali (RhPF-WCA)": "Mali",
    "Niger (RhPF-WCA)": "Niger", "Chad (RhPF-WCA)": "Chad (RhPF)",
    "Colombia (RhPF-LAC)": "Colombia (RhPF)", "Haiti (RhPF-LAC)": "Haiti (RhPF)",
}
CENT = Decimal("0.01")
PAKISTAN_SCOPE_NOTE = "OCHA labels 2025 allocations ‘Pakistan’ and contributions ‘Pakistan (AP-RHPF)’. They may refer to the same regional envelope; the source series remain separate. The 2025 allocations do not establish that the historical Pakistan fund resumed."


def money(value):
    if value is None or not str(value).strip():
        raise ValueError("Missing financial amount; cannot establish complete totals")
    amount = Decimal(str(value))
    if not amount.is_finite():
        raise ValueError("Non-finite financial amount")
    return amount


def read_csv(raw):
    rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    if not rows:
        raise ValueError("Empty OCHA download")
    return rows


def fund_identity(kind, name):
    if kind not in {"CERF", "CBPF"}:
        raise ValueError(f"Unknown fund type: {kind}")
    if kind == "CERF":
        return "cerf", "Central Emergency Response Fund (CERF)"
    name = FUND_NAMES.get(name.strip(), name.strip())
    if not name:
        raise ValueError("Missing fund name")
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return "cbpf-" + slug, name


def project_key(row):
    return row["FundType"], int(row["AllocationYear"]), row["ChfProjectCode"]


def total(rows, key):
    return sum((money(row[key]) for row in rows), Decimal(0))


def validate_year(year, sectors, contributions, allocation_controls, contribution_controls):
    checks = {}
    for kind, fund_id in [("CERF", "1"), ("CBPF", "2")]:
        s = [r for r in sectors if r["FundType"] == kind and int(r["AllocationYear"]) == year]
        c = [r for r in contributions if r["FundType"] == kind and int(r["FiscalYear"]) == year]
        a = [r for r in allocation_controls if r["FundId"] == fund_id and int(r["AllocationYear"]) == year]
        # 109 is the Data Hub's CERF fund identity (not a OneGMS fund-type ID).
        cc = [r for r in contribution_controls if int(r["FiscalYear"]) == year and (money(r["PooledFundId"]) == 109) == (kind == "CERF")]
        if not all([s, c, a, cc]):
            raise ValueError(f"Missing portfolio coverage: {year}/{kind}")
        allocated, control = total(s, "ClusterBudget"), total(a, "ClusterBudget")
        if abs(allocated - control) > CENT:
            raise ValueError(f"Allocation control mismatch: {year}/{kind}: {allocated} != {control}")
        checks[kind] = {"allocations": allocated, "allocationControl": control}
        for field in ["PaidAmt", "PledgeAmt"]:
            actual, expected = total(c, field), total(cc, field)
            # Hub chart contributions truncate every aggregated row to integer
            # dollars. Preserve CSV cents, allowing < $1 per control row only.
            if abs(actual - expected) > len(cc) + CENT:
                raise ValueError(f"Contribution control mismatch: {year}/{kind}/{field}")
            checks[kind][field] = {"csv": actual, "hub": expected, "roundingBound": len(cc)}
    return checks


def canonical_names(year):
    def names(filename):
        path = OUT / filename
        return set(json.loads(path.read_text())) if path.exists() else set()
    return names(f"donors-{year}.json"), names(f"entity-revenue-{year}.json")


def build_year(year, sectors, details, contributions, registry, donor_names, entity_names, aliases=None):
    aliases = aliases or {}
    # Reuse the portal's existing organization metadata, not a parallel registry.
    entities = json.loads((OUT / "entities.json").read_text())
    entity_labels = {r["entity_long"].replace("’", "'"): normalize_entity(r["entity"]) for r in entities}
    funds = {}
    def fund(kind, name):
        identity, label = fund_identity(kind, name)
        meta = {"id": identity, "name": label, "type": kind}
        if identity in {"cbpf-pakistan", "cbpf-pakistan-ap-rhpf"}:
            meta["scopeNote"] = PAKISTAN_SCOPE_NOTE
        if identity in registry and registry[identity] != meta:
            raise ValueError(f"Ambiguous fund identity: {identity}")
        registry[identity] = meta
        return funds.setdefault(identity, {"paid": None, "pledged": None, "allocations": None, "contributors": [], "organizations": [], "countries": [], "sectors": [], "projects": []})

    for row in contributions:
        if int(row["FiscalYear"]) != year:
            continue
        f = fund(row["FundType"], row["PooledFundName"])
        paid, pledged = money(row["PaidAmt"]), money(row["PledgeAmt"])
        for key, value in [("paid", paid), ("pledged", pledged)]:
            f[key] = (f[key] or Decimal(0)) + value
        name = row["DonorName"].strip() or "Not specified"
        # Reviewed OCHA aliases first, then the shared Member State map.
        canonical = clean_donor_name(aliases.get("contributors", {}).get(name) or member_state_name(name) or name)
        if (row["DonorType"] == "Member State" and member_state_name(canonical) is None
                and name not in aliases.get("reviewedNonMemberStateNames", [])):
            raise ValueError(f"OCHA 'Member State' contributor without a Member State name: {name!r}; "
                             "add an alias or list it in data/ocha/identity-aliases.json")
        f["contributors"].append({"name": name, "sourceType": row["DonorType"], "portalName": canonical if canonical in donor_names else None, "paid": paid, "pledged": pledged})

    # Details are optional enrichment. The sector CSV is authoritative for money.
    by_project = {}
    for row in details:
        if int(row["AllocationYear"]) != year:
            continue
        key = project_key(row)
        if key in by_project:
            raise ValueError(f"Duplicate project details: {key}")
        by_project[key] = row
    projects = {}
    for row in sectors:
        if int(row["AllocationYear"]) != year:
            continue
        key = project_key(row)
        f = fund(row["FundType"], row["PooledFundName"])
        value = money(row["ClusterBudget"])
        f["allocations"] = (f["allocations"] or Decimal(0)) + value
        f["sectors"].append({"name": row["Cluster"].strip() or "Not specified", "amount": value})
        # CERF country names identify destination countries, never separate CERF funds.
        if row["FundType"] == "CERF":
            f["countries"].append({"name": canonical_country_name(row["PooledFundName"]), "amount": value})
        item = projects.setdefault(key, {"fund": f, "amount": Decimal(0), "country": canonical_country_name(row["PooledFundName"])})
        if item["fund"] is not f:
            raise ValueError(f"Project reported against conflicting funds: {key}")
        # Identical-looking sector rows can be distinct source observations.
        # Do not deduplicate: all rows reconcile to the published Hub controls.
        item["amount"] += value
    for key, item in projects.items():
        f, value = item["fund"], item["amount"]
        detail = by_project.get(key, {})
        name = detail.get("OrganizationName", "").strip() or "Recipient not specified"
        canonical = normalize_entity(detail.get("AgencyShortName", "").strip())
        if canonical not in entity_names:
            canonical = normalize_entity(aliases.get("organizations", {}).get(name, entity_labels.get(name.replace("’", "'"), name)))
        f["organizations"].append({"name": name, "sourceType": detail.get("OrganizationType") or None, "portalName": canonical if detail.get("OrganizationType") == "UN Agency" and canonical in entity_names else None, "amount": value})
        budget = detail.get("Budget", "").strip()
        f["projects"].append({"code": key[2], "title": detail.get("ProjectTitle", "").strip() or None, "organization": name, "country": item["country"], "amount": value, "reportedProjectBudget": money(budget) if budget else None})
    for f in funds.values():
        for field, measures, dimensions in [
            ("contributors", ["paid", "pledged"], ["name", "sourceType", "portalName"]),
            ("organizations", ["amount"], ["name", "sourceType", "portalName"]),
            ("countries", ["amount"], ["name"]), ("sectors", ["amount"], ["name"]),
        ]:
            grouped = {}
            for row in f[field]:
                key = tuple(row.get(d) for d in dimensions)
                dest = grouped.setdefault(key, {**{d: row.get(d) for d in dimensions}, **{m: Decimal(0) for m in measures}})
                for m in measures:
                    dest[m] += row[m]
            f[field] = sorted(grouped.values(), key=lambda r: (-r[measures[0]], r["name"]))
        f["projects"].sort(key=lambda r: (-r["amount"], r["code"]))
    return {"year": year, "funds": dict(sorted(funds.items())), "totals": {metric: sum((f[metric] for f in funds.values() if f[metric] is not None), Decimal(0)) for metric in ["paid", "pledged", "allocations"]}}


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), default=lambda x: float(x) if isinstance(x, Decimal) else str(x)) + "\n"


def export(raw, manifest, last_year):
    rows = {name: read_csv(body) for name, body in raw.items()}
    registry, annual, payloads, controls = {}, [], {}, {}
    aliases = json.loads((DATA / "identity-aliases.json").read_text())
    # Closed years only; every exposed year must pass both portfolios' controls.
    for year in range(2019, last_year + 1):
        controls[str(year)] = validate_year(year, rows["sector-allocations.csv"], rows["contributions.csv"], rows["allocation-controls.csv"], rows["contribution-controls.csv"])
        donors, entities = canonical_names(year)
        value = build_year(year, rows["sector-allocations.csv"], rows["project-details.csv"], rows["contributions.csv"], registry, donors, entities, aliases)
        value["snapshotAt"] = max(s["retrievedAt"] for s in manifest["sources"])
        payloads[f"ocha-funds-{year}.json"] = encode(value)
        annual.append({**value, "funds": {key: {m: f[m] for m in ["paid", "pledged", "allocations"]} for key, f in value["funds"].items()}})
    payloads["ocha-funds.json"] = encode({"meta": {"years": [v["year"] for v in annual], "snapshotAt": max(s["retrievedAt"] for s in manifest["sources"]), "source": "https://pfdata.unocha.org/"}, "funds": dict(sorted(registry.items())), "annual": annual})
    return payloads, controls


def fetch_source(item):
    name, url = item
    request = urllib.request.Request(url, headers={"User-Agent": "UN-Transparency-Portal/1.0"})
    raw = urllib.request.urlopen(request, timeout=120).read()
    read_csv(raw)
    return name, raw, {"file": name, "url": url, "retrievedAt": datetime.now(timezone.utc).isoformat(), "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fetch", action="store_true")
    parser.add_argument("--through", type=int, help="last closed year (default: the year before the snapshot)")
    args = parser.parse_args()
    if args.fetch:
        with ThreadPoolExecutor(max_workers=5) as pool:
            fetched = list(pool.map(fetch_source, SOURCES.items()))
        raw = {name: body for name, body, _ in fetched}
        manifest = {"publisher": "OCHA Pooled Funds Data Hub", "landingPage": "https://pfdata.unocha.org/", "downloadLinksSource": "https://pfdata.unocha.org/assets/js/buttons.js", "sources": [record for _, _, record in fetched]}
    else:
        manifest = json.loads((DATA / "source-manifest.json").read_text())
        raw = {s["file"]: (DATA / "raw" / s["file"]).read_bytes() for s in manifest["sources"]}
        for source in manifest["sources"]:
            if hashlib.sha256(raw[source["file"]]).hexdigest() != source["sha256"]:
                raise ValueError(f"Source hash mismatch: {source['file']}")
    # A year is closed relative to the snapshot date, not the run date: a
    # rebuild in January must not treat last year's open snapshot as closed.
    snapshot_year = min(datetime.fromisoformat(source["retrievedAt"]).year for source in manifest["sources"])
    through = args.through if args.through is not None else snapshot_year - 1
    if not 2019 <= through < snapshot_year:
        parser.error(f"Coverage must end in a year closed before the {snapshot_year} snapshot, from 2019 onwards")
    # Validate everything before replacing either canonical evidence or exports.
    payloads, controls = export(raw, manifest, through)
    if args.fetch:
        (DATA / "raw").mkdir(parents=True, exist_ok=True)
        for name, body in raw.items():
            (DATA / "raw" / name).write_bytes(body)
        (DATA / "source-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (DATA / "validation.json").write_text(encode(controls))
    for name, body in payloads.items():
        (OUT / name).write_text(body)
    retained = set(payloads)
    for old in OUT.glob("ocha-funds-*.json"):
        if old.name not in retained:
            old.unlink()
    print(f"OCHA: exported 2019–{through}; both portfolios reconciled for every year")


if __name__ == "__main__":
    main()
