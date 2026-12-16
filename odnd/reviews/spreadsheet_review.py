"""Compare a preserved spell worksheet with the currently authored spell catalog.

Evidence stays outside published rules. Matches create review cards, never spells;
removing or renaming a live spell simply recomputes the coverage inventory.
"""

from copy import deepcopy
import json
from pathlib import Path
import re
from unicodedata import normalize

import yaml


DIRECTORY = Path('reference/spells/workbook')
FORMAT = 'odnd-spreadsheet-spells-v1'


def preview_cells(cells):
    """Lay out explicit workbook delimiters without changing the saved evidence."""
    result = {}
    for column in ('I', 'J', 'K', 'L'):
        value = cells.get(column, '')
        formatted = value.replace('||', '\n\n')
        if column == 'L' and (menu := re.search(r'\[([^\[\]]+)\]\s*$', formatted)):
            options = [part.strip() for part in menu[1].split(';') if part.strip()]
            if len(options) > 1 and all(re.match(r'^.{1,85}\s+[-–—]\s+\S', option) for option in options):
                formatted = formatted[:menu.start()].rstrip() + '\n\n' + '\n'.join('* ' + option for option in options)
        if formatted != value:
            result[column] = formatted
    return result


def title_key(value):
    value = normalize('NFKD', value).casefold().replace('&', ' and ')
    return ''.join(character for character in value if character.isalnum())


def load_workbook(project_root):
    """An optional source package; synthetic and frozen catalogs need no workbook."""
    directory = Path(project_root) / DIRECTORY
    path = directory / 'spells.json'
    if not path.is_file():
        return None
    document = json.loads(path.read_text(encoding='utf-8'))
    matches_path = directory / 'matches.yaml'
    matches = yaml.safe_load(matches_path.read_text(encoding='utf-8')) if matches_path.is_file() else {'matches': []}
    if not isinstance(matches, dict) or set(matches) != {'matches'}:
        raise ValueError('spreadsheet matches.yaml: expected matches list')
    return document, matches['matches']


def validate(document, aliases):
    if (not isinstance(document, dict) or document.get('format') != FORMAT
            or not isinstance(document.get('source'), dict)
            or not isinstance(document.get('headers'), dict) or not isinstance(document.get('rows'), list)):
        raise ValueError('spreadsheet evidence: expected a complete spell worksheet snapshot')
    source = document['source']
    if any(not isinstance(source.get(key), str) or not source[key].strip() for key in ('file', 'sheet', 'url')):
        raise ValueError('spreadsheet evidence: source requires file, sheet and URL')
    if any(not isinstance(key, str) or not isinstance(value, str) for key, value in document['headers'].items()):
        raise ValueError('spreadsheet evidence: headers must contain text')
    rows = {}
    for record in document['rows']:
        if (not isinstance(record, dict) or set(record) != {'row', 'cells'}
                or type(record['row']) is not int or record['row'] < 2 or record['row'] in rows
                or not isinstance(record['cells'], dict)
                or any(not isinstance(key, str) or not re.fullmatch('[A-Z]+', key)
                       or not isinstance(value, str) for key, value in record['cells'].items())):
            raise ValueError('spreadsheet evidence: invalid or duplicate worksheet row')
        rows[record['row']] = record['cells']
    if not isinstance(aliases, list):
        raise ValueError('spreadsheet aliases: expected a list')
    seen = set()
    for alias in aliases:
        if (not isinstance(alias, dict) or set(alias) - {'row', 'name', 'targets', 'reason', 'certainty'}
                or {'row', 'name', 'targets', 'reason'} - alias.keys()
                or type(alias['row']) is not int or alias['row'] in seen or alias['row'] not in rows):
            raise ValueError('spreadsheet aliases: invalid or duplicate row')
        if alias.get('certainty', 'supported') not in {'supported', 'possible'}:
            raise ValueError('spreadsheet aliases: certainty must be supported or possible')
        seen.add(alias['row'])
        if alias['name'] != rows[alias['row']].get('C'):
            raise ValueError(f"spreadsheet row {alias['row']}: alias must retain the source name")
        if (not isinstance(alias['reason'], str) or not alias['reason'].strip()
                or not isinstance(alias['targets'], list) or not alias['targets']):
            raise ValueError('spreadsheet aliases: targets and an inspected reason are required')
        for target in alias['targets']:
            if (not isinstance(target, dict) or set(target) != {'name', 'group'}
                    or any(not isinstance(value, str) or not value.strip() for value in target.values())):
                raise ValueError('spreadsheet aliases: targets require a current name and group')


def row_url(source, row):
    url = source['url']
    separator = '&' if '#' in url else '#'
    return url + separator + f'range=A{row}:M{row}'


def review_source(row):
    return f'../{DIRECTORY.as_posix()}/spells.json#spells!C{row}'


def apply_spreadsheet_review(sections, document, aliases):
    validate(document, aliases)
    spells = sections['spells']['entries']
    queue = sections['geomancy-review']['entries']
    existing_reviews = list(queue)
    by_name = {}
    for spell in spells:
        if spell['group'] != 'Magic rules':
            by_name.setdefault(title_key(spell['name']), []).append(spell)
    by_identity = {(spell['name'], spell['group']): spell for spell in spells}
    imports_by_origin = {}
    for spell in spells:
        source = spell.get('details', {}).get('source_workbook')
        if isinstance(source, dict):
            key = tuple(str(source.get(field, '')) for field in ('file', 'sheet', 'row'))
            imports_by_origin.setdefault(key, []).append(spell)
    aliases = {record['row']: record for record in aliases}
    report = {'source': deepcopy(document['source']), 'named': 0, 'matched': 0, 'unmatched': 0, 'possible': 0,
              'imported': 0, 'missing': 0, 'source_issues': 0,
              'rows': [], 'incomplete_rows': []}
    for record in document['rows']:
        row, cells = record['row'], record['cells']
        if not cells.get('C', '').strip():
            report['incomplete_rows'].append(deepcopy(record))
            continue
        name = cells['C']
        origin = (document['source']['file'], document['source']['sheet'], str(row))
        imported = imports_by_origin.get(origin, [])
        source_issues = list(dict.fromkeys(
            spell['details']['draft_note'].strip() for spell in imported
            if isinstance(spell['details'].get('draft_note'), str) and spell['details']['draft_note'].strip()))
        own_versions = {id(spell) for spell in imported}
        candidates = [spell for spell in by_name.get(title_key(name), []) if id(spell) not in own_versions]
        direct = bool(candidates)
        alias = aliases.get(row)
        if alias:
            candidates.extend(by_identity[(target['name'], target['group'])] for target in alias['targets']
                              if (target['name'], target['group']) in by_identity
                              and id(by_identity[(target['name'], target['group'])]) not in own_versions)
        candidates = list({(spell['name'], spell['group']): spell for spell in candidates}.values())
        matches = [{'name': spell['name'], 'group': spell['group']} for spell in candidates]
        possible = bool(matches) and not direct and alias is not None and alias.get('certainty') == 'possible'
        group = 'Spreadsheet · ' + cells.get('A', 'Unclassified').capitalize()
        coverage = {'row': row, 'name': name, 'magic_class': cells.get('A', ''), 'level': cells.get('B', ''),
                    'matches': matches, 'url': row_url(document['source'], row)}
        if imported:
            coverage['imported'] = [{'name': spell['name'], 'group': spell['group']} for spell in imported]
            report['imported'] += 1
        if source_issues:
            coverage['source_issues'] = source_issues
            report['source_issues'] += 1
        if not matches and not imported:
            report['missing'] += 1
        if alias:
            coverage['match_note'] = alias['reason']
        if possible:
            coverage['possible'] = True
            report['possible'] += 1
        report['named'] += 1
        report['matched' if matches else 'unmatched'] += 1
        report['rows'].append(coverage)
        if not matches and not source_issues:
            continue
        coverage['review'] = {'name': name, 'group': group}
        related = []
        for review in existing_reviews:
            origin = review.get('details', {}).get('review_origin', {})
            if origin.get('section') == 'spells' and any(
                    origin.get('entry') == match['name'] and origin.get('group') == match['group'] for match in matches):
                related.append({'name': review['name'], 'group': review['group']})
        details = {
            'review_kind': 'spreadsheet-comparison', 'review_status': 'needs-design',
            'review_decision': 'Choose the spreadsheet version, the current site version, or a revision combining them. No replacement has been approved.',
            'level': cells.get('B', ''),
            'review_spreadsheet': {**deepcopy(document['source']), 'row': row,
                                   'url': coverage['url'], 'headers': deepcopy(document['headers']),
                                   'cells': deepcopy(cells)},
            'review_current_spells': matches or deepcopy(coverage.get('imported', [])),
        }
        formatted = preview_cells(cells)
        if formatted:
            details['review_spreadsheet']['formatted_cells'] = formatted
        if imported:
            details['review_imported_spells'] = deepcopy(coverage['imported'])
        if possible:
            details['review_match_certainty'] = 'possible'
            details['review_decision'] = 'Possible overlap: first confirm whether these are versions of the same spell or separate spells. Then choose a version or revision. No identity or replacement has been approved.'
        if source_issues:
            details['review_source_issues'] = source_issues
            if not any(spell['details'].get('effect') for spell in imported):
                details['review_status'] = 'source-missing'
            if not matches:
                details['review_decision'] = 'Complete the missing source rules described below before approving this spell. The incomplete spell-list entry and original worksheet text remain available for reference.'
            else:
                details['review_decision'] += ' Resolve the supplied source issues below before approving the intended spell.'
        if alias:
            details['review_match_note'] = alias['reason']
        if related:
            details['review_related_reviews'] = related
        queue.append({'name': name, 'group': group, 'source': review_source(row), 'details': details})
    sections['geomancy-review']['spreadsheet_review'] = report
