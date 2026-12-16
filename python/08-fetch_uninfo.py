"""Fetch UNINFO Cooperation Framework data for one finance year from the live API.

The workspace filter (workspaceIds=<id>&financeYears=<year>) answers with
nothing or with a fragment for several workspaces whose 2024 data is in the
source, for example Ethiopia (170) and Sudan (73). The plan filter
(planIds=<id>&financeYears=<year>) answers completely. This script therefore:

1. takes the controls from grouping=workspace&financeYears=<year> (no filter)
   and the plans from grouping=plan&financeYears=<year>;
2. queries every workspace through the plans that report <year> data;
3. stops when a workspace answer is empty or its SDG rows do not sum to the
   workspace control, and when the controls do not sum to the global SDG answer.

Every request goes to the live API (no cache). The retrieval date is recorded
in data/uninfo/raw/provenance.json.
"""
from __future__ import annotations

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import time

import requests

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://api.uninfo.org/v1.0"
OVERVIEW = f"{BASE}/planEntity/finance/overview"
OUT = ROOT / "data/uninfo/raw"
YEAR = 2024
METRICS = ("Total Required Resources", "Total Available Resources", "Total Expenditure")
TOLERANCE = 1.0  # USD; the API sums floating-point amounts
FRAMEWORK_LEVELS = ("SP", "OC", "OU")


def get(params: list[tuple[str, object]]) -> list:
    """One overview query; a non-list answer or an HTTP error stops the fetch."""
    for attempt in range(4):
        try:
            res = requests.get(OVERVIEW, params=params, timeout=180)
            if res.status_code >= 500 and attempt < 3:
                time.sleep(5 * (attempt + 1))
                continue
            res.raise_for_status()
            data = res.json()
            break
        except (requests.ConnectionError, requests.Timeout):
            if attempt == 3:
                raise
            time.sleep(5 * (attempt + 1))
    if not isinstance(data, list):
        raise ValueError(f"UNINFO answer is not a list for {params}: {str(data)[:200]}")
    return data


def totals(rows: list[dict]) -> dict[str, float]:
    result = dict.fromkeys(METRICS, 0.0)
    for row in rows:
        for metric in row.get("metrics", []):
            if metric["metricName"] in result and metric["total"] is not None:
                result[metric["metricName"]] += metric["total"]
    return result


def check_equal(label: str, actual: dict, expected: dict) -> None:
    diff = {name: actual[name] - expected[name] for name in METRICS
            if abs(actual[name] - expected[name]) > TOLERANCE}
    if diff:
        raise ValueError(f"UNINFO {label}: totals differ from the workspace control: {diff}")


def fetch_workspace_search() -> list[dict]:
    res = requests.post(f"{BASE}/workspace/search", json={"limit": 1000}, timeout=60)
    res.raise_for_status()
    data = res.json()
    results, pagination = data["results"], data["pagination"]
    if pagination["pages"] != 1 or pagination["total"] != len(results):
        raise ValueError(f"UNINFO workspace search is incomplete: {pagination}")
    return results


def country_mapping(search: list[dict], with_data: set[int]) -> dict[str, int]:
    """Country name -> the workspace that reports its data for YEAR.

    Several workspaces can list one country (a multi-country office and its
    sub-office). Only workspaces with YEAR data count. When two of them list a
    country, the workspace for that country alone wins; any other overlap stops.
    """
    candidates = defaultdict(list)
    for workspace in search:
        if workspace["id"] in with_data:
            for country in workspace.get("countries", []):
                candidates[country["name"]].append(workspace)
    mapping = {}
    for country, workspaces in sorted(candidates.items()):
        if len(workspaces) > 1:
            single = [w for w in workspaces if len(w["countries"]) == 1]
            if len(single) != 1:
                raise ValueError(f"UNINFO {country}: listed by several workspaces with "
                                 f"{YEAR} data: {[w['id'] for w in workspaces]}")
            workspaces = single
        mapping[country] = workspaces[0]["id"]
    return mapping


def fetch_workspace(workspace_id: int, plan_ids: list[int]) -> dict:
    base = [("planIds", plan) for plan in plan_ids] + [("financeYears", YEAR)]
    return {
        "sdgs": get(base + [("grouping", "sdg")]),
        "projects": get(base + [("grouping", "agency"), ("grouping", "planEntity:SOU")]),
        "framework": {level.lower(): get(base + [("grouping", f"planEntity:{level}")])
                      for level in FRAMEWORK_LEVELS},
    }


def main() -> None:
    retrieved_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    print("Fetching controls, plans and global SDG rows...")
    controls = get([("grouping", "workspace"), ("financeYears", YEAR)])
    plans = get([("grouping", "plan"), ("financeYears", YEAR)])
    global_sdgs = get([("grouping", "sdg"), ("financeYears", YEAR)])
    if not controls or not global_sdgs:
        raise ValueError("UNINFO: empty control or global SDG answer")
    check_equal("global SDG rows", totals(global_sdgs), totals(controls))

    control_by_id = {row["id"]: row for row in controls}
    if len(control_by_id) != len(controls):
        raise ValueError("UNINFO: a workspace appears twice in the controls")
    plans_by_workspace = defaultdict(list)
    for plan in plans:
        plans_by_workspace[plan["workspaceId"]].append(plan)
    if set(plans_by_workspace) != set(control_by_id):
        raise ValueError("UNINFO: plan and workspace controls name different workspaces: "
                         f"{sorted(set(plans_by_workspace) ^ set(control_by_id))}")
    for workspace_id, rows in plans_by_workspace.items():
        check_equal(f"workspace {workspace_id} plans", totals(rows),
                    totals([control_by_id[workspace_id]]))

    search = fetch_workspace_search()
    listed = {w["id"] for w in search if w.get("countries")}
    if missing := sorted(set(control_by_id) - listed):
        raise ValueError(f"UNINFO: workspaces with {YEAR} data but no listed country: {missing}")
    mapping = country_mapping(search, set(control_by_id))
    unmapped = sorted(set(control_by_id) - set(mapping.values()))
    if unmapped:
        raise ValueError(f"UNINFO: workspaces with {YEAR} data but no mapped country: {unmapped}")

    print(f"Fetching {len(control_by_id)} workspaces through their plans...")
    ids = sorted(control_by_id)
    with ThreadPoolExecutor(max_workers=4) as pool:
        answers = dict(zip(ids, pool.map(
            lambda w: fetch_workspace(w, sorted({p["id"] for p in plans_by_workspace[w]})), ids)))

    workspaces, projects, frameworks = {}, {}, {}
    for workspace_id in ids:
        answer, control = answers[workspace_id], control_by_id[workspace_id]
        label = f"workspace {workspace_id} ({control['name']})"
        if not answer["sdgs"] or not answer["projects"]:
            raise ValueError(f"UNINFO {label}: empty answer although the control reports {YEAR} data")
        check_equal(f"{label} SDG rows", totals(answer["sdgs"]), totals([control]))
        key = str(workspace_id)
        workspaces[key] = {
            "name": control["name"],
            "plan_ids": sorted({p["id"] for p in plans_by_workspace[workspace_id]}),
            "control": {"count": control.get("count"), "metrics": control["metrics"]},
            "sdgs": answer["sdgs"],
        }
        projects[key] = answer["projects"]
        frameworks[key] = answer["framework"]

    def write(name: str, value) -> None:
        (OUT / name).write_text(json.dumps(value, indent=1, ensure_ascii=False) + "\n")

    OUT.mkdir(parents=True, exist_ok=True)
    write("workspaces.json", mapping)
    write("global_sdgs.json", global_sdgs)
    write("workspace_sdgs.json", workspaces)
    write("projects_by_workspace.json", projects)
    write("frameworks_by_workspace.json", frameworks)
    write("provenance.json", {
        "year": YEAR,
        "retrievedAt": retrieved_at,
        "api": OVERVIEW,
        "controls": f"grouping=workspace&financeYears={YEAR}",
        "workspaceQueries": f"planIds=<plans of the workspace>&financeYears={YEAR}",
    })
    total = totals(controls)
    print(f"  {len(workspaces)} workspaces, {len(mapping)} countries; "
          f"required {total[METRICS[0]]:,.0f}, available {total[METRICS[1]]:,.0f}, "
          f"spent {total[METRICS[2]]:,.0f}")


if __name__ == "__main__":
    main()
