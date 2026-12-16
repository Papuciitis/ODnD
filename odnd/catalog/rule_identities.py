"""Deterministic references generated from the current authored content."""
from contextlib import contextmanager
from contextvars import ContextVar
import json

_active = ContextVar('vara_rule_references', default=None)


def encoded(parts):
    return json.dumps(parts, ensure_ascii=False, separators=(',', ':'))


def source_reference(section, entry):
    return encoded([section, entry.get('group', ''), entry['name']])


def entry_id(section, entry):
    if entry.get('entryId'):
        return entry['entryId']
    details = entry.get('details')
    authored = details.get('id') if isinstance(details, dict) else None
    if authored is not None:
        if not isinstance(authored, str) or not authored.strip() or authored != authored.strip():
            raise ValueError('entry id must be nonempty text without surrounding whitespace')
        return encoded([section, '' if section == 'magic-items' else 'id', authored])
    return source_reference(section, entry)


def node_id(parent, *parts):
    """Append readable components without re-encoding the parent at each level."""
    def segment(value):
        return str(value).replace('%', '%25').replace('/', '%2F')
    return parent + '/' + '/'.join(segment(part) for part in parts)


def entry_lookup(sections):
    """Resolve current authored selectors and generated entry tokens."""
    section_list = list(sections.values()) if isinstance(sections, dict) else sections
    result = {}
    for section in section_list:
        for entry in section['entries']:
            for reference in (source_reference(section['key'], entry), entry_id(section['key'], entry)):
                if reference in result and result[reference][1] is not entry:
                    raise ValueError('duplicate current entry reference: ' + reference)
                result[reference] = (section['key'], entry)
    return result


class References:
    """A build's current source coordinates, with no external registry or history."""
    def __init__(self):
        self.entries = {}

    def attach(self, sections):
        section_list = list(sections.values()) if isinstance(sections, dict) else sections
        seen = set()
        for section in section_list:
            for entry in section['entries']:
                value = entry_id(section['key'], entry)
                if value in seen:
                    raise ValueError('duplicate compiled entry reference: ' + value)
                seen.add(value)
                entry['entryId'] = value
        self.entries = {key: entry_id(section, entry)
                        for key, (section, entry) in entry_lookup(section_list).items()}

    def resolve(self, value):
        return self.entries.get(value, value)


@contextmanager
def using_references(references):
    token = _active.set(references)
    try:
        yield references
    finally:
        _active.reset(token)


def current_references():
    return _active.get()


def reference_id(value):
    references = _active.get()
    return references.resolve(value) if references else value
