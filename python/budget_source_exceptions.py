"""Narrow source-evidenced exceptions recorded by the September 2026 audit.

The immutable release is never edited. Keep printed source inconsistencies;
only superseded controls and independently verified missing detail are repaired.
"""
import json
import re
from pathlib import Path
from urllib.parse import quote


PDF_REVIEWS = json.loads(
    (Path(__file__).resolve().parents[1] / "data/ppb-reviewed-pdf-pages.json")
    .read_text(encoding="utf-8")
)
PDF_PAGE_REVIEWS = {row["citationId"]: row for row in PDF_REVIEWS["corrections"]}


APPLIED_PAGE_REVIEWS = set()


def correct_verified_pdf_pages(citations):
    """Reviewed physical PDF pages, bound to released citation identities.

    Each correction names its citation, row label, PDF and column header;
    never an inferred offset or a similarly named table in another edition.
    `assert_page_reviews_applied` stops the export when a reviewed correction
    no longer matches a released citation.
    """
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
            APPLIED_PAGE_REVIEWS.add(review["citationId"])


def assert_page_reviews_applied():
    stale = sorted(set(PDF_PAGE_REVIEWS) - APPLIED_PAGE_REVIEWS)
    if stale:
        raise ValueError(f"{len(stale)} reviewed PDF page corrections match no released citation: {stale[:5]}")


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


def _add_note(node, note):
    node['note'] = f"{node['note']} {note}" if node.get('note') else note


# Owner decision B2 (c): where the Introduction prints a higher regular-budget
# section total than the section document, the section shows the Introduction
# total, and a signed child holds the difference. Expenditure year ->
# sections (all the Section 8 subventions, and the reviewed 2024 cases).
# Other reviewed differences keep their controlDifference record.
INTRODUCTION_ITEMIZED = {
    **{year: ('8',) for year in range(2019, 2024)},
    2024: ('3', '8', '21', '30'),
}
NOT_ITEMIZED_LABEL = 'Not itemized in the section document'
INTRODUCTION_ROWS = json.loads(
    (Path(__file__).resolve().parent.parent / 'data' / 'regular-budget-introduction-controls.json').read_text()
)['years']


# Section 8: the amount that the section document does not itemize is the
# regular budget of the special courts. A footnote to the post table of each
# Sect. 8 fascicle names them as not included (from A/77/6 it also gives the
# amount). The child takes the id and label of the unit that A/81/6 prints for
# 2025 ("... (combined expenditure)"), so that it can be followed across
# years. The label names two courts for 2019, 2020 and 2024 expenditure and
# three, with the Special Tribunal for Lebanon, for 2021-2023. For 2020 the
# A/76/6 (Sect. 8) footnote (p. 110) names three courts, but it is about the
# 2022 resources: General Assembly resolution 74/263 (special subjects of the
# 2020 programme budget, sections V and VI, pp. 2-4) approves 2020 subventions
# only for the ECCC and the RSCSL (up to 2,537,000 dollars) and does not name
# the Tribunal, so the 2020 row cites the resolution (SECTION8_BASIS_TEXT).
# In the approved stage the amount is the Tribunal's appropriation that the
# footnote gives. (metric, year) -> (id suffix, label, unit type, cited
# symbol, pdf page of the citation).
SECTION8_COURTS_ID = 'extraordinary-chambers-in-the-courts-of-cambodia-and-efd2f77'
SECTION8_TWO_COURTS = (
    'Extraordinary Chambers in the Courts of Cambodia and Residual Special Court for Sierra Leone '
    '(combined expenditure)'
)
SECTION8_THREE_COURTS = (
    'Extraordinary Chambers in the Courts of Cambodia, Residual Special Court for Sierra Leone and '
    'Special Tribunal for Lebanon (combined expenditure)'
)
SECTION8_COURT_NAMES = {
    SECTION8_TWO_COURTS: 'the Extraordinary Chambers in the Courts of Cambodia and the Residual Special '
                         'Court for Sierra Leone',
    SECTION8_THREE_COURTS: 'the Extraordinary Chambers in the Courts of Cambodia, the Residual Special '
                           'Court for Sierra Leone and the Special Tribunal for Lebanon',
}
SECTION8_NOT_ITEMIZED = {
    ('expenditure', 2019): (SECTION8_COURTS_ID, SECTION8_TWO_COURTS, 'combined_entity', 'A/75/6 (Sect. 8)', 98),
    ('expenditure', 2020): (SECTION8_COURTS_ID, SECTION8_TWO_COURTS, 'combined_entity', 'A/RES/74/263', 2),
    ('expenditure', 2021): (SECTION8_COURTS_ID, SECTION8_THREE_COURTS, 'combined_entity', 'A/77/6 (Sect. 8)', 96),
    ('expenditure', 2022): (SECTION8_COURTS_ID, SECTION8_THREE_COURTS, 'combined_entity', 'A/78/6 (Sect. 8)', 96),
    ('expenditure', 2023): (SECTION8_COURTS_ID, SECTION8_THREE_COURTS, 'combined_entity', 'A/79/6 (Sect. 8)', 80),
    ('expenditure', 2024): (SECTION8_COURTS_ID, SECTION8_TWO_COURTS, 'combined_entity', 'A/80/6 (Sect. 8)', 86),
    ('approved', 2022): ('special-tribunal-for-lebanon', 'Special Tribunal for Lebanon', 'entity', 'A/77/6 (Sect. 8)', 96),
    ('approved', 2023): ('special-tribunal-for-lebanon', 'Special Tribunal for Lebanon', 'entity', 'A/78/6 (Sect. 8)', 96),
}

# Basis notes of rows whose citation is not the Sect. 8 footnote.
SECTION8_BASIS_TEXT = {
    ('expenditure', 2020): (
        'Combined regular-budget expenditure of the Extraordinary Chambers in the Courts of Cambodia '
        'and the Residual Special Court for Sierra Leone. The Introduction includes it in the Section 8 '
        'total. The section document does not include these courts. General Assembly resolution 74/263 '
        '(sections V and VI) approves subventions for 2020 to these two courts.'
    ),
}


def section8_identity(metric, year):
    """Id suffix, label, unit type and basis note of the Section 8 courts row."""
    suffix, label, unit_type, symbol, page = SECTION8_NOT_ITEMIZED[(metric, year)]
    if (metric, year) in SECTION8_BASIS_TEXT:
        text = SECTION8_BASIS_TEXT[(metric, year)]
    elif unit_type == 'entity':
        text = (f'The Introduction includes the {year} appropriation for the {label} in the Section 8 '
                'total. The section document does not include it; a footnote to its table of posts '
                'gives the appropriation.')
    else:
        names = SECTION8_COURT_NAMES[label]
        text = (f'Combined regular-budget expenditure of {names}. '
                'The Introduction includes it in the Section 8 total. The section document does not '
                'include these courts and names them in a footnote to its table of posts.')
    return suffix, label, unit_type, {'text': text, 'symbol': symbol, 'pdfPage': page}


def add_not_itemized_child(payload, metric, section_id, printed, intro_source):
    """Section = the Introduction total; a signed child holds the difference.

    The child cites the Introduction amount and, with negative operands, the
    section-document rows that the section showed before. In Section 8 the
    child is the special courts (`SECTION8_NOT_ITEMIZED`).
    """
    nodes = {n['id']: n for n in payload['nodes']}
    section = nodes[section_id]
    tree_value = section['values']['regular_budget']
    difference = printed - tree_value
    previous = section['metricSources'][metric].get('regular_budget') or []
    if not previous or any((ref.get('operand') or {}).get('currency') != 'USD' for ref in previous) \
            or sum(ref['operand']['amount'] for ref in previous) != tree_value:
        raise ValueError(f'{metric} {section_id}: the section regular budget is not its cited rows')
    intro_ref = {**intro_source, 'label': 'Regular budget',
                 'operand': {'amount': printed, 'currency': 'USD'}}
    remainder = 'Regular budget — supporting reference for calculated remainder'
    child_refs = [{**intro_ref, 'label': remainder}] + [
        {**ref, 'label': remainder,
         'operand': {'amount': -ref['operand']['amount'], 'currency': 'USD'}}
        for ref in previous
    ]
    replaced = {(ref.get('sourceCellId'), ref['operand']['amount']) for ref in previous}
    suffix, label, unit_type, basis_note = 'not-itemized-in-the-section-document', NOT_ITEMIZED_LABEL, 'unassigned', None
    if section_id == 'section-8':
        suffix, label, unit_type, basis_note = section8_identity(metric, payload['meta']['year'])
    child_id = f'{section_id}~{suffix}'
    if child_id in nodes:
        raise ValueError(f'{child_id} already exists')
    child = {
        'id': child_id, 'parentId': section_id, 'tier': 'budget_unit', 'kind': 'allocation',
        'code': None, 'label': label, 'amount': difference, 'basis': 'derived',
        'values': {'regular_budget': difference}, 'completeness': 'complete',
        'metricValues': {metric: {'regular_budget': difference}},
        'metricAmounts': {metric: difference},
        'metricSources': {metric: {'regular_budget': child_refs}},
        'sources': {'regular_budget': {k: v for k, v in intro_source.items() if k != 'label'}},
        'unitType': unit_type, 'role': 'source_node',
    }
    if basis_note:
        child['basisNote'] = basis_note
    if metric == 'expenditure':
        child['fundingBreakdownTotal'] = difference
    payload['nodes'].insert(payload['nodes'].index(section) + 1, child)
    coverage = payload['meta']['metricCoverage']
    coverage['budgetUnits'] += 1
    coverage['byMetric'][metric] += 1

    node = section
    while node:
        node['values']['regular_budget'] += difference
        node['metricValues'][metric] = {**node['metricValues'].get(metric, {}), 'regular_budget': node['values']['regular_budget']}
        node['amount'] += difference
        if metric in node.get('metricAmounts', {}):
            node['metricAmounts'][metric] = node['amount']
        for key in ('allSourcesAmount', 'fundingBreakdownTotal'):
            if node.get(key) is not None:
                node[key] += difference
        for key in ('regular_budget', 'selected_funding_sources', 'total_all_sources'):
            record = node.get('breakdowns', {}).get(key)
            if record and record.get('childAmount') is not None:
                record['childAmount'] += difference
        if node is section:
            node['metricSources'][metric]['regular_budget'] = [intro_ref]
            node.setdefault('sources', {})['regular_budget'] = child['sources']['regular_budget']
            node['basis'] = 'printed'
        elif node['metricSources'].get(metric, {}).get('regular_budget'):
            # The roll-up cites the Introduction row instead of the section
            # document rows it replaces.
            listed = node['metricSources'][metric]['regular_budget']
            kept = [ref for ref in listed
                    if (ref.get('sourceCellId'), (ref.get('operand') or {}).get('amount')) not in replaced]
            if len(listed) - len(kept) != len(previous):
                raise ValueError(f"{metric} {node['id']}: the roll-up does not cite the rows of {section_id}")
            node['metricSources'][metric]['regular_budget'] = kept + [
                {**intro_ref, 'label': 'Regular budget — supporting row for calculated total'}]
        # A printed all-source control of the section document no longer
        # cites the amount shown.
        node.get('sources', {}).pop('total_all_sources', None)
        node = nodes.get(node['parentId'])
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    payload['meta']['total'] = root['amount']
    payload['meta']['metrics'][metric]['total'] = root['amount']
    return difference


def introduction_source(symbol, table, column, page, row_label):
    return {
        'symbol': symbol,
        'url': f'https://documents.un.org/api/symbol/access?s={quote(symbol, safe="")}&l=en&t=pdf#page={page}',
        'pdfPage': page, 'pdfPageScope': 'row', 'pageStatus': 'located',
        'pageLocatedBy': 'reviewed_final_pdf_row',
        'rowLabel': row_label, 'columnHeader': column, 'tableTitle': table,
    }


def disclose_introduction_expenditure_differences(payload):
    """controlDifference and a note where the Introduction prints another expenditure total.

    The tree is built from the section fascicles. The Introduction of a later
    budget prints the same year's expenditure by section; where the two differ
    by more than $1,000 the node keeps the fascicle amount and records the
    printed control. The reviewed differences are fixed: a change stops the export.
    """
    year = str(payload['meta']['year'])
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
    itemized = INTRODUCTION_ITEMIZED.get(int(year), ())
    for key in itemized:
        if found.get(key, 0) <= 0:
            raise ValueError(f'Expenditure {year}: Section {key} has no reviewed positive Introduction difference')
        row = INTRODUCTION_ROWS[year]['sections'][key]
        if row['amount'] != control['sections'][key]:
            raise ValueError(f'Expenditure {year}: the two Introduction controls differ for Section {key}')
        source = introduction_source(control['symbol'], control['table'], control['column'],
                                     control['sectionPdfPages'][key], row['label'])
        add_not_itemized_child(payload, 'expenditure', f'section-{key}', control['sections'][key], source)
    whole_difference = control['whole'] - root['values']['regular_budget']
    found = {key: value for key, value in found.items() if key not in itemized and key != 'whole'}
    if abs(whole_difference) > 1000:
        found['whole'] = whole_difference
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
        _add_note(node, note)


def disclose_section8_introduction_difference(payload, metric):
    """Section 8 shows the Introduction total, which includes the subventions.

    Owner decision B2 (c): the section document does not itemize the
    subventions; a signed child "Not itemized in the section document" holds
    the difference. A changed tree value stops the export, so that the
    reviewed list is checked again.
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
    year = payload['meta']['year']
    source = introduction_source(symbol, table, f'{year} appropriation', page, '8. Legal affairs')
    add_not_itemized_child(payload, metric, 'section-8', printed, source)


# Reviewed basis notes on single figures: what the printed amount includes.
# (metric, year, node id) -> (note, symbol, pdf page).
SECTION33_MAJOR_CONSTRUCTION = 'section-33~section-special-purpose-allocations~major-construction-projects'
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



# Resident coordinator system: extrabudgetary expenditure (owner decision B1).
# The release keeps the RC special purpose trust fund (SPTF) and locally
# mobilized resources (LMR) schedules as observations outside the treemap: the
# printed Section 1 XB control excludes them. The SPTF is partly funded by the
# regular-budget grant to the RC system (the Secretariat share of the cost
# sharing), which is already in the RC unit as RB. The XB shown is therefore
# SPTF + LMR - RB grant of the same year, as the Section 1 annex does for the
# estimates (A/78/6 to A/81/6). Only the first SPTF schedule is used, never
# the parallel object-of-expenditure table, except where the release has no
# observation for it (edition 2026). Expenditure year -> (cells,
# printed amounts in USD). Each cell: (observation id suffix, part, release
# funding label, row label, amount, reviewed physical PDF page).
RC_SYSTEM_ID = 'section-1~resident-coordinator-system'
RC_XB_CELLS = {
    2019: ('ppb2021:A_75_6 (SECT. 1)', [
        ('t0184|r0010', 'sptf', 'extrabudgetary', 'Total', 149811700, 152),
        ('t0183|r0003', 'grant', 'regular_budget', 'Fellowships, grants and contributionsa', 13571800, 151),
    ]),
    2020: ('ppb2022:A_76_6 (SECT. 1)', [
        ('t0190|r0012', 'sptf', 'extrabudgetary', 'Total', 191884300, 180),
        ('t0188|r0003', 'grant', 'regular_budget', 'Grants and contributionsa', 13571800, 179),
    ]),
    # A/77/6 Table 1.155 prints SPTF and LMR as one total (footnote a).
    2021: ('ppb2023:A_77_6 (SECT. 1)', [
        ('t0202|r0010', 'sptf_lmr', 'extrabudgetary', 'Total', 206670000, 171),
        ('t0201|r0003', 'grant', 'regular_budget', 'Grants and contributionsa', 13571800, 170),
    ]),
    2022: ('ppb2024:A_78_6 (SECT. 1)', [
        ('t0203|r0010', 'sptf', 'extrabudgetary', 'Total', 225634800, 171),
        ('t0204|r0004', 'lmr', 'extrabudgetary', 'Total', 1046900, 171),
        ('t0202|r0003', 'grant', 'regular_budget', 'Grants and contributionsa', 13442500, 170),
    ]),
    2023: ('ppb2025:A_79_6 (SECT. 1)', [
        ('t0205|r0010', 'sptf', 'extrabudgetary', 'Total', 209193900, 147),
        ('t0206|r0004', 'lmr', 'extrabudgetary', 'Total', 4874300, 147),
        ('t0204|r0003', 'grant', 'regular_budget', 'Grants and contributionsa', 13442500, 146),
    ]),
    # Edition 2026 is the financial-data-v1.8 copy: the RC schedules are
    # labelled regular budget, and only the object-of-expenditure SPTF table
    # (Table 1.152) has an observation. The LMR total of Table 1.151 (b) has
    # none; it is bound below as a reviewed printed cell (RC_XB_REVIEWED_CELLS).
    2024: ('ppb2026:A_80_6 (SECT. 1)', [
        ('t0203|r0012', 'sptf', 'regular_budget', 'Total', 214926300, 139),
        ('t0200|r0003', 'grant', 'regular_budget', 'Grants and contributions', 13442500, 138),
    ]),
    # The 2025 grant includes $53 million of commitment authority
    # (resolution 79/258 A; Table 1.145 footnote a).
    2025: ('ppb2027:A_81_6 (SECT. 1)', [
        ('t0196|r0010', 'sptf', 'extrabudgetary', 'Total', 247273100, 138),
        ('t0197|r0005', 'lmr', 'extrabudgetary', 'Total', 6015600, 138),
        ('t0195|r0003', 'grant', 'regular_budget', 'Grants and contributions', 66842300, 137),
    ]),
}
# Printed cells the release does not carry as observations: expenditure year
# -> (part, symbol, table title, row label, column, USD amount, PDF page, cell).
RC_XB_REVIEWED_CELLS = {
    2024: [('lmr', 'A/80/6 (Sect. 1)', 'Financial resources by component: (b) Locally mobilized resources',
            'Total', '2024 expenditure', 6858600, 139,
            'ppb2026:A_80_6 (SECT. 1)|word/document.xml|t0202|r0004|c0001')],
}
RC_XB_LABELS = {
    'sptf': 'Special purpose trust fund',
    'lmr': 'Locally mobilized resources',
    'sptf_lmr': 'Special purpose trust fund and locally mobilized resources',
    'grant': 'Regular-budget grant, deducted',
}
RC_XB_ROLE = 'Extrabudgetary — supporting row for calculated total'
# Section 1 annex net estimates (resident coordinator system, extrabudgetary)
# printed as SPTF + LMR - grant: edition -> (year, annex cell, grant cell,
# SPTF cell, LMR cell). Checked at each export, so the formula stays the one
# the budget uses.
RC_ANNEX_CHECKS = {
    2027: [(2027, 't0287', 't0195|r0003', 't0196|r0010', 't0197|r0005')],
    2025: [(2025, 't0264', 't0204|r0003', 't0205|r0010', 't0206|r0004')],
    2024: [(2024, 't0245', 't0202|r0003', 't0203|r0010', 't0204|r0004')],
}


def _rc_observation(financial, identity):
    matches = [o for o in financial['observations'] if o['observationId'] == identity]
    if len(matches) != 1:
        raise ValueError(f'Expected one observation {identity}, found {len(matches)}')
    observation = matches[0]
    citation = next(c for c in financial['citations'] if c['citationId'] == observation['citationId'])
    return observation, citation


def check_rc_annex(financial):
    """The annex net RC estimate equals SPTF + LMR - grant of the same year."""
    for year, annex, *cells in RC_ANNEX_CHECKS.get(financial['edition'], []):
        prefix = next(v[0] for v in RC_XB_CELLS.values() if v[0].startswith(f"ppb{financial['edition']}:"))
        values = []
        for cell in cells:
            matches = [
                o for o in financial['observations']
                if o['observationId'].startswith(f'{prefix}|word/document.xml|{cell}|')
                and o['lens']['dataYear'] == year and o['lens']['currency'] == 'USD'
                and o['lens']['measure'] in ('estimate', 'proposed', 'estimate_before_recosting')
            ]
            if len(matches) != 1:
                raise ValueError(f'RC annex check {financial["edition"]}: {len(matches)} cells for {cell} {year}')
            values.append(int(matches[0]['money']['amountExact']))
        printed = [
            int(o['money']['amountExact']) for o in financial['observations']
            if o['observationId'].startswith(f'{prefix}|word/document.xml|{annex}|')
            and o['lens']['fundingSource'] == 'extrabudgetary' and o['lens']['dataYear'] == year
            and o['lens']['measure'] in ('estimate', 'proposed')
            and next(c for c in financial['citations'] if c['citationId'] == o['citationId'])['rowLabel']
            == 'XIII. Resident coordinator system'
        ]
        grant, sptf, lmr = values
        if printed != [sptf + lmr - grant]:
            raise ValueError(f'RC annex {financial["edition"]} {year}: {printed} != {sptf} + {lmr} - {grant}')


def add_resident_coordinator_extrabudgetary(payload, financial, citation_source):
    """Add the net RC extrabudgetary expenditure to the RC unit and its parents."""
    year = payload['meta']['year']
    check_rc_annex(financial)
    if year not in RC_XB_CELLS:
        return
    prefix, cells = RC_XB_CELLS[year]
    references = []
    net = 0
    for suffix, part, funding, row_label, amount, page in cells:
        identity = f'{prefix}|word/document.xml|{suffix}|c0001'
        observation, citation = _rc_observation(financial, identity)
        lens = observation['lens']
        if ((lens['measure'], lens['dataYear'], lens['fundingSource'], lens['currency'])
                != ('expenditure', year, funding, 'USD')
                or citation['rowLabel'] != row_label
                or int(observation['money']['amountExact']) != amount):
            raise ValueError(f'RC {year}: {identity} is not the reviewed {part} cell')
        if citation.get('pdfPage') not in (None, page):
            raise ValueError(f'RC {year}: {identity} page {citation.get("pdfPage")} is not {page}')
        source = citation_source({
            **citation, 'pdfPage': page, 'pdfPageScope': 'row', 'pageStatus': 'located',
            'pageLocatedBy': citation.get('pageLocatedBy') or 'reviewed_final_pdf_row',
        })
        sign = -1 if part == 'grant' else 1
        references.append({**source, 'budgetItem': RC_XB_LABELS[part], 'label': RC_XB_ROLE,
                           'operand': {'amount': sign * amount, 'currency': 'USD'}})
        net += sign * amount
    for part, symbol, table, row_label, column, amount, page, cell in RC_XB_REVIEWED_CELLS.get(year, []):
        source = reference(symbol, page, row_label, year, table)
        source.update(columnHeader=column, sourceCellId=cell, budgetItem=RC_XB_LABELS[part],
                      label=RC_XB_ROLE, operand={'amount': amount, 'currency': 'USD'})
        references.append(source)
        net += amount

    nodes = {n['id']: n for n in payload['nodes']}
    unit = nodes[RC_SYSTEM_ID]
    if 'extrabudgetary' in unit['values'] or any(n['parentId'] == RC_SYSTEM_ID for n in payload['nodes']):
        raise ValueError(f'RC {year}: the RC unit already has XB or children; review the RC binding')
    unit['values']['extrabudgetary'] = net
    unit['metricSources'].setdefault('expenditure', {})['extrabudgetary'] = references
    unit.setdefault('sources', {})['extrabudgetary'] = {
        k: v for k, v in references[0].items() if k not in ('label', 'operand', 'budgetItem')
    }
    unit['breakdowns'].pop('selected_funding_sources', None)
    node = unit
    while node:
        if node is not unit:
            node['values']['extrabudgetary'] = node['values'].get('extrabudgetary', 0) + net
            for key in ('extrabudgetary', 'selected_funding_sources', 'total_all_sources'):
                record = node['breakdowns'].get(key)
                if record and record.get('childAmount') is not None:
                    record['childAmount'] += net
            listed = node['metricSources'].get('expenditure', {}).get('extrabudgetary')
            if listed:
                listed.extend(references)
            # The printed all-source control of the node excludes the RC
            # trust fund; it no longer cites the amount shown.
            node.get('sources', {}).pop('total_all_sources', None)
        node['metricValues']['expenditure'] = dict(node['values'])
        node['amount'] += net
        if 'expenditure' in node.get('metricAmounts', {}):
            node['metricAmounts']['expenditure'] = node['amount']
        for key in ('allSourcesAmount', 'fundingBreakdownTotal'):
            if node.get(key) is not None:
                node[key] += net
        node = nodes.get(node['parentId'])
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    payload['meta']['total'] = root['amount']
    payload['meta']['metrics']['expenditure']['total'] = root['amount']


def mark_proposed_outside_total(payload, metric, financial):
    """Major construction projects: "Not published" in the proposed stage, not $0.

    Sect. 33 prints a dash for the row and its projects; footnote b says that
    the indicative amounts are in the annex, for information only, and outside
    the section total (see REVIEWED_BASIS_NOTES). The rows keep no value, so
    nothing is added to any total, and `notPublished` keeps them in the file.
    Every row must be a printed dash; anything else stops the export.
    """
    if (metric, payload['meta']['year'], SECTION33_MAJOR_CONSTRUCTION) not in REVIEWED_BASIS_NOTES:
        return
    nodes = {n['id']: n for n in payload['nodes']}
    if SECTION33_MAJOR_CONSTRUCTION not in nodes:
        raise ValueError(f"proposed {payload['meta']['year']}: no {SECTION33_MAJOR_CONSTRUCTION}")
    states = {o['observationId']: o.get('valueState') for o in financial['observations']}
    cell_state = {c['sourceCellId']: states.get(c['observationId'])
                  for c in financial['sourceCells'] if c.get('observationId')}
    rows = [n for n in payload['nodes']
            if n['id'] == SECTION33_MAJOR_CONSTRUCTION or n['id'].startswith(SECTION33_MAJOR_CONSTRUCTION + '~')]
    for node in rows:
        refs = node.get('metricSources', {}).get(metric, {}).get('regular_budget', [])
        if node['values'] != {'regular_budget': 0} or not refs or any(
                cell_state.get(ref.get('sourceCellId')) != 'printed_dash_to_arithmetic_zero' for ref in refs):
            raise ValueError(f"proposed {payload['meta']['year']} {node['id']}: not a printed dash; review the annex rule")
    for node in rows:
        node['values'] = {}
        node['metricValues'] = {metric: {}}
        node['metricAmounts'] = {metric: 0}
        node['amount'] = 0
        node['notPublished'] = True
        node.get('metricSources', {}).pop(metric, None)


def apply_annual_exceptions(payload, metric, financial, citation_source):
    add_basis_notes(payload, metric)
    mark_proposed_outside_total(payload, metric, financial)
    disclose_section8_introduction_difference(payload, metric)
    if metric == 'expenditure':
        apply_reviewed_value_corrections(payload, metric, financial)
        disclose_introduction_expenditure_differences(payload)
        bind_expenditure_subtotals(payload, financial, citation_source)
        add_resident_coordinator_extrabudgetary(payload, financial, citation_source)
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
        # financial-data-v1.8 lacked this printed row; v1.9+ (upstream fix of
        # the 2019/2021 Regional Service Centre row) carries it. Check that
        # the release node holds the printed cell and that Section 3 adds up.
        measure, column = ('appropriation', 2) if metric == 'approved' else ('requirements', 4)
        amount, _ = reviewed_reference(
            financial, citation_source,
            f'ppb2021:A_75_6 (SECT. 3)_ADD.1|word/document.xml|t0009|r0030|c{column:04d}',
            year, measure, 'Provision for the share of special political missions for the Regional Service Centre', 32,
        )
        support = nodes.get('section-3~regional-service-centre-share-for-special-political-missions')
        if support is None or support['values'].get('regular_budget') != amount:
            raise ValueError(f'{year} Section 3: the release has no Regional Service Centre row of {amount}')
        siblings = [n for n in nodes.values() if n['parentId'] == 'section-3']
        if (any('regular_budget' not in n['values'] for n in siblings)
                or sum(n['amount'] for n in siblings) != nodes['section-3']['amount']):
            raise ValueError(f'{year} Section 3 children do not reconcile with the section total')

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
        node['note'] = 'The corrigendum A/79/6 (Sect. 24)/Corr.1 (annex III) replaces this total.'
        # Part/root are calculated rollups, not independent source controls.
        parent = node['parentId']
        while parent:
            ancestor = nodes[parent]
            set_amount(ancestor, ancestor['amount'] + delta)
            ancestor['note'] = 'Includes the corrigendum A/79/6 (Sect. 24)/Corr.1 to Section 24.'
            parent = ancestor['parentId']
    if metric == 'proposed' and year == 2024:
        wrapper = nodes['section-33~section-special-purpose-allocations']
        parent = nodes[wrapper['id'] + '~information-and-communications-technology']
        identity = parent['id'] + '~conferencing-infrastructure-and-equipment'
        source = reference('A/78/6 (Sect. 33)', 4, 'Conferencing infrastructure and equipment', 2024, 'Table 33.1')
        source['operand'] = {'amount': 3500000, 'currency': 'USD'}
        node = {'id': identity, 'parentId': parent['id'], 'tier': 'detail', 'kind': 'allocation',
                'code': None, 'label': 'Conferencing infrastructure and equipment', 'basis': 'printed',
                'completeness': 'complete'}
        set_amount(node, 3500000, [source])
        # Table 33.1 prints it after the existing ICT allocations.
        node['order'] = 1 + max(
            (sibling.get('order', -1) for sibling in payload['nodes'] if sibling['parentId'] == parent['id']),
            default=-1,
        )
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
    root = next(n for n in payload['nodes'] if n['parentId'] is None)
    payload['meta']['total'] = root['amount']
    payload['meta']['metrics'][metric]['total'] = root['amount']
    label_section3_requirements_basis(payload, metric)


# --------------------------------------------------------------------------
# Footnote markers in row labels
# --------------------------------------------------------------------------

FOOTNOTE_MARKERS = json.loads(
    (Path(__file__).resolve().parents[1] / 'data/ppb-reviewed-footnote-markers.json').read_text(encoding='utf-8')
)
APPLIED_FOOTNOTE_RULES = set()


def _footnote_rules(edition):
    rules = {}
    for rule in FOOTNOTE_MARKERS['rules']:
        if rule['edition'] != edition:
            continue
        marker = rule['marker']
        if not re.fullmatch(r'[a-z]', marker) or not rule['printedLabel'].endswith(marker):
            raise ValueError(f"Footnote rule {rule['printedLabel']!r}: the marker is not the last letter of the label")
        if not rule['cells']:
            raise ValueError(f"Footnote rule {rule['printedLabel']!r}: no source cell")
        rules[rule['printedLabel']] = rule
    return rules


def strip_reviewed_footnote_markers(view, edition):
    """Remove a printed superscript footnote letter from a released row label.

    The DOCX prints the marker as a superscript run; the release joins it to
    the label ("UNOGa"), and so to the node id. Only the exact labels in
    data/ppb-reviewed-footnote-markers.json change, and only by their last
    letter. Returns the tree ids of the nodes that changed.
    """
    rules = _footnote_rules(edition)
    changed = set()
    for node in view['nodes']:
        rule = rules.get(node['label'])
        if rule:
            node['label'] = node['label'][:-len(rule['marker'])].rstrip()
            changed.add(node['treeNodeId'])
            APPLIED_FOOTNOTE_RULES.add((edition, rule['printedLabel']))
    return changed


def assert_footnote_rules_applied(editions):
    expected = {(rule['edition'], rule['printedLabel']) for rule in FOOTNOTE_MARKERS['rules']
                if rule['edition'] in editions}
    stale = sorted(expected - APPLIED_FOOTNOTE_RULES)
    if stale:
        raise ValueError(f'{len(stale)} reviewed footnote markers match no released label: {stale[:5]}')


FUNDING_STREAMS = ('regular_budget', 'other_assessed', 'extrabudgetary')


def _published(node, funding):
    return ((node['values'].get(funding) or {}).get('total') or {}).get('money') is not None


def merge_split_funding_rows(view, edition, relabelled):
    """Join sibling rows that are one unit printed in two funding tables.

    The regular-budget table and the extrabudgetary table print the same
    subprogramme; when only one of them carries a footnote marker, the
    release makes two siblings. After the reviewed marker is removed they
    have the same label. They become one node with the funding streams of
    both, and their children are joined the same way. Only siblings of a
    relabelled node (or children of joined nodes) are joined, and only when
    each funding stream is published by at most one of them.
    """
    nodes = view['nodes']
    by_id = {n['treeNodeId']: n for n in nodes}
    children = {}
    for n in nodes:
        children.setdefault(n['parentTreeNodeId'], []).append(n)
    removed = set()
    merged = []

    def join(group):
        keep = group[0]
        for other in group[1:]:
            for key in ('kind', 'code', 'chartTier', 'chartRole'):
                if keep.get(key) != other.get(key):
                    raise ValueError(f'PPB {edition}: cannot join {keep["label"]!r}: {key} differs')
            if _published(keep, 'total_all_sources') or _published(other, 'total_all_sources'):
                raise ValueError(f'PPB {edition}: cannot join {keep["label"]!r}: an all-source total is printed')
            for funding in FUNDING_STREAMS:
                if _published(other, funding):
                    if _published(keep, funding):
                        raise ValueError(f'PPB {edition}: cannot join {keep["label"]!r}: both print {funding}')
                    keep['values'][funding] = other['values'][funding]
            keep['entityRelationshipIds'] = list(dict.fromkeys(
                (keep.get('entityRelationshipIds') or []) + (other.get('entityRelationshipIds') or [])))
            keep.setdefault('joinedTreeNodeIds', []).append(other['treeNodeId'])
            for child in children.pop(other['treeNodeId'], []):
                child['parentTreeNodeId'] = keep['treeNodeId']
                children.setdefault(keep['treeNodeId'], []).append(child)
            children[other['parentTreeNodeId']].remove(other)
            removed.add(other['treeNodeId'])
        merged.append(keep['treeNodeId'])
        join_children(keep['treeNodeId'], force=True)

    def join_children(parent_id, force=False):
        groups = {}
        for child in children.get(parent_id, []):
            groups.setdefault(child['label'], []).append(child)
        for label, group in groups.items():
            if len(group) > 1 and (force or any(n['treeNodeId'] in relabelled for n in group)):
                join(group)

    for parent_id in {by_id[t]['parentTreeNodeId'] for t in relabelled}:
        join_children(parent_id)

    view['nodes'] = [n for n in nodes if n['treeNodeId'] not in removed]
    # A marker that was not reviewed would leave two siblings whose labels
    # differ only by a trailing letter: stop rather than draw two tiles.
    siblings = {}
    for n in view['nodes']:
        siblings.setdefault(n['parentTreeNodeId'], set()).add(n['label'])
    for labels in siblings.values():
        for label in labels:
            if re.search(r'[a-h]$', label) and label[:-1].rstrip() in labels:
                raise ValueError(f'PPB {edition}: sibling labels {label!r} and {label[:-1]!r}: '
                                 'review the footnote marker in data/ppb-reviewed-footnote-markers.json')
    return merged


# --------------------------------------------------------------------------
# Reviewed printed-value corrections
# --------------------------------------------------------------------------

VALUE_CORRECTIONS = json.loads(
    (Path(__file__).resolve().parents[1] / 'data/ppb-reviewed-value-corrections.json').read_text(encoding='utf-8')
)['corrections']
APPLIED_VALUE_CORRECTIONS = set()


def _outcome(difference, flagged):
    if difference == 0:
        return 'exact'
    if abs(difference) <= ROUNDING_TOLERANCE:
        return 'rounding_difference'
    return 'printed_source_discrepancy' if flagged else 'unreconciled_difference'


def apply_reviewed_value_corrections(payload, metric, financial):
    """Replace a printed typo that its own table disproves (data/ppb-reviewed-value-corrections.json).

    The released cell must still print the reviewed value, the node must show
    it from that cell alone, and its parent must print the corrected amount
    for the same funding source. The parent's reconciliation is recomputed;
    no amount above the corrected row changes.
    """
    year = payload['meta']['year']
    nodes = {n['id']: n for n in payload['nodes']}
    for correction in VALUE_CORRECTIONS:
        if (correction['metric'], correction['year']) != (metric, year):
            continue
        cell, funding = correction['sourceCellId'], correction['fundingSource']
        printed, corrected = correction['printedAmountUsd'], correction['correctedAmountUsd']
        observation = [o for o in financial['observations'] if o['observationId'] == cell]
        if len(observation) != 1 or int(observation[0]['money']['amountExact']) != printed \
                or observation[0].get('rawText') != correction['printed'] \
                or observation[0]['lens']['fundingSource'] != funding:
            raise ValueError(f'Reviewed value correction {cell}: the released cell changed')
        targets = [n for n in payload['nodes']
                   if [r.get('sourceCellId') for r in n.get('metricSources', {}).get(metric, {}).get(funding, [])] == [cell]]
        if len(targets) != 1 or targets[0]['values'].get(funding) != printed:
            raise ValueError(f'Reviewed value correction {cell}: expected one node showing {printed}')
        node = targets[0]
        parent = nodes[node['parentId']]
        if parent['values'].get(funding) != corrected:
            raise ValueError(f'Reviewed value correction {cell}: the parent does not print {corrected}')
        delta = corrected - printed
        node['values'][funding] = corrected
        node['metricValues'][metric] = dict(node['values'])
        node['amount'] += delta
        node['metricAmounts'][metric] = node['amount']
        for key in ('allSourcesAmount', 'fundingBreakdownTotal'):
            if node.get(key) is not None:
                node[key] += delta
        ref, = node['metricSources'][metric][funding]
        ref['operand'] = {**ref['operand'], 'amount': corrected}
        ref['reviewedCorrection'] = {
            'printed': correction['printed'], 'printedAmount': printed,
            'evidence': correction['evidence'], 'pdfPage': correction['pdfPage'],
        }
        for key in (funding, 'selected_funding_sources'):
            record = parent.get('breakdowns', {}).get(key)
            if record and record.get('childAmount') is not None:
                record['childAmount'] += delta
                record['difference'] -= delta
                record['outcome'] = _outcome(record['difference'], record['outcome'] == 'printed_source_discrepancy')
        APPLIED_VALUE_CORRECTIONS.add(cell)


def assert_value_corrections_applied():
    stale = sorted({c['sourceCellId'] for c in VALUE_CORRECTIONS} - APPLIED_VALUE_CORRECTIONS)
    if stale:
        raise ValueError(f'Reviewed value corrections not applied: {stale}')


# --------------------------------------------------------------------------
# A/75/6: special political missions under one budget unit
# --------------------------------------------------------------------------

# The release projects each special political mission of PPB 2021 (A/75/6)
# onto its own budget unit under Section 3. A/75/6 (Sect. 3)/Add.1 groups
# them: table 4 (p. 22) prints clusters I-III, UNAMA, UNAMI and the Regional
# Service Centre provision; table 5 (pp. 23-28) prints the missions with a
# subtotal per cluster and the total. Later editions (A/76/6 to A/81/6) put
# the missions under one "Special political missions" unit. Values are not
# changed: only the parent of each row.
SPM_UNIT_ID = 'section-3~special-political-missions'
A75_SPM_ADD1 = 'ppb2021:A_75_6 (SECT. 3)_ADD.1|word/document.xml|t0007|r{:04d}|c{:04d}'
# (child id below the unit, label, table 5 subtotal row, pdf page, release node ids in table 5 order)
A75_SPM_GROUPS = (
    ('cluster-i', 'Cluster I', 14, 24, (
        'office-of-the-special-adviser-to-the-secretary-gener-7fd3dc8',
        'office-of-the-special-adviser-to-the-secretary-gener-e7ded5a',
        'personal-envoy-of-the-secretary-general-for-western-sahara',
        'office-of-the-special-envoy-of-the-secretary-general-7e119f0',
        'united-nations-representative-to-the-geneva-internat-b0afa9e',
        'office-of-the-special-envoy-of-the-secretary-general-1157dcc',
        'office-of-the-special-envoy-of-the-secretary-general-475081a',
        'office-of-the-special-envoy-of-the-secretary-general-be887c8',
        'office-of-the-special-envoy-of-the-secretary-general-04b1cc7',
        'office-of-the-special-envoy-of-the-secretary-general-3c97c44',
        'office-of-the-special-envoy-of-the-secretary-general-a9c3d31',
    )),
    ('cluster-ii', 'Cluster II', 30, 25, (
        'group-of-experts-on-the-democratic-republic-of-the-congo',
        'panel-of-experts-on-the-sudan',
        'panel-of-experts-on-the-democratic-people-s-republic-5f2e61c',
        'panel-of-experts-on-libya',
        'panel-of-experts-on-the-central-african-republic',
        'panel-of-experts-on-yemen',
        'panel-of-experts-on-south-sudan',
        'analytical-support-and-sanctions-monitoring-team-pur-30e89a9',
        'office-of-the-ombudsperson-established-pursuant-to-s-7a22730',
        'implementation-of-security-council-resolution-2231-2015',
        'panel-of-experts-on-mali',
        'panel-of-experts-on-somalia',
        'support-to-the-security-council-committee-establishe-9dea129',
        'counter-terrorism-committee-executive-directorate',
        'united-nations-investigative-team-to-promote-account-2bd5355',
    )),
    ('cluster-iii', 'Cluster III', 43, 28, (
        'united-nations-office-for-west-africa-and-the-sahel',
        'united-nations-integrated-peacebuilding-office-in-gu-be21bbb',
        'united-nations-assistance-mission-in-somalia',
        'united-nations-regional-centre-for-preventive-diplom-f5aab34',
        'united-nations-support-for-the-cameroon-nigeria-mixe-ba6ad06',
        'office-of-the-united-nations-special-coordinator-for-lebanon',
        'united-nations-regional-office-for-central-africa',
        'united-nations-support-mission-in-libya',
        'united-nations-verification-mission-in-colombia',
        'united-nations-mission-to-support-the-hudaydah-agreement',
        'united-nations-integrated-office-in-haiti',
    )),
)
# Table 5 rows of the missions (3-13, 15-29, 32-42), UNAMA (44) and UNAMI (45).
A75_SPM_MISSION_ROWS = (
    *range(3, 14), *range(15, 30), *range(32, 43),
)
A75_SPM_DIRECT = (
    ('united-nations-assistance-mission-in-afghanistan', 44),
    ('united-nations-assistance-mission-for-iraq', 45),
)
A75_SPM_RSC = (
    'regional-service-centre-share-for-special-political-missions',
    'provision-for-the-share-of-special-political-mission-1d9a3e8',
    'Provision for the share of special political missions for the Regional Service Centre',
)
# Table 7 (p. 32), "Total (net requirements)", 2019 expenditure: the missions
# without the Regional Service Centre provision.
A75_SPM_EXPENDITURE_2019 = 705616300


def _rollup_fields(node, metric, amount, child_total):
    """Amount, reconciliation and coverage fields of a regular-budget roll-up."""
    difference = amount - child_total
    outcome = _outcome(difference, False)
    node.update({
        'amount': amount, 'values': {'regular_budget': amount},
        'metricValues': {metric: {'regular_budget': amount}},
        'metricAmounts': {metric: amount},
    })
    if metric == 'expenditure':
        # As the expenditure roll-ups of the later editions: the regular
        # budget only, other streams not published.
        record = {'childAmount': child_total, 'difference': difference, 'outcome': outcome,
                  'completeness': 'incomplete'}
        missing = {'childAmount': None, 'difference': None, 'outcome': 'not_testable',
                   'completeness': 'not_published'}
        node['completeness'] = 'not_published'
        node['fundingBreakdownTotal'] = amount
        node['breakdowns'] = {
            'regular_budget': record, 'other_assessed': dict(missing),
            'extrabudgetary': dict(missing), 'total_all_sources': dict(missing),
            'selected_funding_sources': dict(record),
        }
    else:
        complete = difference == 0
        node['completeness'] = 'complete' if complete else 'incomplete'
        node['breakdowns'] = {'regular_budget': {
            'childAmount': child_total, 'difference': difference, 'outcome': outcome,
            'completeness': 'complete' if complete else 'incomplete'}}


def group_a75_special_political_missions(payload, metric, financial, citation_source):
    """Put the A/75/6 special political missions under one budget unit.

    The unit has the id of the later editions; its children are the groups of
    A/75/6 (Sect. 3)/Add.1 table 4. In the approved (2020) and proposed (2021)
    files every mission, cluster subtotal and the total must equal table 5;
    in the 2019 expenditure file the missions must add to table 7. The
    Section 3 total does not change.
    """
    nodes = {n['id']: n for n in payload['nodes']}
    section = nodes['section-3']
    before = (section['amount'], sum(n['amount'] for n in payload['nodes'] if n['parentId'] == 'section-3'))
    programme_units = [n for n in payload['nodes']
                       if n['parentId'] == 'section-3' and n.get('unitType') == 'programme']
    expected = {f'section-3~{suffix}' for *_, members in A75_SPM_GROUPS for suffix in members}
    expected |= {f'section-3~{suffix}' for suffix, _ in A75_SPM_DIRECT}
    expected.add(f'section-3~{A75_SPM_RSC[0]}')
    if SPM_UNIT_ID in nodes or {n['id'] for n in programme_units} != expected:
        raise ValueError(f'{metric} {payload["meta"]["year"]}: the A/75/6 special political missions changed')
    if any(n['parentId'] in expected for n in payload['nodes']):
        raise ValueError('An A/75/6 special political mission has rows below it; review the grouping')
    if any(set(nodes[i]['values']) != {'regular_budget'} for i in expected):
        raise ValueError('An A/75/6 special political mission has a value other than the regular budget')

    printed = metric in ('approved', 'proposed')
    year = payload['meta']['year']
    column, measure = {'approved': (1, 'appropriation'), 'proposed': (2, 'requirements')}.get(metric, (None, None))

    def table5(row, label, page):
        return reviewed_reference(financial, citation_source, A75_SPM_ADD1.format(row, column),
                                  year, measure, label, page)

    def check_mission(mission, row):
        """The mission row of table 5 prints the amount shown (approved and proposed)."""
        if not printed:
            return
        observation = [o for o in financial['observations']
                       if o['observationId'] == A75_SPM_ADD1.format(row, column)]
        if len(observation) != 1 or int(observation[0]['money']['amountExact']) != mission['amount']:
            raise ValueError(f'{mission["id"]}: not the A/75/6 (Sect. 3)/Add.1 table 5 amount')

    unit = {
        'id': SPM_UNIT_ID, 'parentId': 'section-3', 'tier': 'budget_unit', 'kind': 'programme',
        'code': None, 'label': 'Special political missions', 'unitType': 'programme',
        'role': 'source_node',
    }
    new_nodes = [unit]
    children = []
    mission_rows = iter(A75_SPM_MISSION_ROWS)

    def move(old_suffix, parent_id, order, label=None, new_suffix=None):
        node = nodes[f'section-3~{old_suffix}']
        node['id'] = f'{parent_id}~{new_suffix or old_suffix}'
        node['parentId'] = parent_id
        node['tier'] = 'detail'
        node['kind'] = 'allocation' if label else 'subprogramme'
        node['order'] = order
        node.pop('unitType', None)
        node.pop('role', None)
        if label:
            node['label'] = label
        return node

    for order, (suffix, label, subtotal_row, page, members) in enumerate(A75_SPM_GROUPS):
        cluster_id = f'{SPM_UNIT_ID}~{suffix}'
        cluster = {'id': cluster_id, 'parentId': SPM_UNIT_ID, 'tier': 'detail', 'kind': 'allocation',
                   'code': None, 'label': label, 'order': order}
        missions = []
        for position, member in enumerate(members):
            row = next(mission_rows)
            mission = move(member, cluster_id, position)
            check_mission(mission, row)
            missions.append(mission)
        total = sum(m['amount'] for m in missions)
        if printed:
            amount, source = table5(subtotal_row, 'Subtotal', page)
            _rollup_fields(cluster, metric, amount, total)
            cluster['metricSources'] = {metric: {'regular_budget': [source]}}
            cluster['basis'] = 'printed'
        else:
            _rollup_fields(cluster, metric, total, total)
            cluster['basis'] = 'derived_available_funding_sum'
        new_nodes.append(cluster)
        new_nodes.extend(missions)
        children.append(cluster)
    for position, (suffix, row) in enumerate(A75_SPM_DIRECT, start=len(A75_SPM_GROUPS)):
        mission = move(suffix, SPM_UNIT_ID, position)
        check_mission(mission, row)
        new_nodes.append(mission)
        children.append(mission)
    old_rsc, new_rsc, rsc_label = A75_SPM_RSC
    rsc = move(old_rsc, SPM_UNIT_ID, len(children), label=rsc_label, new_suffix=new_rsc)
    new_nodes.append(rsc)
    children.append(rsc)

    total = sum(n['amount'] for n in children)
    if printed:
        amount, source = table5(49, 'Total', 28)
        _rollup_fields(unit, metric, amount, total)
        unit['metricSources'] = {metric: {'regular_budget': [source]}}
        unit['basis'] = 'printed'
    else:
        missions_total = total - rsc['amount']
        if abs(missions_total - A75_SPM_EXPENDITURE_2019) > ROUNDING_TOLERANCE:
            raise ValueError(f'2019 special political missions {missions_total:,} differ from table 7')
        _rollup_fields(unit, metric, total, total)
        unit['basis'] = 'derived_available_funding_sum'
    if unit['amount'] != total or any(c['amount'] != sum(n['amount'] for n in new_nodes if n['parentId'] == c['id'])
                                      for c in children if c['id'].rsplit('~', 1)[1].startswith('cluster-')):
        raise ValueError(f'{metric} {year}: the A/75/6 special political missions do not add up')

    moved = {id(n) for n in new_nodes}
    first = next(i for i, n in enumerate(payload['nodes']) if id(n) in moved)
    rest = [n for n in payload['nodes'] if id(n) not in moved]
    payload['nodes'] = rest[:first] + new_nodes + rest[first:]
    after = sum(n['amount'] for n in payload['nodes'] if n['parentId'] == 'section-3')
    if (section['amount'], after) != before:
        raise ValueError(f'{metric} {year}: grouping the missions changed Section 3')
    units = [n for n in payload['nodes'] if n['tier'] == 'budget_unit']
    payload['meta']['metricCoverage'] = {
        'budgetUnits': len(units),
        'byMetric': {metric: sum(bool(n['values']) for n in units)},
    }


# --------------------------------------------------------------------------
# Entity acronyms of PPB 2026 (A/80/6), and UN Women in every edition
# --------------------------------------------------------------------------

# The entity dimension of edition 2026 gives four entities other acronyms than
# the other six editions, which use the System Chart short names. The tile
# caption shows the acronym, so the same office would change its name for one
# year. Only `entity.acronym` changes; the citations and the section label
# keep the printed labels ("17. UN-Women").
# UN Women: the site's display name is "UN Women" (System Chart short name,
# python/utils.py ENTITY_MAPPING), which edition 2026 already gives; the other
# editions give "UN-Women" as printed in the budget documents.
# edition -> entity id -> (release acronym, displayed acronym).
UN_WOMEN_ENTITY = 'entity:united-nations-entity-for-gender-equality-and-the-empowe:db39785d0f'
REVIEWED_ENTITY_ACRONYMS = {
    2026: {
        'entity:office-of-the-special-representative-of-the-secretary-ge:36aaf7096f': ('OSRSG-CAAC', 'SRSG-CAAC'),
        'entity:office-of-the-special-representative-of-the-secretary-ge:69920669e2': ('OSRSG-SVC', 'SRSG-SVC'),
        'entity:office-of-the-special-representative-of-the-secretary-ge:9a789bfb19': ('OSRSG-VAC', 'SRSG-VAC'),
        'entity:office-of-the-victims-rights-advocate:5e396287da': ('VRA', 'OVRA'),
    },
    **{
        edition: {UN_WOMEN_ENTITY: ('UN-Women', 'UN Women')}
        for edition in (2021, 2022, 2023, 2024, 2025, 2027)
    },
}


def normalize_entity_acronyms(payload, edition):
    """Give an entity the acronym that the other editions use (`REVIEWED_ENTITY_ACRONYMS`)."""
    reviewed = REVIEWED_ENTITY_ACRONYMS.get(edition, {})
    applied = set()
    for node in payload['nodes']:
        entity = node.get('entity')
        if not entity or entity['id'] not in reviewed:
            continue
        release, common = reviewed[entity['id']]
        if entity.get('acronym') != release:
            raise ValueError(f"PPB {edition} {node['id']}: acronym {entity.get('acronym')!r} is not the reviewed {release!r}")
        node['entity'] = {**entity, 'acronym': common}
        applied.add(entity['id'])
    if applied != set(reviewed):
        raise ValueError(f'PPB {edition}: reviewed acronyms not applied: {sorted(set(reviewed) - applied)}')
