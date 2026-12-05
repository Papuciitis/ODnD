"""Validate optional encounter labels authored with their monster statblocks."""
import unicodedata
import re

# Match the browser's trim()/\s behavior, including a pasted byte-order mark.
_SPACE = r'[\t-\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]'


def _trim(value):
    return re.sub(rf'^{_SPACE}+|{_SPACE}+$', '', value)


def normalize_theme(value, where):
    """One label is concise authoring shorthand; a list permits useful overlap."""
    scalar = isinstance(value, str)
    if scalar:
        value = _trim(value)
    values = [value] if scalar else value
    if not isinstance(values, list) or not values or scalar and not value:
        raise ValueError(f'{where} must be nonempty text or a nonempty list of theme names')
    labels, seen = [], set()
    for label in values:
        if not isinstance(label, str) or not _trim(label):
            raise ValueError(f'{where} must contain only nonempty theme names')
        label = _trim(label)
        key = re.sub(_SPACE + '+', ' ', _trim(unicodedata.normalize('NFKC', label))).lower()
        if key in seen:
            raise ValueError(f'{where} contains a duplicate theme: {label}')
        seen.add(key)
        labels.append(label)
    return labels[0] if scalar else labels


def validate_monster_themes(sections):
    for entry in sections['monsters']['entries']:
        details = entry['details']
        if 'encounter_theme' not in details:
            continue
        details['encounter_theme'] = normalize_theme(
            details['encounter_theme'], f"{entry['source']}: {entry['name']}: encounter_theme")
