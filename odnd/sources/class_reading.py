"""Opt-in reading projections reuse the character compiler's actual skill hierarchy."""
import re

from odnd.character.character_rules import _tree_options


def attach(sections):
    for entry in sections['classes']['entries']:
        details = entry['details']
        if not isinstance(details, dict):
            continue
        for feature in details.get('sections', []):
            if not isinstance(feature, dict) or 'view' not in feature:
                continue
            where = f"{entry['source']}: {entry['name']} / {feature.get('heading', '')}"
            if feature['view'] != 'skill-tree':
                raise ValueError(f'{where}.view: expected skill-tree')
            body = feature.get('body')
            if not isinstance(body, str):
                raise ValueError(f'{where}: skill-tree needs a printed text tree')
            options = _tree_options('reader', body)
            if not options:
                raise ValueError(f'{where}: skill-tree needs named skill bullets')
            indices = {option['id']: index for index, option in enumerate(options)}
            first = re.search(r'(?m)^\s*\*\s+', body)
            feature['reader_tree'] = {
                'intro': body[:first.start()].strip() if first else '',
                'nodes': [{'name': option['name'], 'rules': option['ownDetails'],
                           'parent': indices[option['requires'][0]] if option['requires'] else None}
                          for option in options],
            }
