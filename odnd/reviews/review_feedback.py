"""Apply the author's saved review decisions to the compiled review queue."""

from collections import Counter, defaultdict
import json
from pathlib import Path

from odnd.reviews.spreadsheet_review import review_source


BACKUP_PATH = Path('reference/reviews/pending-review-feedback.json')
BACKUP_KIND = 'vara.pending-review-feedback'
IDENTITY_FIELDS = ('source', 'group', 'name')
RECORD_FIELDS = {*IDENTITY_FIELDS, 'decision', 'notes'}
RESOLVED = {'approved', 'rejected'}
DECISIONS = RESOLVED | {'', 'more-review'}


def _identity(record):
    return tuple(record[field] for field in IDENTITY_FIELDS)


def _case_key(identity):
    source, group, name = identity
    return source, group, name.lower()


def load_feedback(project_root):
    """Read the optional author-selected browser export outside published data."""
    path = project_root / BACKUP_PATH
    if not path.is_file():
        return None
    try:
        backup = json.loads(path.read_text(encoding='utf-8-sig'))
    except ValueError as exc:
        raise ValueError(f'{path}: {exc}') from exc
    if (not isinstance(backup, dict) or set(backup) != {'kind', 'version', 'records'}
            or backup['kind'] != BACKUP_KIND or type(backup['version']) is not int
            or backup['version'] != 1 or not isinstance(backup['records'], list)):
        raise ValueError(f'{path}: expected a Pending reviews backup JSON file (version 1)')

    feedback = {}
    for index, record in enumerate(backup['records'], 1):
        context = f'{path}: record {index}'
        if (not isinstance(record, dict) or record.keys() != RECORD_FIELDS
                or any(not isinstance(value, str) for value in record.values()) or not record['name'].strip()):
            raise ValueError(f'{context}: expected source, group, name, decision and notes as plain text')
        identity = _identity(record)
        if identity in feedback:
            raise ValueError(f'{context}: duplicate review identity {identity!r}')
        if record['decision'] not in DECISIONS:
            raise ValueError(f'{context}: invalid review decision {record["decision"]!r}')
        feedback[identity] = {'decision': record['decision'], 'notes': record['notes']}
    return feedback


def apply_feedback(sections, feedback):
    review_section = sections['geomancy-review']
    cards = review_section['entries']
    card_counts = Counter(map(_identity, cards))
    case_counts = Counter(_case_key(_identity(card)) for card in cards)
    alternatives = defaultdict(list)
    for identity, response in feedback.items():
        alternatives[_case_key(identity)].append(response)

    remaining = []
    resolved = {}
    counts = Counter()
    for card in cards:
        identity = _identity(card)
        key = _case_key(identity)
        response = feedback.get(identity) if card_counts[identity] == 1 else None
        # A capitalization difference is accepted only when both sides are unambiguous.
        if response is None and case_counts[key] == 1 and len(alternatives[key]) == 1:
            response = alternatives[key][0]
        if response is not None:
            decision = response['decision']
            counts[decision] += 1
            if decision in RESOLVED:
                resolved[identity] = decision
                continue
            card['details']['author_feedback'] = response.copy()
            if decision == 'more-review' and card['details'].get('review_status') == 'rejected':
                card['details']['review_status'] = 'needs-design'
        if card['details'].get('review_status') == 'rejected':
            resolved[identity] = 'rejected'
            continue
        remaining.append(card)
    review_section['entries'] = remaining
    review_section['author_feedback'] = {
        'approved': counts['approved'], 'rejected': counts['rejected'],
        'more-review': counts['more-review'], 'cleared': counts[''],
        'unmatched': len(feedback) - sum(counts.values()),
    }

    if not resolved:
        return
    removed_routes = {(group, name) for _, group, name in resolved}
    removed_routes.difference_update((card['group'], card['name']) for card in remaining)
    for section in sections.values():
        for entry in section['entries']:
            if 'hex_review_links' in entry:
                _prune_links(entry, 'hex_review_links', 'entry', removed_routes)
    for card in remaining:
        if 'review_related_reviews' in card['details']:
            _prune_links(card['details'], 'review_related_reviews', 'name', removed_routes)
    for row in review_section.get('spreadsheet_review', {}).get('rows', []):
        reference = row.get('review')
        if not reference:
            continue
        decision = resolved.get((review_source(row['row']), reference['group'], reference['name']))
        if decision:
            row['author_decision'] = decision
            del row['review']


def _prune_links(entry, key, name, removed_routes):
    links = [link for link in entry[key] if (link['group'], link[name]) not in removed_routes]
    if links:
        entry[key] = links
    else:
        del entry[key]
