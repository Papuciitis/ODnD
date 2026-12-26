"""Opt-in class reading views preserve the printed rules and character choices."""
import re
from textwrap import dedent

from odnd.character.character_rules import _tree_options


def _upgrade_groups(body):
    """A heading paragraph followed by indented bullets folds as one group.

    Ordinary options start at the left margin, even immediately after a group.
    """
    lines = body.splitlines()
    groups = []
    start = 0
    for index, line in enumerate(lines):
        if not re.match(r'[^\s*•]', line) or (index and lines[index - 1].strip()):
            continue
        first = index + 1
        while first < len(lines) and not lines[first].strip():
            first += 1
        if first == len(lines) or not re.match(r'\s+[*•]\s+\S', lines[first]):
            continue
        end = first + 1
        while end < len(lines) and (not lines[end] or lines[end][0].isspace()):
            end += 1
        before = '\n'.join(lines[start:index]).strip()
        if before:
            groups.append({'body': before})
        groups.append({'heading': line.strip(), 'body': dedent('\n'.join(lines[first:end])).strip()})
        start = end
    if groups and start < len(lines):
        groups.append({'body': '\n'.join(lines[start:]).strip()})
    return groups


def attach(sections):
    for entry in sections['classes']['entries']:
        details = entry['details']
        if not isinstance(details, dict):
            continue
        for feature in details.get('sections', []):
            if not isinstance(feature, dict) or 'view' not in feature:
                continue
            where = f"{entry['source']}: {entry['name']} / {feature.get('heading', '')}"
            body = feature.get('body')
            if feature['view'] == 'grouped-upgrades':
                groups = _upgrade_groups(body) if isinstance(body, str) else []
                if not groups:
                    raise ValueError(f'{where}: grouped-upgrades needs headings with indented bullets')
                feature['reader_groups'] = groups
                continue
            if feature['view'] != 'skill-tree':
                raise ValueError(f'{where}.view: expected skill-tree or grouped-upgrades')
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
