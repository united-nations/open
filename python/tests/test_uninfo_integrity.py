"""UNINFO source identities and unclassified resources must survive export."""
import importlib.util
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('uninfo_export', ROOT / 'python/10-export_uninfo_json.py')
exporter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(exporter)

METRICS = {'required': 'Total Required Resources', 'available': 'Total Available Resources',
           'spent': 'Total Expenditure'}


def node(node_id, code='1', parent=None, spent=10, **extra):
    return {'id': node_id, 'code': code, 'parentId': parent, 'name': f'Node {node_id}',
            'metrics': [{'metricName': METRICS['spent'], 'total': spent}], **extra}


def walk(nodes, parent=None):
    for item in nodes:
        yield item, parent
        yield from walk(item.get('children', []), item['id'])


def source_metrics(item):
    """Expected export of one source row; an absent metric is flagged, not zero (C-12)."""
    values = {metric['metricName']: metric['total'] for metric in item.get('metrics', [])}
    result = {key: round(values[label], 2) if values.get(label) is not None else 0
              for key, label in METRICS.items()}
    missing = [key for key, label in METRICS.items() if values.get(label) is None]
    if missing:
        result['notReported'] = missing
    return result


def expected_totals(rows):
    metrics = [source_metrics(row) for row in rows]
    totals = {key: round(sum(m[key] for m in metrics), 2) for key in METRICS}
    counts = {key: sum(key in m.get('notReported', []) for m in metrics) for key in METRICS}
    counts = {key: count for key, count in counts.items() if count}
    if counts:
        totals['notReportedRows'] = counts
        totals['rows'] = len(metrics)
        if none := [key for key, count in counts.items() if count == len(metrics)]:
            totals['notReported'] = none
    return totals


def control(spent):
    """Workspace control for test frameworks that report only expenditure."""
    return {**{label: 0.0 for label in METRICS.values()}, METRICS['spent']: float(spent)}


def raw(name):
    return json.loads((ROOT / 'data/uninfo/raw' / name).read_text())


def public(name):
    return json.loads((ROOT / 'public/data' / name).read_text())


class UninfoIntegrityTests(unittest.TestCase):
    def test_repeated_display_codes_under_distinct_parents_keep_every_identity(self):
        data = {'sp': [node(1), node(2, code='2')],
                'oc': [node(3, parent=1), node(4, parent=2)],
                'ou': [node(5, parent=3), node(6, parent=4)]}
        actual = {item['id']: parent for item, parent in walk(exporter.build_framework_tree(data, control(20)))}
        self.assertEqual(actual, {1: None, 2: None, 3: 1, 4: 2, 5: 3, 6: 4})

    def test_framework_children_are_in_natural_code_order(self):
        # Review U1: "2.10" after "2.9" and "33" before "300", not text order.
        codes = ['2.10', '2.9', '2.1', '300', '33', '10.4', '7.4']
        data = {'sp': [node(1, spent=7)],
                'oc': [node(10 + i, code=code, parent=1, spent=1) for i, code in enumerate(codes)]}
        tree = exporter.build_framework_tree(data, control(7))
        self.assertEqual([item['code'] for item in tree[0]['children']],
                         ['2.1', '2.9', '2.10', '7.4', '10.4', '33', '300'])

    def test_published_framework_codes_are_in_natural_order(self):
        for path in sorted((ROOT / 'public/data/uninfo-countries').glob('*.json')):
            for item, _ in walk(json.loads(path.read_text()).get('framework') or []):
                children = item.get('children', [])
                with self.subTest(country=path.stem, parent=item['id']):
                    self.assertEqual(children, sorted(children, key=exporter.code_order))

    def test_shared_workspace_members_use_site_names(self):
        # Review U3: the site's UN names, as in each file's "name".
        index = public('uninfo-countries-index.json')
        names = {entry['name'] for entry in index.values()}
        for iso, entry in index.items():
            with self.subTest(country=iso):
                self.assertTrue(set(entry['workspace_countries']) <= names)
        self.assertIn('British Virgin Islands', index['VGB']['workspace_countries'])

    def test_versions_that_repeat_the_amount_count_once_and_keep_latest_metadata(self):
        old = node(2, parent=1, endDate='2024-12-31')
        latest = {**old, 'name': 'Updated description', 'endDate': '2026-12-31'}
        tree = exporter.build_framework_tree({'sp': [node(1)], 'oc': [old, latest, old]}, control(10))
        children = tree[0]['children']
        self.assertEqual(len(children), 1)
        self.assertEqual(children[0]['name'], 'Updated description')
        self.assertEqual(children[0]['spent'], 10)

    def test_versions_that_split_the_amount_are_added(self):
        # Mali (PU-05): two versions of each priority and outcome, four of each
        # output, each with an equal share. The level sums equal the control.
        sp = [node(1, spent=50, endDate='2024-12-31'), node(1, spent=50, endDate='2026-12-31')]
        oc = [node(2, parent=1, spent=50), node(2, parent=1, spent=50)]
        ou = [node(3, parent=2, spent=25) for _ in range(4)]
        tree = exporter.build_framework_tree({'sp': sp, 'oc': oc, 'ou': ou}, control(100))
        self.assertEqual([(item['id'], item['spent']) for item, _ in walk(tree)], [(1, 100), (2, 100), (3, 100)])
        # The data decides: the same rows with a control of one share count once.
        tree = exporter.build_framework_tree({'sp': sp[:1] * 2}, control(50))
        self.assertEqual(tree[0]['spent'], 50)
        # Neither reading gives the control: the export stops.
        with self.assertRaises(ValueError):
            exporter.build_framework_tree({'sp': sp}, control(70))

    def test_project_versions_that_split_the_amount_become_one_row(self):
        agency = {'id': 39, 'abbreviation': 'WFP'}
        share = node(169405, parent=7, spent=5, code='3.1.3')
        project_rows = [{**agency, 'planEntities': [share, node(8, parent=7, spent=4)]},
                        {**agency, 'planEntities': [share]}]
        rows = exporter.build_projects(project_rows, control(14))
        self.assertEqual(sorted((row['id'], row['spent']) for row in rows), [(8, 4), (169405, 10)])
        self.assertEqual(len({row['row_key'] for row in rows}), 2)
        with self.assertRaises(ValueError):
            exporter.build_projects(project_rows, control(20))

    def test_conflicting_identity_or_finances_and_unreachable_nodes_fail(self):
        original = node(3, parent=1)
        for conflict in [node(3, parent=2), node(3, parent=1, code='2'),
                         node(3, parent=1, spent=20)]:
            with self.subTest(conflict=conflict), self.assertRaises(ValueError):
                exporter.build_framework_tree({'sp': [node(1), node(2)],
                                               'oc': [original, conflict]}, control(20))
        for framework in [{'oc': [original]}, {'sp': [node(1)], 'ou': [node(4, parent=99)]},
                          {'sp': [node(1)], 'oc': [node(1, parent=1)]}]:
            with self.subTest(framework=framework), self.assertRaises(ValueError):
                exporter.build_framework_tree(framework, control(10))

    def test_country_and_global_unclassified_groups_keep_independent_scopes(self):
        lebanon = [node(1, spent=10), node(None, spent=-2)]
        norway = [node(None, spent=0)]
        data = {'workspaces': {'Lebanon': 128, 'Norway': 129},
                'workspace_sdgs': {
                    '128': {'control': {'metrics': [{'metricName': METRICS['spent'], 'total': 8}]},
                            'sdgs': lebanon},
                    '129': {'control': {'metrics': [{'metricName': METRICS['spent'], 'total': 0}]},
                            'sdgs': norway}},
                'projects': {'128': [{'id': 1, 'abbreviation': 'X', 'planEntities': [node(5, spent=8)]}],
                             '129': []},
                'frameworks': {},
                'provenance': {'year': 2024, 'retrievedAt': '2026-12-16T00:00:00+00:00'},
                'global_sdgs': [node(1, spent=200), node(None, spent=5)]}
        with TemporaryDirectory() as temporary:
            root = Path(temporary)
            with patch.multiple(exporter, OUT=root, RAW=root, COUNTRIES_DIR=root / 'countries'):
                index = exporter.export_per_country(data)
                countries = {iso: json.loads((root / 'countries' / f'{iso}.json').read_text())
                             for iso in index}
                self.assertEqual(countries['LBN']['totals']['spent'], 8)
                self.assertEqual(countries['LBN']['sdgs']['1']['spent'], 10)
                self.assertEqual(countries['LBN']['sdgs']['unclassified']['spent'], -2)
                self.assertEqual(countries['LBN']['retrievedAt'], '2026-12-16T00:00:00+00:00')
                # An explicitly reported zero group is retained, even with no projects.
                self.assertEqual(countries['NOR']['sdgs']['unclassified']['spent'], 0)
                goals = exporter.export_sdgs(data, index)
                self.assertEqual(goals['unclassified']['totals']['spent'], 5)
                self.assertEqual(set(goals['unclassified']['countries']), {'LBN', 'NOR'})
                self.assertEqual(goals['unclassified']['year'], 2024)
                data['global_sdgs'] = [node(1, spent=200)]
                self.assertNotIn('unclassified', exporter.export_sdgs(data, index))
                # SDG rows that do not sum to the workspace control stop the export.
                data['workspace_sdgs']['129']['control']['metrics'][0]['total'] = 3
                with self.assertRaises(ValueError):
                    exporter.export_per_country(data)

    def test_published_countries_match_the_workspace_controls(self):
        index = public('uninfo-countries-index.json')
        provenance = raw('provenance.json')
        workspaces = raw('workspace_sdgs.json')
        self.assertEqual({entry['period_status'] for entry in index.values()}, {'year_filtered'})
        self.assertEqual({entry['year'] for entry in index.values()}, {2024})
        self.assertEqual({entry['retrievedAt'] for entry in index.values()}, {provenance['retrievedAt']})
        self.assertEqual(public('uninfo-source.json'),
                         {'year': 2024, 'retrievedAt': provenance['retrievedAt']})
        # Every workspace with 2024 data is published (PU-02, PU-03, PU-04).
        self.assertEqual({str(entry['workspace_id']) for entry in index.values()}, set(workspaces))
        for iso in ['SDN', 'SOM', 'YEM', 'ETH', 'COD', 'UKR', 'IRQ', 'UGA', 'SLE', 'NAM', 'BHR', 'RWA']:
            self.assertIn(iso, index)
        self.assertEqual(index['BRB']['workspace_id'], 252)
        self.assertEqual(index['BRB']['geographic_scope'], 'workspace')
        for iso, entry in index.items():
            expected = workspaces[str(entry['workspace_id'])]['control']['metrics']
            with self.subTest(country=iso):
                for metric in expected:
                    key = next(k for k, label in METRICS.items() if label == metric['metricName'])
                    self.assertAlmostEqual(entry['totals'][key], metric['total'], delta=1)

    def test_global_total_equals_the_sum_of_workspace_controls(self):
        controls = [row for workspace in raw('workspace_sdgs.json').values()
                    for row in [workspace['control']]]
        for key in METRICS:
            goals = sum(group['totals'][key] for group in public('uninfo-sdgs.json').values())
            workspace_sum = sum(source_metrics(row)[key] for row in controls)
            self.assertAlmostEqual(goals, workspace_sum, delta=len(controls))

    def test_missing_metric_is_flagged_not_reported_as_zero(self):
        row = {'metrics': [{'metricName': METRICS['required'], 'total': 5},
                           {'metricName': METRICS['available'], 'total': None}]}
        self.assertEqual(exporter.extract_metrics(row),
                         {'required': 5, 'available': 0, 'spent': 0, 'notReported': ['available', 'spent']})
        self.assertNotIn('notReported', exporter.extract_metrics(
            {'metrics': [{'metricName': label, 'total': 0} for label in METRICS.values()]}))

    def test_invalid_or_repeated_sdg_groups_fail_instead_of_losing_observations(self):
        for rows in [[node(1), node(1)], [node(None), node(None)], [node(18)]]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                exporter.build_sdg_metrics(rows)
        self.assertNotIn('unclassified', exporter.build_sdg_metrics([node(1)]))

    def test_all_current_framework_identities_and_reported_parents_survive(self):
        frameworks = raw('frameworks_by_workspace.json')
        workspaces = raw('workspace_sdgs.json')
        index = public('uninfo-countries-index.json')
        for iso, entry in index.items():
            source = frameworks.get(str(entry['workspace_id']), {})
            rows = [item for level in source.values() for item in level]
            expected = {item['id']: item for item in rows}
            repeated = {item['id'] for item in rows if sum(r['id'] == item['id'] for r in rows) > 1}
            control_total = source_metrics(workspaces[str(entry['workspace_id'])]['control'])
            country = public(f'uninfo-countries/{iso}.json')
            actual = list(walk(country.get('framework', [])))
            with self.subTest(country=iso):
                self.assertEqual(len(actual), len(expected))
                self.assertEqual({item['id'] for item, _ in actual}, set(expected))
                for item, parent in actual:
                    self.assertEqual(parent, expected[item['id']].get('parentId'))
                    if item['id'] not in repeated:
                        self.assertEqual({key: item[key] for key in [*METRICS, 'notReported'] if key in item},
                                         source_metrics(expected[item['id']]))
                # Each level sums to the workspace control (PU-05).
                levels = [country.get('framework', [])]
                while levels[-1]:
                    levels.append([child for item in levels[-1] for child in item.get('children', [])])
                for level in levels[:-1]:
                    self.assertAlmostEqual(sum(item['required'] for item in level),
                                           control_total['required'], delta=1)

    def test_project_rows_are_unique_and_sum_to_the_workspace_control(self):
        workspaces = raw('workspace_sdgs.json')
        for iso, entry in public('uninfo-countries-index.json').items():
            projects = public(f'uninfo-countries/{iso}.json')['projects']
            control_total = source_metrics(workspaces[str(entry['workspace_id'])]['control'])
            with self.subTest(country=iso):
                self.assertEqual(len(projects), len({(p['agency'], p['id']) for p in projects}))
                self.assertAlmostEqual(sum(p['required'] for p in projects), control_total['required'], delta=1)
        mali = public('uninfo-countries/MLI.json')
        wfp = [p for p in mali['projects'] if p['id'] == 169405 and p['agency'] == 'WFP']
        self.assertEqual(len(wfp), 1)

    def test_all_current_country_totals_include_every_source_sdg_group(self):
        workspaces = raw('workspace_sdgs.json')
        index = public('uninfo-countries-index.json')
        for iso, entry in index.items():
            rows = workspaces[str(entry['workspace_id'])]['sdgs']
            expected = expected_totals(rows)
            country = public(f'uninfo-countries/{iso}.json')
            with self.subTest(country=iso):
                self.assertEqual(entry['totals'], expected)
                self.assertEqual(country['totals'], expected)
                self.assertEqual('unclassified' in country['sdgs'], any(row.get('id') is None for row in rows))
                for row in rows:
                    key = str(row['id']) if row.get('id') is not None else 'unclassified'
                    self.assertEqual(country['sdgs'][key], source_metrics(row))

    def test_global_unclassified_amounts_are_reported_not_inferred_from_countries(self):
        source = json.loads((ROOT / 'data/uninfo/raw/global_sdgs.json').read_text())
        actual = json.loads((ROOT / 'public/data/uninfo-sdgs.json').read_text())
        expected = {str(row['id']) if row.get('id') is not None else 'unclassified': source_metrics(row)
                    for row in source}
        self.assertEqual({key: value['totals'] for key, value in actual.items()}, expected)
        index = json.loads((ROOT / 'public/data/uninfo-countries-index.json').read_text())
        for group in actual.values():
            for iso, metrics in group['countries'].items():
                self.assertEqual(index[iso]['year'], 2024)
                self.assertEqual(index[iso]['geographic_scope'], 'country')

    def test_partial_totals_and_gaps_keep_unknown_apart(self):
        for iso, entry in public('uninfo-countries-index.json').items():
            totals = entry['totals']
            if 'notReportedRows' in totals:
                none = [key for key, count in totals['notReportedRows'].items() if count == totals['rows']]
                self.assertEqual(totals.get('notReported', []), none, iso)
        for group in json.loads((ROOT / 'public/data/uninfo-sdgs.json').read_text()).values():
            for iso in group['top_underfunded']:
                missing = set(group['countries'][iso].get('notReported', []))
                self.assertFalse(missing & {'required', 'available'}, iso)


if __name__ == '__main__':
    unittest.main()
