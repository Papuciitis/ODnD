"""Restore current reading shapes from name-first class feature records."""
import re

from odnd.character.character_automation import items, keys, text


def prepare(details, where):
    for record in items(details.get('sections', []), where + '.sections'):
        if not isinstance(record, dict):
            continue
        for source, target in [('name', 'heading'), ('rules', 'body')]:
            if source not in record:
                continue
            if target in record:
                raise ValueError(f'{where}: use {source} without a second {target}')
            record[target] = record.pop(source)
    for heading, values in list(details.items()):
        if not re.fullmatch(r'lvl\s+\d+', heading, re.I) or not isinstance(values, list):
            continue
        restored = {}
        for record in values:
            keys(record, {'name', 'rules', 'bonuses', 'automation', 'choice_layout', 'option_automation'}, where + ' / ' + heading)
            name = text(record.get('name'), where + ' / ' + heading + '.name')
            if name in restored:
                raise ValueError(f'{where} / {heading}: duplicate feature name {name}')
            if 'rules' not in record:
                raise ValueError(f'{where} / {name}: expected rules')
            annotations = {key: value for key, value in record.items() if key not in {'name', 'rules'}}
            restored[name] = {'rules': record['rules'], **annotations} if annotations else record['rules']
        details[heading] = restored
