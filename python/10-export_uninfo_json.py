"""Export UNINFO Cooperation Framework data to JSON for frontend."""
import json
import re
from pathlib import Path
from collections import defaultdict
import country_converter as coco
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from utils import UN_COUNTRY_NAMES_BY_ISO3, canonical_country_name  # noqa: E402

RAW = Path("data/uninfo/raw")
OUT = Path("public/data")
COUNTRIES_DIR = OUT / "uninfo-countries"
cc = coco.CountryConverter()
UNCLASSIFIED_SDG = "unclassified"
UNCLASSIFIED_SDG_LABEL = "Not classified by SDG"

def get_iso3(country: str) -> str | None:
    result = cc.convert(country, to="ISO3", not_found=None)
    return result[0] if isinstance(result, list) else result

METRIC_NAMES = {"required": "Total Required Resources", "available": "Total Available Resources",
                "spent": "Total Expenditure"}


def extract_metrics(item: dict) -> dict:
    """Reported metrics; a metric the source omits is listed in notReported.

    The numeric fields keep their shape (0 when not reported) so sums stay
    defined, but a reader must not show 0 for a metric in notReported:
    missing is unknown, not zero (review C-12).
    """
    metrics = {m["metricName"]: m["total"] for m in item.get("metrics", [])}
    result = {key: round(metrics.get(name) or 0, 2) for key, name in METRIC_NAMES.items()}
    missing = [key for key, name in METRIC_NAMES.items() if metrics.get(name) is None]
    if missing:
        result["notReported"] = missing
    return result


def not_reported_counts(rows) -> dict[str, int]:
    """How many summed rows did not report each metric (for partial totals)."""
    counts = {key: sum(key in row.get("notReported", []) for row in rows) for key in METRIC_NAMES}
    return {key: count for key, count in counts.items() if count}

def build_sdg_metrics(rows: list[dict]) -> dict[str, dict]:
    """Retain every reported SDG group, including the source's null-ID group."""
    groups = {}
    for row in rows:
        sdg = row.get("id")
        if sdg is not None and (type(sdg) is not int or not 1 <= sdg <= 17):
            raise ValueError(f"Unexpected UNINFO SDG ID: {sdg!r}")
        key = UNCLASSIFIED_SDG if sdg is None else str(sdg)
        if key in groups:
            raise ValueError(f"Duplicate UNINFO SDG group: {key}")
        groups[key] = extract_metrics(row)
    return groups

def load_raw():
    """Raw answers keyed by workspace ID (python/08-fetch_uninfo.py)."""
    read = lambda name: json.loads((RAW / name).read_text())
    return {
        "workspaces": read("workspaces.json"),
        "global_sdgs": read("global_sdgs.json"),
        "workspace_sdgs": read("workspace_sdgs.json"),
        "projects": read("projects_by_workspace.json"),
        "frameworks": read("frameworks_by_workspace.json"),
        "provenance": read("provenance.json"),
    }


TOLERANCE = 1.0  # USD; the source sums floating-point amounts


def control_metrics(rows: list[dict]) -> dict[str, float]:
    """Sum of each reported metric over rows, by source metric name."""
    result = dict.fromkeys(METRIC_NAMES.values(), 0.0)
    for row in rows:
        for metric in row.get("metrics", []):
            if metric["metricName"] in result and metric["total"] is not None:
                result[metric["metricName"]] += metric["total"]
    return result


def matches(rows: list[dict], control: dict[str, float]) -> bool:
    actual = control_metrics(rows)
    return all(abs(actual[name] - control[name]) <= TOLERANCE for name in control)


def combine_versions(items: list[dict], key, control: dict[str, float], label: str) -> list[dict]:
    """One row per source identity, from rows that can repeat as dated versions.

    The source can give one identity in several dated versions (Mali: two
    versions of each strategic priority and outcome, four of each output). The
    versions either repeat the full amount or each hold a share of it. The data
    decides which: the level must sum to the workspace control (reported for the
    same plans and year). When all rows sum to it, the versions are shares and
    are added; when one row per identity sums to it, they repeat and count once.
    Any other result stops the export. Metadata comes from the version with the
    latest end date; parent and code must agree across versions.
    """
    if not items:
        return []
    groups: dict = {}
    for item in items:
        groups.setdefault(key(item), []).append(item)
    if len(groups) == len(items):
        if not matches(items, control):
            raise ValueError(f"UNINFO {label}: rows do not sum to the workspace control")
        return list(items)
    for versions in groups.values():
        for field in ("parentId", "code"):
            if len({v.get(field) for v in versions}) > 1:
                raise ValueError(f"Conflicting {field} for UNINFO {label} row {key(versions[0])}")
    latest = {k: max(v, key=lambda row: row.get("endDate") or "") for k, v in groups.items()}
    if matches(items, control):
        def summed(k, versions):
            sums = {}
            for row in versions:
                for metric in row.get("metrics", []):
                    if metric["total"] is not None:
                        sums[metric["metricName"]] = sums.get(metric["metricName"], 0) + metric["total"]
            return {**latest[k], "metrics": [{"metricName": n, "total": t} for n, t in sums.items()],
                    "versions": len(versions)}
        return [summed(k, v) for k, v in groups.items()]
    if matches(list(latest.values()), control):
        metrics = lambda row: {m["metricName"]: m["total"] for m in row.get("metrics", [])}
        for k, versions in groups.items():
            if any(metrics(v) != metrics(versions[0]) for v in versions):
                raise ValueError(f"Conflicting financial observations for UNINFO {label} row {k}")
        return list(latest.values())
    raise ValueError(f"UNINFO {label}: neither the versions nor one row per identity "
                     "sum to the workspace control")


def build_projects(agencies: list[dict], control: dict[str, float]) -> list[dict]:
    """Project rows of one workspace, one per agency and sub-output."""
    rows = [(agency_index, agency, proj) for agency_index, agency in enumerate(agencies)
            for proj in agency.get("planEntities", [])]
    for _, _, proj in rows:
        if proj.get("id") is None:
            raise ValueError("UNINFO project row has no source ID")
    tagged = [{**proj, "_agency": (agency_index, agency)} for agency_index, agency, proj in rows]
    combined = combine_versions(
        tagged, lambda row: (row["_agency"][1].get("id", row["_agency"][1].get("abbreviation")), row["id"]),
        control, "projects")
    projects = []
    for project_index, proj in enumerate(combined):
        agency_index, agency = proj["_agency"]
        abbr = agency.get("abbreviation", "")
        m = extract_metrics(proj)
        sdg = proj["sdgs"][0].get("id") if proj.get("sdgs") else None
        projects.append({
            "id": proj.get("id"),
            "row_key": f"{proj.get('id')}:{agency.get('id', abbr)}:{agency_index}:{project_index}",
            "agency": abbr,
            "sdg": sdg,
            "code": proj.get("code", ""),
            "name": proj.get("name", "")[:200],
            "description": (proj.get("description") or "")[:500] or None,
            "start": proj.get("startDate"),
            "end": proj.get("endDate"),
            "outcome": (proj.get("parentName") or "")[:200] or None,
            **m,
        })
    projects.sort(key=lambda x: -x["required"])
    return projects

def code_order(item: dict) -> tuple:
    """Natural order of a framework code: "2.2" before "2.10", "33" before "300".

    Digit runs compare as numbers, other runs as text; the full code and the
    source ID break ties, so the order is deterministic.
    """
    code = str(item.get("code") or "")
    parts = tuple((0, int(run), "") if run.isdigit() else (1, 0, run.lower())
                  for run in re.findall(r"\d+|\D+", code))
    return parts, code, str(item["id"])


def build_framework_tree(fw: dict, control: dict[str, float]) -> list[dict] | None:
    """Build nested framework tree from SP/OC/OU data.

    Codes are display labels local to a parent, not node identities. Dated
    versions of one source ID are combined by combine_versions(): each level
    must sum to the workspace control.
    """
    if not fw or not any(fw.values()):
        return None
    for items in fw.values():
        for item in items:
            if item.get("id") is None:
                raise ValueError("UNINFO framework node has no source ID")
    sps, ocs, ous = (combine_versions(fw.get(level, []), lambda row: row["id"], control,
                                      f"framework level {level.upper()}")
                     for level in ("sp", "oc", "ou"))

    levels = [sps, ocs, ous]
    all_ids = [item["id"] for items in levels for item in items]
    if len(all_ids) != len(set(all_ids)):
        raise ValueError("UNINFO framework ID appears at multiple levels")
    for children, parents in ((ocs, sps), (ous, ocs)):
        parent_ids = {item["id"] for item in parents}
        for item in children:
            if item.get("parentId") not in parent_ids:
                raise ValueError(f"Unreachable UNINFO framework node {item['id']}")
    
    # Build OC -> OU mapping
    ous_by_parent = defaultdict(list)
    for ou in ous:
        if ou.get("parentId"):
            ous_by_parent[ou["parentId"]].append(ou)
    
    # Build SP -> OC mapping  
    ocs_by_parent = defaultdict(list)
    for oc in ocs:
        if oc.get("parentId"):
            ocs_by_parent[oc["parentId"]].append(oc)
    
    def fmt_item(item: dict, children: list = None) -> dict:
        m = extract_metrics(item)
        result = {
            "id": item["id"],
            "code": item.get("code", ""),
            "name": item.get("name", "")[:200],
            **m,
        }
        if item.get("description"):
            result["description"] = item["description"][:300]
        if children:
            result["children"] = children
        return result
    
    # Build tree: SP -> OC -> OU
    tree = []
    for sp in sorted(sps, key=code_order):
        sp_ocs = ocs_by_parent.get(sp["id"], [])
        oc_items = []
        for oc in sorted(sp_ocs, key=code_order):
            oc_ous = ous_by_parent.get(oc["id"], [])
            ou_items = [fmt_item(ou) for ou in sorted(oc_ous, key=code_order)]
            oc_items.append(fmt_item(oc, ou_items if ou_items else None))
        tree.append(fmt_item(sp, oc_items if oc_items else None))
    
    return tree if tree else None

def site_name(country: str) -> str:
    """The site-wide UN name of a UNINFO country name."""
    iso3 = get_iso3(country)
    if not iso3:
        raise ValueError(f"UNINFO {country}: no ISO3 code")
    return UN_COUNTRY_NAMES_BY_ISO3.get(iso3, canonical_country_name(country))


def export_per_country(data: dict) -> dict:
    """Export per-country files with SDG breakdown, projects, and framework.

    A country in a shared workspace (several countries) gets the workspace
    totals, labelled with geographic_scope "workspace".
    """
    COUNTRIES_DIR.mkdir(exist_ok=True)
    provenance = data["provenance"]
    year = provenance["year"]
    if year != 2024:
        raise ValueError(f"UNINFO is shown for 2024 only, not {year}")

    workspace_countries = defaultdict(list)
    for name, workspace in data["workspaces"].items():
        workspace_countries[str(workspace)].append(name)
    if set(workspace_countries) != set(data["workspace_sdgs"]):
        raise ValueError("UNINFO: country mapping and workspace answers name different workspaces")

    built = {}
    for ws_key, info in data["workspace_sdgs"].items():
        control = control_metrics([info["control"]])
        sdgs = build_sdg_metrics(info["sdgs"])
        if not matches(info["sdgs"], control):
            raise ValueError(f"UNINFO workspace {ws_key}: SDG rows do not sum to the control")
        built[ws_key] = {
            "sdgs": sdgs,
            "projects": build_projects(data["projects"][ws_key], control),
            "framework": build_framework_tree(data["frameworks"].get(ws_key), control),
        }

    countries_index = {}
    total_projects = 0
    framework_count = 0
    for country, ws_id in sorted(data["workspaces"].items()):
        iso3 = get_iso3(country)
        if not iso3:
            raise ValueError(f"UNINFO {country}: no ISO3 code")
        if iso3 in countries_index:
            raise ValueError(f"UNINFO {country}: ISO3 {iso3} appears twice")
        ws = built[str(ws_id)]
        sdgs, projects, framework = ws["sdgs"], ws["projects"], ws["framework"]
        totals = {key: round(sum(metrics[key] for metrics in sdgs.values()), 2)
                  for key in ("required", "available", "spent")}
        if partial := not_reported_counts(sdgs.values()):
            # Partial totals: the count of SDG rows without the metric. When
            # no row reports it, the total itself is not reported.
            totals["notReportedRows"] = partial
            totals["rows"] = len(sdgs)
            if none := [key for key, count in partial.items() if count == len(sdgs)]:
                totals["notReported"] = none

        members = workspace_countries[str(ws_id)]
        scope = {
            "year": year,
            "period_status": "year_filtered",
            "retrievedAt": provenance["retrievedAt"],
            "geographic_scope": "workspace" if len(members) > 1 else "country",
            # Site-wide UN names, as in "name" (the UNINFO spellings are in workspaces.json).
            "workspace_countries": sorted(site_name(member) for member in members),
            "projects_year": year,
            "framework_year": year,
        }
        name = UN_COUNTRY_NAMES_BY_ISO3.get(iso3, canonical_country_name(country))
        country_data = {
            **scope,
            "workspace_id": ws_id,
            # Site-wide UN name (M-05); the UNINFO spelling stays in sourceName.
            "name": name,
            "sourceName": country,
            "totals": totals,
            "sdgs": sdgs,
            "projects": projects,
        }
        if framework:
            country_data["framework"] = framework
            framework_count += 1
        (COUNTRIES_DIR / f"{iso3}.json").write_text(json.dumps(country_data))

        # Index without projects/framework, for quick lookups
        countries_index[iso3] = {
            **scope,
            "workspace_id": ws_id,
            "name": name,
            "sourceName": country,
            "totals": totals,
            "project_count": len({p["id"] for p in projects}),
            "has_framework": framework is not None,
        }
        total_projects += len(projects)

    # Write index file (for quick lookups without loading full data)
    (OUT / "uninfo-countries-index.json").write_text(json.dumps(countries_index, indent=2))
    # A country without 2024 data leaves the view: no stale file stays.
    for path in sorted(COUNTRIES_DIR.glob("*.json")):
        if path.stem not in countries_index:
            path.unlink()
            print(f"removed {path.name} (no 2024 data)")
    
    print(f"uninfo-countries/: {len(countries_index)} country files")
    print(f"uninfo-countries-index.json: index with {len(countries_index)} countries")
    print(f"Total projects: {total_projects:,}")
    print(f"Countries with framework: {framework_count}")
    return countries_index

def export_sdgs(data: dict, countries_index: dict) -> dict:
    """Export per-SDG data with country breakdown."""
    # Need to load SDG data from country files
    result = {}
    global_metrics = build_sdg_metrics(data["global_sdgs"])
    for sdg in data["global_sdgs"]:
        sdg_id = UNCLASSIFIED_SDG if sdg.get("id") is None else str(sdg["id"])
        m = global_metrics[sdg_id]
        
        # Build country breakdown by reading from country files
        country_breakdown = {}
        for iso3 in countries_index:
            country_file = COUNTRIES_DIR / f"{iso3}.json"
            if country_file.exists():
                cdata = json.loads(country_file.read_text())
                if cdata.get("year") == 2024 and cdata.get("geographic_scope") == "country" and sdg_id in cdata.get("sdgs", {}):
                    country_breakdown[iso3] = cdata["sdgs"][sdg_id]
        
        # Top underfunded = highest gap (required - available)
        # A gap with an unreported input is unknown, not a gap from zero (M-03).
        gaps = [(iso3, c["required"] - c["available"]) for iso3, c in country_breakdown.items()
                if not {"required", "available"} & set(c.get("notReported", []))]
        top_underfunded = [iso3 for iso3, _ in sorted(gaps, key=lambda x: -x[1])[:10]]
        
        result[sdg_id] = {
            "year": data["provenance"]["year"],
            "retrievedAt": data["provenance"]["retrievedAt"],
            "name": (UNCLASSIFIED_SDG_LABEL if sdg_id == UNCLASSIFIED_SDG
                     else sdg.get("short", sdg.get("name", ""))),
            "totals": m,
            "countries": country_breakdown,
            "top_underfunded": top_underfunded,
        }
    
    (OUT / "uninfo-sdgs.json").write_text(json.dumps(result, indent=2))
    print(f"uninfo-sdgs.json: {len(result)} SDGs")
    return result

def export_source(data: dict) -> None:
    """Query year and retrieval date, for the UNINFO source credit."""
    provenance = data["provenance"]
    (OUT / "uninfo-source.json").write_text(json.dumps(
        {"year": provenance["year"], "retrievedAt": provenance["retrievedAt"]}, indent=2) + "\n")


def update_manifest():
    """Update manifest with UNINFO data availability."""
    manifest_path = OUT / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    manifest["uninfoCountries"] = {"years": [2024], "default": 2024, "min": 2024, "max": 2024}
    manifest["uninfoSdgs"] = {"years": [2024], "default": 2024, "min": 2024, "max": 2024}
    manifest_path.write_text(json.dumps(manifest, indent=2))
    print("manifest.json: updated")

def cleanup_old_files():
    """Remove deprecated files."""
    old_files = [OUT / "uninfo-countries.json", OUT / "uninfo-projects.json"]
    for f in old_files:
        if f.exists():
            f.unlink()
            print(f"Removed deprecated: {f.name}")

if __name__ == "__main__":
    print("Loading raw UNINFO data...")
    data = load_raw()
    
    print("\nExporting per-country data...")
    countries_index = export_per_country(data)
    
    print("\nExporting SDGs...")
    export_sdgs(data, countries_index)
    export_source(data)
    
    print("\nUpdating manifest...")
    update_manifest()
    
    print("\nCleaning up old files...")
    cleanup_old_files()
    
    print("\nDone.")
