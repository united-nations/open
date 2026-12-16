"""Narrow source-evidenced exceptions recorded by the September 2026 audit.

The immutable release is never edited. Keep printed source inconsistencies;
only superseded controls and independently verified missing detail are repaired.
"""
import json
from pathlib import Path
from urllib.parse import quote


PDF_REVIEWS = json.loads(
    (Path(__file__).resolve().parents[1] / "data/ppb-reviewed-pdf-pages.json")
    .read_text(encoding="utf-8")
)
PDF_PAGE_REVIEWS = {row["citationId"]: row for row in PDF_REVIEWS["corrections"]}


def correct_verified_pdf_pages(citations):
    """Reviewed physical pages in the final A/81/6 (Sect. 1) PDF.

    Table 1.44 begins on p34, but its OA/XB rows continue on p35.
    The resident coordinator regular-budget table 1.145 is on p137;
    p139 instead contains the separate special-purpose trust-fund table.
    Bind these corrections to released DOCX table identities and row labels,
    never to an inferred offset or a similarly named table in another edition.
    """
    prefix = 'ppb2027:A_81_6 (SECT. 1) PRELIMINARY|word/document.xml|'
    reviewed = {
        prefix + 't0054': (35, '(2) Other assessed', {'Executive direction and management', 'Subtotal, 2'}),
        prefix + 't0055': (35, '(3) Extrabudgetary', {'Executive direction and management', 'Subtotal, 3', 'Total (1+2+3)'}),
        prefix + 't0195': (137, 'Evolution of financial resources by object of expenditure', {'Grants and contributions', 'Total'}),
    }
    for citation in citations:
        review = PDF_PAGE_REVIEWS.get(citation.get("citationId"))
        if (
            review
            and citation.get("rowLabel") == review["rowLabel"]
            and (citation.get("pdfUrl") or "").split("#", 1)[0] == review["pdfUrl"]
            and " › ".join(str(item) for item in citation.get("headerPath", [])) == review["columnHeader"]
        ):
            citation.update(
                pdfPage=review["correctPage"], pdfPages=[review["correctPage"]],
                pdfPageScope="row", pageStatus="located",
                pageLocatedBy="reviewed_final_pdf_row",
            )
            continue
        match = reviewed.get(citation.get('tableId'))
        if not match:
            continue
        page, title, rows = match
        if citation.get('tableTitle') != title or citation.get('rowLabel') not in rows:
            continue
        citation.update(pdfPage=page, pdfPages=[page], pdfPageScope='row',
                        pageStatus='located', pageLocatedBy='reviewed_final_pdf_row')


def correct_ola_year(financial):
    """A/76/6 Sect.8 table 8.32 says 2021 in its 2022 estimate header.

    Table 8.34 (p57) and the adjacent OA/XB headers establish the intended year.
    Bind only this physical table/column; preserve the erroneous printed header.
    """
    citations = {c['citationId']: c for c in financial['citations']}
    for observation in financial['observations']:
        c = citations.get(observation.get('citationId'), {})
        if (c.get('tableId') == 'ppb2022:A_76_6 (SECT. 8)|word/document.xml|t0046'
                and c.get('column') == 8
                and observation['lens'].get('dataYear') == 2021):
            observation['lens']['dataYear'] = 2022
            c['pdfPage'] = 54
            c['pageStatus'] = 'located'
            c['tableTitle'] = 'Table 8.32 — source header says 2021; intended 2022 confirmed by Table 8.34'


def reference(symbol, page, row, year, table):
    return {'symbol': symbol, 'url': f'https://documents.un.org/api/symbol/access?s={quote(symbol, safe="")}&l=en&t=pdf#page={page}',
            'pdfPage': page, 'pdfPageScope': 'row', 'pageStatus': 'located',
            'rowLabel': row, 'columnHeader': f'{year} estimate (before recosting)',
            'tableTitle': table, 'label': 'regular budget'}


def reviewed_reference(financial, citation_source, identity, year, measure, row_label, page):
    matches = [row for row in financial['observations'] if row['observationId'] == identity]
    if len(matches) != 1:
        raise ValueError(f'Expected one reviewed budget observation for {identity}, found {len(matches)}')
    observation = matches[0]
    lens = observation['lens']
    if (lens['dataYear'], lens['measure'], lens['fundingSource'], lens['currency']) != (
        year, measure, 'regular_budget', 'USD'
    ):
        raise ValueError(f'Unexpected budget lens for {identity}')
    citation = next(row for row in financial['citations'] if row['citationId'] == observation['citationId'])
    if citation['rowLabel'] != row_label:
        raise ValueError(f'Unexpected budget row label for {identity}')
    source = citation_source({
        **citation, 'pdfPage': page, 'pdfPageScope': 'row', 'pageStatus': 'located',
        'pageLocatedBy': 'reviewed_final_pdf_row',
    })
    amount = int(observation['money']['amountExact'])
    return amount, {
        **source, 'label': 'Regular budget', 'operand': {'amount': amount, 'currency': 'USD'},
    }


# Printed subtotals that differ from the sum of their printed rows (owner
# decision B6, revised: show what the documents print and link there; no
# reader-facing note). Every node keeps its printed value. The build lists each
# case: a new or changed difference fails check_tree / the breakdown check.
# Signed as parent minus children. (metric, year, node id) -> difference.
#  - Programme-of-work subtotals with source arithmetic errors (harness
#    SOURCE_ARITH); the printed Total above them agrees with the rows, so the
#    wrapper above differs by the opposite amount.
#  - Corr.1 S24 subtotal kept while its rows changed; section 1 LDC travel line.
# Programme-of-work subtotals with source arithmetic errors: (metric, year,
# node id) -> printed subtotal. The node keeps it; generated roll-ups above it
# keep the sum of the rows, which is what the printed Total above prints.
REVIEWED_SUBTOTAL_ERRORS = {
    ('proposed', 2022, 'section-29G~section-wide-allocations~programme-of-work'): 15531300,
    ('proposed', 2025, 'section-29D~section-wide-allocations~programme-of-work'): 14469400,
    ('proposed', 2027, 'section-5~department-of-peace-operations~programme-of-work'): 6090100,
    ('proposed', 2026, 'section-3~department-of-political-and-peacebuilding-affairs~programme-of-work'): 103318100,
    ('proposed', 2027, 'section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62~programme-of-work'): 191643200,
    ('expenditure', 2024, 'section-5~department-of-peace-operations~programme-of-work'): 5248900,
}

# Generated wrappers whose printed table Total ("Subtotal, 1") agrees with
# the rows rather than with the printed subtotal below it: the wrapper cites
# that Total, so the source overlay links to it. (metric, year, wrapper id) ->
# (cell, release measure, row label, physical PDF page).
PARENT_BINDINGS = {
    ('proposed', 2022, 'section-29G~section-wide-allocations'): (
        'ppb2022:A_76_6 (SECT. 29G)|word/document.xml|t0020|r0010|c0008', 'estimate_before_recosting', 'Subtotal, 1', 31),
    ('proposed', 2025, 'section-29D~section-wide-allocations'): (
        'ppb2025:A_79_6 (SECT. 29D)|word/document.xml|t0020|r0012|c0008', 'estimate_before_recosting', 'Subtotal, 1', 25),
}

# Printed subtotal cells that the release does not bind (it shows the sum of
# the rows there). (metric, year, node id) -> (cell, release measure, row
# label, physical PDF page).
SUBTOTAL_BINDINGS = {
    ('proposed', 2026, 'section-3~department-of-political-and-peacebuilding-affairs~programme-of-work'): (
        'ppb2026:A_80_6 (SECT. 3)|word/document.xml|t0045|r0013|c0008', 'estimate', 'Subtotal, C', 47),
    ('proposed', 2027, 'section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62~programme-of-work'): (
        'ppb2027:A_81_6 (SECT. 24)|word/document.xml|t0045|r0010|c0008', 'proposed', 'Subtotal, C', 50),
    ('expenditure', 2024, 'section-5~department-of-peace-operations~programme-of-work'): (
        'ppb2026:A_80_6 (SECT. 5)|word/document.xml|t0022|r0010|c0001', 'expenditure', 'Subtotal, C', 27),
}

REVIEWED_SOURCE_DIFFERENCES = {
    ('proposed', 2022, 'section-29G~section-wide-allocations~programme-of-work'): 18000,
    ('proposed', 2022, 'section-29G~section-wide-allocations'): -18000,
    ('proposed', 2025, 'section-29D~section-wide-allocations~programme-of-work'): -110300,
    ('proposed', 2025, 'section-29D~section-wide-allocations'): 110300,
    ('proposed', 2027, 'section-5~department-of-peace-operations~programme-of-work'): 9000,
    ('proposed', 2027, 'section-5~department-of-peace-operations'): -9000,
    ('proposed', 2025, 'section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62~programme-of-work'): 861200,
    ('proposed', 2025, 'section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62'): -861200,
    ('approved', 2024, 'section-1'): 10000,
    ('proposed', 2026, 'section-3~department-of-political-and-peacebuilding-affairs~programme-of-work'): -156100,
    ('proposed', 2026, 'section-3~department-of-political-and-peacebuilding-affairs'): 156100,
    ('proposed', 2027, 'section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62~programme-of-work'): 180000,
    ('proposed', 2027, 'section-24~office-of-the-united-nations-high-commissioner-for-h-36b5a62'): -180000,
}


# Same tolerance as check_tree in 12-export_budget_json.py and the frontend.
ROUNDING_TOLERANCE = 5000


def _fmt(amount):
    return f'${amount:,}'


# Section 8 regular budget: the Introduction prints a section total that
# includes subventions to the special courts; the fascicle schedules, from
# which the tree is built, do not itemize them. Values read from the DOCX by
# the independent review harness (CONTROL vs_introduction).
# (metric, year) -> (section value in the tree, Introduction value, document).
# Expenditure years: data/ppb-introduction-expenditure-controls.json.
# (metric, year) -> (tree value, Introduction value, document, table, pdf page,
# Introduction total of the regular budget).
# Checked for every approved and proposed year (F07); only these differ.
SECTION8_INTRODUCTION_CONTROLS = {
    ('approved', 2022): (58331100, 64331100, 'A/77/6 (Introduction)', 'Table 2', 11, 3121651000),
    # 2,968,000: Special Tribunal for Lebanon subvention for 2023.
    ('approved', 2023): (60838700, 63806700, 'A/78/6 (Introduction)', 'Table 2', 13, 3396308300),
}
INTRODUCTION_EXPENDITURE_CONTROLS = json.loads(
    (Path(__file__).resolve().parent.parent / 'data' / 'ppb-introduction-expenditure-controls.json').read_text()
)
SECTION8_SUBVENTIONS = (
    'The fascicle schedules do not itemize the difference: the Introduction includes the '
    'subventions to the special courts and tribunals in this section.'
)


def _add_note(node, note):
    node['note'] = f"{node['note']} {note}" if node.get('note') else note


def disclose_introduction_expenditure_differences(payload):
    """controlDifference and a note where the Introduction prints another expenditure total.

    The tree is built from the section fascicles. The Introduction of a later
    budget prints the same year's expenditure by section; where the two differ
    by more than $1,000 the node keeps the fascicle amount and records the
    printed control. The reviewed differences are fixed: a change stops the export.
    """
    year = str(payload['meta']['year'])
    fascicle = INTRODUCTION_EXPENDITURE_CONTROLS['fascicleControls'].get(year)
    if fascicle:
        section = next(n for n in payload['nodes'] if n['id'] == f"section-{fascicle['section']}")
        _add_note(section, (
            f"Regular budget: {fascicle['symbol']}, {fascicle['table']} (p. {fascicle['pdfPage']}), prints "
            f"{fascicle['column']} of {_fmt(fascicle['amount'])} for the {fascicle['label']}. "
            'The section schedules from which these units come do not include it, so it is not shown here.'
        ))
    control = INTRODUCTION_EXPENDITURE_CONTROLS['years'].get(year)
    if not control:
        return
    nodes = {n['id']: n for n in payload['nodes']}
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    printed = {f'section-{code}': amount for code, amount in control['sections'].items()}
    printed[root['id']] = control['whole']
    found = {}
    for node_id, amount in printed.items():
        node = nodes[node_id]
        tree_value = node['values'].get('regular_budget')
        if tree_value is None or abs(amount - tree_value) > 1000:
            key = 'whole' if node is root else node_id.removeprefix('section-')
            found[key] = None if tree_value is None else amount - tree_value
    if found != control['reviewedDifferences']:
        raise ValueError(
            f"Expenditure {year}: Introduction differences changed: {found} != {control['reviewedDifferences']}"
        )
    where = f"{control['symbol']}, {control['table']}, column \"{control['column']}\""
    for key, difference in found.items():
        node = root if key == 'whole' else nodes[f'section-{key}']
        page = control['wholePdfPage'] if key == 'whole' else control['sectionPdfPages'][key]
        amount = control['whole'] if key == 'whole' else control['sections'][key]
        node['controlDifference'] = {
            'control': where, 'pdfPage': page, 'printedAmount': amount, 'difference': difference,
        }
        direction = 'more' if difference > 0 else 'less'
        note = (
            f"Regular budget: the Introduction ({where}, p. {page}) prints {_fmt(amount)}, "
            f"{_fmt(abs(difference))} {direction} than the amount shown here, which comes from the "
            'section fascicles.'
        )
        if key == '8':
            note += ' ' + SECTION8_SUBVENTIONS
        _add_note(node, note)


EDITION_2020_CONTROLS = json.loads(
    (Path(__file__).resolve().parent.parent / 'data' / 'ppb-2020-schedule2-controls.json').read_text()
)
# Reviewed outcome of the 2020 edition against Schedule 2 of A/74/6
# (Introduction): sections the release does not draw, and sections it draws
# only in part, by stage. A change stops the export.
EDITION_2020_ABSENT = ('6', '13', '29A', '29B', '29C')
EDITION_2020_PARTIAL = {
    'expenditure': ('1', '3', '5', '8', '18', '24'),
    'approved': ('1', '3', '5', '18', '24'),
    'proposed': ('1', '3', '5', '18', '23', '24'),
}
EDITION_2020_SECTION3_LABEL = (
    'Special political missions in A/74/6 (Sect. 3)/Add.2-4 and Add.7, '
    'less the units drawn separately (calculated balance)'
)


def _shift_amount(node, metric, delta):
    """Move every stored copy of a node's regular-budget amount by delta."""
    node['amount'] += delta
    # values and metricValues[metric] can be one dict: move each dict once.
    for values in {id(v): v for v in (node['values'], node['metricValues'][metric])}.values():
        values['regular_budget'] += delta
    if 'metricAmounts' in node:
        node['metricAmounts'][metric] += delta
    for key in ('allSourcesAmount', 'fundingBreakdownTotal'):
        if key in node:
            node[key] += delta
    for key in ('regular_budget', 'total_all_sources'):
        row = node.get('breakdowns', {}).get(key)
        if row and row.get('childAmount') is not None:
            row['childAmount'] += delta


def apply_edition_2020_controls(payload, metric):
    """Make the 2020-edition files (A/74/6) true against Schedule 2.

    1. Section 34: the release takes the section total from Table 34.6, the
       gross jointly financed budget, and shows the excess over the regular
       budget (Table 34.5, the units drawn) as an unitemized remainder.
       Schedule 2 prints the Table 34.5 amount; the remainder goes and the
       section shows the regular budget.
    2. Section 3: the unitemized tile is a calculated balance of the special
       political mission tables that the release sums; the label says so.
    3. Sections that Schedule 2 prints but the release does not draw, or
       draws only in part, are listed in meta (printed amount, page, reason)
       and carry controlDifference. The file is partial. The published total
       plus these amounts must equal the sum of the printed sections, and
       that sum the printed total (rounding: $1,000 at most).
    """
    controls = EDITION_2020_CONTROLS
    if payload['meta']['year'] != controls['years'][metric] or payload['meta'].get('sourceEdition') != 2020:
        return
    nodes = {n['id']: n for n in payload['nodes']}
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    symbol, table, column = controls['symbol'], controls['table'], controls['columns'][metric]
    year = payload['meta']['year']

    def source(row, page, amount):
        return {
            'symbol': symbol, 'url': f"{controls['url']}#page={page}", 'pdfPage': page,
            'pdfPageScope': 'row', 'pageStatus': 'located', 'pageLocatedBy': 'reviewed_final_pdf_row',
            'rowLabel': row, 'columnHeader': column, 'tableTitle': table, 'label': 'Regular budget',
            'operand': {'amount': amount, 'currency': 'USD'},
        }

    # 1. Section 34.
    section = nodes['section-34']
    remainder = nodes.pop('section-34~lower-level-allocation-not-itemized')
    printed34 = controls['sections']['34'][metric]
    drawn = [n for n in nodes.values() if n['parentId'] == 'section-34']
    if (len(drawn) != 1 or drawn[0]['amount'] != printed34
            or section['amount'] - remainder['amount'] != printed34
            or any(n['parentId'] == remainder['id'] for n in nodes.values())):
        raise ValueError(f'{metric} {year}: Section 34 no longer matches the Table 34.6 pattern')
    payload['nodes'].remove(remainder)
    coverage = payload['meta']['metricCoverage']
    coverage['budgetUnits'] -= 1
    coverage['byMetric'][metric] -= 1
    delta = -remainder['amount']
    old_cells = {
        row.get('sourceCellId')
        for row in section.get('metricSources', {}).get(metric, {}).get('regular_budget', [])
    } - {None}
    printed_source = source('34. Safety and security', 59, printed34)
    node = section
    while node:
        _shift_amount(node, metric, delta)
        # Ancestors cite the section total as an operand: cite Schedule 2.
        rows = node.get('metricSources', {}).get(metric, {}).get('regular_budget', [])
        for index, row in enumerate(rows):
            if row.get('sourceCellId') in old_cells:
                rows[index] = {**printed_source, 'label': row['label']}
        node = nodes.get(node['parentId'])
    section['metricSources'] = {metric: {'regular_budget': [printed_source]}}
    section['basis'] = 'printed'
    _add_note(section, (
        f'Regular budget only (A/74/6 (Sect. 34), Table 34.5). The source release took the section '
        f'total from Table 34.6, the gross budget of the jointly financed activities, which is '
        f'{_fmt(remainder["amount"])} higher; that excess is not regular budget and is not shown.'
    ))
    payload['meta']['total'] += delta
    payload['meta']['metrics'][metric]['total'] += delta

    # 2. Section 3 label.
    balance = nodes['section-3~lower-level-allocation-not-itemized']
    balance['label'] = EDITION_2020_SECTION3_LABEL
    _add_note(balance, (
        'Calculated: the totals of the mission tables in A/74/6 (Sect. 3)/Add.2, Add.3, Add.4 and '
        'Add.7, less the Department of Political and Peacebuilding Affairs and the shared '
        'allocations, which are shown as their own tiles. It is not one printed allocation.'
    ))

    # 3. Coverage against Schedule 2.
    absent, partial = [], []
    for code, printed in controls['sections'].items():
        node = nodes.get(f'section-{code}')
        amount = printed[metric]
        shown = node['values'].get('regular_budget') if node else None
        if shown == amount:
            continue
        where = {'symbol': symbol, 'table': table, 'column': column, 'pdfPage': printed['pdfPage']}
        if shown is None:
            absent.append(code)
            item = next((o for o in payload['meta']['omitted']
                         if o['kind'] == 'section' and o['code'] == code), None)
            if item is None:
                item = {'kind': 'section', 'code': code, 'parentId': printed['parentId'],
                        'label': printed['label'], 'values': {}}
                payload['meta']['omitted'].append(item)
            if item['parentId'] != printed['parentId']:
                raise ValueError(f"{metric} {year}: omitted section {code} is not in {printed['parentId']}")
            item['printedAmount'] = amount
            item['control'] = where
            item['reason'] = (
                f'Schedule 2 prints a dash (nil): the department did not exist in {year}.'
                if amount == 0 else
                f'The source release draws no amount for this section; Schedule 2 prints {_fmt(amount)}.'
            )
            continue
        partial.append(code)
        difference = amount - shown
        node['controlDifference'] = {
            'control': f'{symbol}, {table}, column "{column}"', 'pdfPage': printed['pdfPage'],
            'printedAmount': amount, 'difference': difference,
        }
        _add_note(node, (
            f'Regular budget: the Introduction ({symbol}, Schedule 2, p. {printed["pdfPage"]}) prints '
            f'{_fmt(amount)} for this section, {_fmt(difference)} more than the units the source '
            'release draws. The difference is not itemized here.'
        ))
    if tuple(absent) != EDITION_2020_ABSENT or tuple(partial) != EDITION_2020_PARTIAL[metric]:
        raise ValueError(f'{metric} {year}: Schedule 2 coverage changed: absent {absent}, partial {partial}')

    printed_sections = sum(x[metric] for x in controls['sections'].values())
    printed_whole = controls['whole'][metric]
    omitted_amount = sum(controls['sections'][code][metric] for code in absent)
    partial_amount = sum(nodes[f'section-{code}']['controlDifference']['difference'] for code in partial)
    if root['amount'] + omitted_amount + partial_amount != printed_sections:
        raise ValueError(f'{metric} {year}: published, omitted and partial amounts do not add to Schedule 2')
    if abs(printed_sections - printed_whole) > 1000:
        raise ValueError(f'{metric} {year}: Schedule 2 sections do not add to its total')
    root['controlDifference'] = {
        'control': f'{symbol}, {table}, column "{column}"', 'pdfPage': controls['whole']['pdfPage'],
        'printedAmount': printed_whole, 'difference': printed_whole - root['amount'],
    }
    _add_note(root, (
        f'Regular budget: the Introduction ({symbol}, Schedule 2, p. {controls["whole"]["pdfPage"]}) '
        f'prints {_fmt(printed_whole)}. This file draws {_fmt(root["amount"])}: the source release leaves '
        f'out {len(absent)} sections and draws {len(partial)} only in part.'
    ))
    meta = payload['meta']
    meta['partial'] = True
    meta['incompleteSections'] = [
        {
            'code': code, 'id': f'section-{code}', 'label': controls['sections'][code]['label'],
            'publishedAmount': nodes[f'section-{code}']['amount'],
            'printedAmount': controls['sections'][code][metric],
            'difference': nodes[f'section-{code}']['controlDifference']['difference'],
            'control': {'symbol': symbol, 'table': table, 'column': column,
                        'pdfPage': controls['sections'][code]['pdfPage']},
            'reason': 'The source release draws only part of the units of this section.',
        }
        for code in partial
    ]
    meta['printedControl'] = {
        'symbol': symbol, 'table': table, 'column': column, 'pdfPage': controls['whole']['pdfPage'],
        'printedAmount': printed_whole, 'printedSectionsAmount': printed_sections,
        'publishedAmount': root['amount'], 'omittedAmount': omitted_amount,
        'incompleteDifference': partial_amount,
    }
    warning = (
        f'This file is incomplete: against Schedule 2 of {symbol} ({_fmt(printed_whole)}), the source '
        f'release leaves out sections {", ".join(absent)} and draws sections {", ".join(partial)} only '
        'in part. meta.omitted and meta.incompleteSections list the printed amounts.'
    )
    meta['scopeWarning'] = f"{meta['scopeWarning']} {warning}" if metric == 'expenditure' else warning
    meta['sourceNote'] = meta['scopeWarning']
    if metric != 'expenditure':
        meta['scopeLabel'] = f"{meta['scopeLabel']} (incomplete)"


def mark_schedule2_incomplete(payload):
    """Sections drawn only in part, and the parts and whole above them or
    above an omitted section, are 'incomplete', whatever their children add to."""
    nodes = {n['id']: n for n in payload['nodes']}
    starts = [item['id'] for item in payload['meta'].get('incompleteSections', [])]
    starts += [item['parentId'] for item in payload['meta'].get('omitted', [])
               if item['kind'] == 'section' and item.get('printedAmount')]
    for node_id in starts:
        while node_id:
            nodes[node_id]['completeness'] = 'incomplete'
            node_id = nodes[node_id]['parentId']


def disclose_section8_introduction_difference(payload, metric):
    """Note on Section 8 where the Introduction total includes un-itemized subventions.

    The amount in the tree is not changed (DECISIONS P2 is open): the node
    gets a note and a controlDifference record. A changed tree value stops
    the export, so that the reviewed list is checked again.
    """
    control = SECTION8_INTRODUCTION_CONTROLS.get((metric, payload['meta']['year']))
    if not control:
        return
    tree_value, printed, symbol, table, page, printed_whole = control
    section = next(n for n in payload['nodes'] if n['id'] == 'section-8')
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    if section['values'].get('regular_budget') != tree_value:
        raise ValueError(
            f"Section 8 {metric} {payload['meta']['year']}: regular budget "
            f"{section['values'].get('regular_budget')} is not the reviewed {tree_value}"
        )
    difference = printed - tree_value
    if root['values'].get('regular_budget') + difference != printed_whole:
        raise ValueError(f"{metric} {payload['meta']['year']}: the total differs from the Introduction by more than Section 8")
    where = f'{symbol}, {table}'
    section['controlDifference'] = {'control': where, 'pdfPage': page, 'printedAmount': printed, 'difference': difference}
    root['controlDifference'] = {'control': where, 'pdfPage': page, 'printedAmount': printed_whole, 'difference': difference}
    _add_note(section, (
        f'Regular budget: the Introduction ({where}, p. {page}) prints {_fmt(printed)} for this section, '
        f'{_fmt(difference)} more than the units shown. ' + SECTION8_SUBVENTIONS
    ))
    _add_note(root, (
        f'Regular budget: the Introduction ({where}, p. {page}) prints {_fmt(printed_whole)}, '
        f'{_fmt(difference)} more than the amount shown: the Section 8 subventions (see Section 8).'
    ))


# Reviewed basis notes on single figures: what the printed amount includes.
# (metric, year, node id) -> (note, symbol, pdf page).
SECTION33_MAJOR_CONSTRUCTION = 'section-33~section-special-purpose-allocations~major-construction-projectsb'
REVIEWED_BASIS_NOTES = {
    ('approved', 2022, 'section-3~special-political-missions~unama-and-unami~unama'): (
        'The 2022 appropriation shown ($44,900) is only the UNAMA share of the additional resources '
        'for the ICSC decisions (resolution 76/246 A, section XIV). For 2022 the General Assembly '
        'approved a commitment authority of $107,636,800 for UNAMA in resolution 76/246 A, not an '
        'appropriation (table 5, footnote c, and paragraph before it).',
        'A/77/6 (Sect. 3)/Add.1', 31,
    ),
    **{
        ('proposed', year, SECTION33_MAJOR_CONSTRUCTION): (
            f'The table prints a dash for this row: indicative {"amounts" if year < 2027 else "proposed resources"} '
            f'for {year} for the major construction projects are in the annex of this section, for '
            'information purposes only (footnote b). They are not part of the proposed amount.',
            symbol, page,
        )
        for year, symbol, page in (
            (2022, 'A/76/6 (Sect. 33)', 5), (2023, 'A/77/6 (Sect. 33)', 4),
            (2024, 'A/78/6 (Sect. 33)', 4), (2025, 'A/79/6 (Sect. 33)', 5),
            (2026, 'A/80/6 (Sect. 33)', 6), (2027, 'A/81/6 (Sect. 33)', 4),
        )
    },
    ('expenditure', 2025, 'section-1~resident-coordinator-system'): (
        'Includes expenditure of $53 million under the commitment authority of General Assembly '
        'resolution 79/258 A (commitments not exceeding $53 million for the resident coordinator '
        'system in 2025), not under an appropriation.',
        'A/81/6 (Sect. 1)', 137,
    ),
}


def add_basis_notes(payload, metric):
    for (target_metric, year, node_id), (text, symbol, page) in REVIEWED_BASIS_NOTES.items():
        if (target_metric, year) != (metric, payload['meta']['year']):
            continue
        node = next(n for n in payload['nodes'] if n['id'] == node_id)
        node['basisNote'] = {'text': text, 'symbol': symbol, 'pdfPage': page}


# Proposed Sect. 3: the special political missions addenda print one
# requirements column per mission, with no before/after recosting split. The
# exporter uses it next to the edition basis of the other rows. The
# Introduction prints the same total, so it counts the mission requirements on
# the edition basis. (edition) -> (node id, amount, symbol, table, column, pdf page).
SECTION3_PROPOSED_BASIS = {
    # Edition 2020: the source set has no Introduction (A/74/6), so there is
    # no printed control; the rows are labelled only.
    2020: None,
    2021: ('section-3', 769777700, 'A/75/6 (Introduction)', 'Schedule 2', '2021 estimate (after recosting)', 63),
    2022: ('section-3', 793298400, 'A/76/6 (Introduction)', 'Table 2', '2022 estimate (before recosting)', 20),
    2023: ('section-3', 835382200, 'A/77/6 (Introduction)', 'Table 2', '2023 estimate (before recosting)', 11),
    2024: ('section-3', 851187100, 'A/78/6 (Introduction)', 'Table 2', '2024 estimate (before recosting)', 13),
    2025: ('section-3', 843173800, 'A/79/6 (Introduction)', 'Table 2', '2025 estimate (before recosting)', 11),
    2026: ('section-3', 778071600, 'A/80/6 (Introduction)', 'Table 2', '2026 estimate', 11),
    2027: ('section-3~special-political-missions', 422671000, 'A/81/6 (Introduction)', 'Table 2', '2027 estimate', 12),
}


def label_section3_requirements_basis(payload, metric):
    if metric != 'proposed':
        return
    edition = payload['meta']['edition']
    rows = [
        n['id'] for n in payload['nodes']
        if any('equirement' in (source.get('columnHeader') or '')
               for source in n.get('metricSources', {}).get('proposed', {}).get('regular_budget', []))
    ]
    if edition not in SECTION3_PROPOSED_BASIS:
        if rows:
            raise ValueError(f'Proposed {edition}: {len(rows)} requirements rows without a reviewed basis')
        return
    if not rows:
        raise ValueError(f'Proposed {edition}: no requirements rows in Section 3')
    if SECTION3_PROPOSED_BASIS[edition] is None:
        payload['meta']['basis']['requirementsRows'] = {
            'count': len(rows), 'measure': 'requirements', 'control': None,
            'note': ('Special political missions: the Sect. 3 addenda print one requirements column per '
                     'mission, with no before/after recosting split, and these rows use it. The source set '
                     'has no Introduction for this edition, so no printed total confirms the basis.'),
        }
        return
    node_id, amount, symbol, table, column, page = SECTION3_PROPOSED_BASIS[edition]
    node = next(n for n in payload['nodes'] if n['id'] == node_id)
    if node['values'].get('regular_budget') != amount:
        raise ValueError(
            f"Proposed {edition} {node_id}: {node['values'].get('regular_budget')} is not the "
            f"Introduction amount {amount}"
        )
    text = (
        'Special political missions: the Sect. 3 addenda print one requirements column per mission, '
        'with no before/after recosting split, and these rows use it. The Introduction '
        f'({table}, column "{column}") prints {_fmt(amount)} for this node, the amount shown: it '
        'counts the mission requirements on the same basis as the rest of the budget.'
    )
    node['basisNote'] = {'text': text, 'symbol': symbol, 'pdfPage': page}
    payload['meta']['basis']['requirementsRows'] = {
        'count': len(rows),
        'measure': 'requirements',
        'control': {'nodeId': node_id, 'symbol': symbol, 'table': table, 'column': column,
                    'pdfPage': page, 'amount': amount},
        'note': text,
    }


def bind_expenditure_subtotals(payload, financial, citation_source):
    """Show printed regular-budget expenditure subtotals that the release
    replaced with the sum of their rows (owner decision B6). The node shows the
    printed subtotal; its printed parent keeps the sum of the rows. Both
    differences are flagged so that check_tree lists them."""
    year = payload['meta']['year']
    nodes = {n['id']: n for n in payload['nodes']}
    for (metric, target_year, node_id), printed in REVIEWED_SUBTOTAL_ERRORS.items():
        if (metric, target_year) != ('expenditure', year):
            continue
        cell, measure, row_label, page = SUBTOTAL_BINDINGS[(metric, target_year, node_id)]
        amount, source = reviewed_reference(financial, citation_source, cell, year, measure, row_label, page)
        node = nodes[node_id]
        rows = [n for n in nodes.values() if n['parentId'] == node_id]
        rows_total = sum(n['values']['regular_budget'] for n in rows)
        if amount != printed or node['values'].get('regular_budget') != rows_total:
            raise ValueError(f'Reviewed expenditure subtotal changed for {node_id} in {year}')
        delta = printed - rows_total
        node['values']['regular_budget'] = printed
        node['metricValues']['expenditure'] = dict(node['values'])
        for key in ['amount', 'allSourcesAmount', 'fundingBreakdownTotal']:
            if key in node:
                node[key] += delta
        node['metricAmounts']['expenditure'] = node['amount']
        node['metricSources'].setdefault('expenditure', {})['regular_budget'] = [source]
        node['basis'] = 'printed'
        parent = nodes[node['parentId']]
        for target, sign in ((node, 1), (parent, -1)):
            for key in ['regular_budget', 'total_all_sources', 'selected_funding_sources']:
                record = target['breakdowns'][key]
                if target is parent:
                    record['childAmount'] += delta
                record['difference'] = sign * delta
                record['outcome'] = 'printed_source_discrepancy'


def apply_annual_exceptions(payload, metric, financial, citation_source):
    add_basis_notes(payload, metric)
    disclose_section8_introduction_difference(payload, metric)
    if metric == 'expenditure':
        disclose_introduction_expenditure_differences(payload)
        apply_edition_2020_controls(payload, metric)
        bind_expenditure_subtotals(payload, financial, citation_source)
        mark_schedule2_incomplete(payload)
        return
    year = payload['meta']['year']
    nodes = {n['id']: n for n in payload['nodes']}
    source_discrepancies = {}

    def set_amount(node, amount, sources=None):
        node['amount'] = amount
        node['values'] = {'regular_budget': amount}
        node['metricValues'] = {metric: dict(node['values'])}
        node['metricAmounts'] = {metric: amount}
        if sources:
            node['metricSources'] = {metric: {'regular_budget': sources}}
        else:
            node.pop('metricSources', None)

    if (metric, year) in (('approved', 2020), ('proposed', 2021)):
        measure, column = ('appropriation', 2) if metric == 'approved' else ('requirements', 4)
        amount, source = reviewed_reference(
            financial, citation_source,
            f'ppb2021:A_75_6 (SECT. 3)_ADD.1|word/document.xml|t0009|r0030|c{column:04d}',
            year, measure, 'Provision for the share of special political missions for the Regional Service Centre', 32,
        )
        siblings = [n for n in nodes.values() if n['parentId'] == 'section-3']
        if (any('regular_budget' not in n['values'] for n in siblings)
                or sum(n['amount'] for n in siblings) + amount != nodes['section-3']['amount']):
            raise ValueError(f'{year} Section 3 children do not reconcile with the printed support allocation')
        support = {
            'id': 'section-3~regional-service-centre-share', 'parentId': 'section-3',
            'tier': 'budget_unit', 'kind': 'allocation', 'code': None,
            'label': 'Regional Service Centre share for special political missions',
            'basis': 'printed', 'unitType': 'programme', 'role': 'source_node',
        }
        set_amount(support, amount, [source])
        payload['nodes'].append(support)
        coverage = payload['meta']['metricCoverage']
        coverage['budgetUnits'] += 1
        coverage['byMetric'][metric] += 1

    if metric == 'proposed' and year == 2021:
        # A/75/6 prints its proposed controls after recosting. The Sect. 31
        # grant tables (31.9, 31.17, 31.26) print the United Nations share
        # only before recosting; annex Table A.1 (pp. 42-43) prints it after
        # recosting. Bind the annex rows; the whole must then equal the
        # Introduction total after recosting (p. 66).
        cell = 'ppb2021:A_75_6 (SECT. 31)|word/document.xml|t0034|r{:04d}|c0010'
        shares = (
            ('section-31~international-civil-service-commission', 13, 'International Civil Service Commission', 42),
            ('section-31~joint-inspection-unit', 14, 'Joint Inspection Unit', 42),
            ('section-31~united-nations-system-chief-executives-board-for-coo-82b52a9', 15,
             'United Nations System Chief Executives Board for Coordination', 43),
        )
        section = nodes['section-31']
        if section['values'] or any(nodes[node_id]['values'] for node_id, *_ in shares):
            raise ValueError('Section 31 proposed 2021 already has a value; review the annex binding')
        for node_id, row, label, page in shares:
            amount, source = reviewed_reference(
                financial, citation_source, cell.format(row), year, 'estimate_after_recosting', label, page,
            )
            set_amount(nodes[node_id], amount, [source])
            nodes[node_id]['basis'] = 'printed'
        amount, source = reviewed_reference(
            financial, citation_source, cell.format(16), year, 'estimate_after_recosting', 'Total', 43,
        )
        if sum(nodes[node_id]['amount'] for node_id, *_ in shares) != amount:
            raise ValueError('Section 31 annex shares do not add to the annex total')
        set_amount(section, amount, [source])
        section['basis'] = 'printed'
        parent = section['parentId']
        while parent:
            ancestor = nodes[parent]
            set_amount(ancestor, sum(n['amount'] for n in nodes.values() if n['parentId'] == ancestor['id']))
            parent = ancestor['parentId']
        whole_amount, whole_source = reviewed_reference(
            financial, citation_source,
            'ppb2021:A_75_6 (INTRODUCTION)|word/document.xml|t0024|r0018|c0010',
            year, 'estimate_after_recosting', 'Total', 66,
        )
        if nodes['whole']['amount'] != whole_amount:
            raise ValueError(f"Proposed 2021 whole {nodes['whole']['amount']:,} differs from the Introduction total {whole_amount:,}")
        set_amount(nodes['whole'], whole_amount, [whole_source])
        nodes['whole']['basis'] = 'printed'

    if (metric, year) in (('approved', 2019), ('proposed', 2020)):
        # A/74/6 (Sect. 8): the section total in the exported tree is the
        # Office of Legal Affairs table total; it leaves out the two
        # investigative mechanisms that are units of the same section.
        # Table III (overview by entity) prints the section by entity. The
        # subventions to the Extraordinary Chambers in the Courts of Cambodia
        # and the Residual Special Court for Sierra Leone (2019: $10,037,000)
        # are not itemized in the fascicle schedules and stay out, as in the
        # other editions (DECISIONS P2 is open).
        section = nodes['section-8']
        units = [n for n in nodes.values() if n['parentId'] == 'section-8']
        if len(units) != 3 or any('regular_budget' not in n['values'] for n in units):
            raise ValueError(f'Unexpected Section 8 units in {year}')
        office = next(n for n in units if n['label'] == 'Office of Legal Affairs')
        if section['amount'] != office['amount']:
            raise ValueError(f'Section 8 {year} no longer uses the Office of Legal Affairs total')
        total = sum(n['amount'] for n in units)
        delta = total - section['amount']
        set_amount(section, total)
        section['basis'] = 'derived'
        if metric == 'approved':
            printed, subventions = 47395000, 10037000
            section['note'] = (
                f'Sum of the three units of the section. A/74/6 (Sect. 8), Table III, prints a 2019 '
                f'appropriation of {_fmt(printed)} for the section. That total also includes {_fmt(subventions)} '
                'for the Extraordinary Chambers in the Courts of Cambodia and the Residual Special Court for '
                'Sierra Leone, which the fascicle schedules do not itemize and which are not included here.'
            )
            section['controlDifference'] = {
                'control': 'A/74/6 (Sect. 8), Table III', 'printedAmount': printed,
                'difference': printed - total,
            }
        else:
            section['note'] = (
                'Sum of the three units of the section, after recosting. A/74/6 (Sect. 8), Table III, '
                f'prints the section only before recosting ({_fmt(58894100)}).'
            )
        parent = section['parentId']
        while parent:
            ancestor = nodes[parent]
            set_amount(ancestor, ancestor['amount'] + delta)
            parent = ancestor['parentId']

    for (target_metric, target_year, node_id), printed in REVIEWED_SUBTOTAL_ERRORS.items():
        if (target_metric, target_year) != (metric, year):
            continue
        node = nodes[node_id]
        rows = [n for n in nodes.values() if n['parentId'] == node_id]
        binding = SUBTOTAL_BINDINGS.get((target_metric, target_year, node_id))
        if binding:
            cell, measure, row_label, page = binding
            amount, source = reviewed_reference(financial, citation_source, cell, year, measure, row_label, page)
            if amount != printed or node['amount'] != sum(n['amount'] for n in rows):
                raise ValueError(f'Reviewed subtotal binding changed for {node_id} in {year}')
            set_amount(node, amount, [source])
        if node['amount'] != printed or not rows or any('regular_budget' not in n['values'] for n in rows):
            raise ValueError(f'Reviewed subtotal error changed for {node_id} in {year}')
        node['basis'] = 'printed'
        rows_total = sum(n['amount'] for n in rows)
        # Generated roll-ups above the subtotal added the printed subtotal;
        # give them the sum of the rows instead. Stop at the first parent that
        # is not such a roll-up: that printed total agrees with the rows.
        effective = {node_id: rows_total}
        delta = rows_total - printed
        parent = node['parentId']
        while parent:
            ancestor = nodes[parent]
            children_total = sum(effective.get(n['id'], n['amount'])
                                 for n in nodes.values() if n['parentId'] == parent)
            if ancestor['amount'] != children_total - delta:
                break
            set_amount(ancestor, children_total)
            effective[parent] = children_total
            parent = ancestor['parentId']

    for (target_metric, target_year, node_id), binding in PARENT_BINDINGS.items():
        if (target_metric, target_year) != (metric, year):
            continue
        cell, measure, row_label, page = binding
        amount, source = reviewed_reference(financial, citation_source, cell, year, measure, row_label, page)
        if nodes[node_id]['amount'] != amount:
            raise ValueError(f'Printed Total changed for {node_id} in {year}')
        set_amount(nodes[node_id], amount, [source])
        nodes[node_id]['basis'] = 'printed'

    for (target_metric, target_year, node_id), difference in REVIEWED_SOURCE_DIFFERENCES.items():
        if (target_metric, target_year) == (metric, year):
            source_discrepancies[node_id] = difference

    if metric == 'proposed' and year == 2027:
        controls = (
            ('11', 't0021|r0009', 22, 164100, -164100),
            ('29E', 't0035|r0011', 25, 180700, -181700),
            ('30', 't0018|r0010', 18, 347000, -347000),
        )
        rollups = set()
        for section, cell, page, section_difference, programme_difference in controls:
            amount, source = reviewed_reference(
                financial, citation_source,
                f'ppb2027:A_81_6 (SECT. {section})|word/document.xml|{cell}|c0008',
                year, 'proposed', 'Subtotal, 1', page,
            )
            section_id = f'section-{section}'
            wrapper_id = f'{section_id}~section-wide-allocations'
            section_node, wrapper = nodes[section_id], nodes[wrapper_id]
            if (wrapper['role'] != 'section_scope'
                    or [n['id'] for n in nodes.values() if n['parentId'] == section_id] != [wrapper_id]):
                raise ValueError(f'{section_id} no longer has a single section-wide allocation')
            for node in (section_node, wrapper):
                set_amount(node, amount, [source])
                node['basis'] = 'printed'
            programme_id = f'{wrapper_id}~programme-of-work'
            source_discrepancies[wrapper_id] = section_difference
            source_discrepancies[programme_id] = programme_difference
            parent = section_node['parentId']
            while parent:
                rollups.add(parent)
                parent = nodes[parent]['parentId']
        for node in reversed(payload['nodes']):
            if node['id'] in rollups:
                set_amount(node, sum(n['amount'] for n in nodes.values() if n['parentId'] == node['id']))
                # Inherit citations again from the corrected section controls.
                node.pop('metricSources', None)

    if metric == 'proposed' and year == 2025:
        node = nodes['section-24']
        # The original A/79/6 (Sect. 24) total; Corr.1 Annex III lowers it by
        # $861,200. Stop if the release value is no longer the one replaced.
        if node['amount'] != 241071400:
            raise ValueError(f"Section 24 proposed 2025 is {node['amount']:,}, not the reviewed 241,071,400")
        delta = 240210200 - node['amount']
        source = reference('A/79/6 (Sect. 24)/Corr.1', 9, 'Total', 2025, 'Annex III')
        source['operand'] = {'amount': 240210200, 'currency': 'USD'}
        set_amount(node, 240210200, [source])
        node['note'] = 'Corrected explicit section control from corrigendum Annex III.'
        # Part/root are calculated rollups, not independent source controls.
        parent = node['parentId']
        while parent:
            ancestor = nodes[parent]
            set_amount(ancestor, ancestor['amount'] + delta)
            ancestor['note'] = 'Calculated rollup incorporating the corrected section 24 control (Corr.1 Annex III).'
            parent = ancestor['parentId']
    if metric == 'proposed' and year == 2024:
        wrapper = nodes['section-33~section-special-purpose-allocations']
        parent = nodes[wrapper['id'] + '~information-and-communications-technology']
        identity = parent['id'] + '~conferencing-infrastructure-and-equipment'
        source = reference('A/78/6 (Sect. 33)', 4, 'Conferencing infrastructure and equipment', 2024, 'Table 33.1')
        source['operand'] = {'amount': 3500000, 'currency': 'USD'}
        node = {'id': identity, 'parentId': parent['id'], 'tier': 'detail', 'kind': 'allocation',
                'code': None, 'label': 'Conferencing infrastructure and equipment', 'basis': 'printed',
                'completeness': 'complete', 'note': 'New proposed allocation; no historical expenditure is inferred.'}
        set_amount(node, 3500000, [source])
        if identity not in nodes:
            payload['nodes'].append(node)
            set_amount(parent, parent['amount'] + 3500000)
            set_amount(wrapper, wrapper['amount'] + 3500000)
        parent['note'] = 'Includes the new conferencing allocation printed in Table 33.1.'

    if (metric, year) in (('approved', 2026), ('proposed', 2027)) and 'section-8' in nodes:
        # Section 8 Annex III p. 91 excludes the two courts from the
        # non-expenditure columns. Their expenditure residual has no approved
        # or proposed value: the three offices already add to the section.
        courts_id = 'section-8~extraordinary-chambers-in-the-courts-of-cambodia-and-efd2f77'
        courts = nodes.pop(courts_id)
        section = nodes['section-8']
        section_total = 62281400 if metric == 'approved' else 64471200
        siblings = [n for n in nodes.values() if n['parentId'] == section['id']]
        if (
            len(siblings) != 3
            or any(n['parentId'] == courts_id for n in nodes.values())
            or courts['values']
            or sum(n['amount'] for n in siblings) != section_total
        ):
            raise ValueError(f'Unexpected Section 8 projection in {year}')
        payload['nodes'].remove(courts)
        coverage = payload['meta']['metricCoverage']
        coverage['budgetUnits'] -= 1
        coverage['byMetric'][metric] -= 1
        source = reference('A/81/6 (Sect. 8)', 91, 'Total', year, 'Annex III')
        source['columnHeader'] = f'{year} {metric}'
        source['operand'] = {'amount': section_total, 'currency': 'USD'}
        set_amount(section, section_total, [source])
        section['basis'] = 'printed'
        parts = {section['parentId']}

        # Table 33.1 p. 4 has printed controls for both stages. In the approved
        # column the safety subtotal exceeds its itemized rows by $19,600.
        section_id = 'section-33'
        wrapper_id = section_id + '~section-special-purpose-allocations'
        safety_id = wrapper_id + '~safety-and-security'
        column = 'c0002' if metric == 'approved' else 'c0008'
        for row, label, ids in [
            ('r0036', 'Subtotal', [safety_id]),
            ('r0041', 'Total', [section_id, wrapper_id]),
        ]:
            amount, source = reviewed_reference(
                financial, citation_source,
                f'ppb2027:A_81_6 (SECT. 33)|word/document.xml|t0002|{row}|{column}',
                year, 'appropriation' if metric == 'approved' else 'proposed', label, 4,
            )
            for node_id in ids:
                if metric == 'proposed' and nodes[node_id]['amount'] != amount:
                    raise ValueError(f'{node_id} proposed amount differs from the printed control')
                set_amount(nodes[node_id], amount, [source])
                nodes[node_id]['basis'] = 'printed'
        if metric == 'approved':
            source_discrepancies[safety_id] = 19600
        parts.add(nodes[section_id]['parentId'])

        for part in parts:
            sections = [n for n in nodes.values() if n['parentId'] == part]
            sources = (
                sections[0].get('metricSources', {}).get(metric, {}).get('regular_budget')
                if len(sections) == 1 else None
            )
            set_amount(nodes[part], sum(n['amount'] for n in sections), sources)
        amount, source = reviewed_reference(
            financial, citation_source,
            f'ppb2027:A_81_6 (INTRODUCTION)|word/document.xml|t0023|r0020|{column}',
            year, metric, 'Total', 53,
        )
        if sum(n['amount'] for n in nodes.values() if n['parentId'] == 'whole') != amount:
            raise ValueError(f'Corrected {year} budget parts differ from the printed whole control')
        set_amount(nodes['whole'], amount, [source])
        nodes['whole']['basis'] = 'printed'

        for control in PDF_REVIEWS["aggregateControls"]:
            if (control["metric"], control["year"]) != (metric, year):
                continue
            node = nodes[control["nodeId"]]
            if node["values"].get("regular_budget") != control["amountUsd"]:
                raise ValueError(f'{node["id"]} differs from its reviewed {year} Table 2 control')
            source = {
                "symbol": "A/81/6 (INTRODUCTION)",
                "url": f'{control["pdfUrl"]}#page={control["pdfPage"]}',
                "pdfPage": control["pdfPage"],
                "pdfPageScope": "row",
                "pageStatus": "located",
                "pageLocatedBy": "reviewed_final_pdf_row",
                "sourceCellId": control["sourceCellId"],
                "label": "Regular budget",
                "rowLabel": control["rowLabel"],
                "columnHeader": control["columnHeader"],
                "tableTitle": control["tableTitle"],
                "operand": {"amount": control["amountUsd"], "currency": "USD"},
            }
            set_amount(node, control["amountUsd"], [source])
            node["basis"] = "printed"

    apply_edition_2020_controls(payload, metric)

    # Recompute reconciliation for the selected metric rather than inheriting
    # expenditure-only metadata or marking missing projected detail complete.
    children = {}
    for node in payload['nodes']:
        children.setdefault(node['parentId'], []).append(node)
    for node in payload['nodes']:
        items = children.get(node['id'], [])
        if not items:
            node['completeness'] = 'complete' if node['values'] else 'not_published'
            continue
        published = [n for n in items if 'regular_budget' in n['values']]
        total = sum(n['values'].get('regular_budget', 0) for n in items)
        # Signed as the producer signs it: parent minus children.
        difference = node['values'].get('regular_budget', 0) - total
        complete = len(published) == len(items) and difference == 0
        # The outcome is about the arithmetic of the printed parent and its
        # priced rows; rows without a value are pruned after this step. The
        # parent keeps its printed amount; printed thousands may not add up by
        # up to $5,000 (the exporter's rounding tolerance).
        if difference == 0:
            outcome = 'exact'
        elif abs(difference) <= ROUNDING_TOLERANCE:
            outcome = 'rounding_difference'
        else:
            outcome = 'unreconciled_difference'
        if node['id'] in source_discrepancies:
            difference = node['amount'] - total
            if len(published) != len(items) or difference != source_discrepancies[node['id']]:
                raise ValueError(f"Source discrepancy changed for {node['id']}: {difference}")
            outcome = 'printed_source_discrepancy'
        node['breakdowns'] = {'regular_budget': {'childAmount': total, 'difference': difference,
                              'outcome': outcome, 'completeness': 'complete' if complete else 'incomplete'}}
        node['completeness'] = 'complete' if complete else 'incomplete'
    mark_schedule2_incomplete(payload)
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    payload['meta']['total'] = root['amount']
    payload['meta']['metrics'][metric]['total'] = root['amount']
    label_section3_requirements_basis(payload, metric)
