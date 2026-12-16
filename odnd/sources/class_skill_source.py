"""Compile human-authored skill entries into the existing text tree and mechanics."""
from collections import Counter
import re

from odnd.character.character_automation import items, keys, text
from odnd.sources.class_ability_source import local_mechanics


def prepare(feature, where):
    """Consume intro/skills; return declarations bound to their actual tree nodes."""
    if 'skills' not in feature:
        return []
    keys(feature, {'heading', 'view', 'level', 'intro', 'outro', 'root_format', 'skills', 'automation', 'choice_layout'}, where)
    if 'view' in feature and feature['view'] != 'skill-tree':
        raise ValueError(f'{where}: a structured skills view must be skill-tree')
    intro = text(feature.get('intro'), where + '.intro').strip()
    root_format = feature.get('root_format', 'bullet')
    if root_format not in {'bullet', 'heading'}:
        raise ValueError(f'{where}.root_format: expected bullet or heading')
    from odnd.character.character_rules import OPTION_SEPARATOR, _option_name, _tree_options
    lines, nodes = [], []

    def walk(values, depth=0, parent=None):
        for index, value in enumerate(items(values, where + '.skills')):
            location = where + f'.skills[{index + 1}]'
            keys(value, {'name', 'rules', 'bonuses', 'automation', 'children'}, location)
            rule = text(value.get('rules'), location + '.rules').strip()
            first, *rest = rule.splitlines()
            if 'name' in value:
                name = text(value['name'], location + '.name').strip()
                if '\n' in name or '\r' in name or re.search(OPTION_SEPARATOR, name) or name.startswith('*'):
                    raise ValueError(f'{location}.name: expected a single skill name')
                first = name + ' - ' + first
            else:
                if not re.search(OPTION_SEPARATOR, first) or re.match(r'^\s*\*', first):
                    raise ValueError(f'{location}: use name and rules, or begin rules with Skill name - Full rule; use children for branches')
                name = _option_name(first)
            location = where + ' / ' + name
            node_index = len(nodes)
            nodes.append({'name': name, 'parent': parent, 'value': value, 'where': location})
            lines.append(first if depth == 0 and root_format == 'heading' else '  ' * depth + '* ' + first)
            # Embedded crafting/item bullets retain their authored indentation.
            # They are prose within this skill, rather than prerequisite nodes.
            lines.extend(rest)
            if 'children' in value:
                walk(value['children'], depth + 1, node_index)

    walk(feature['skills'])
    if not nodes:
        raise ValueError(f'{where}: skills must contain at least one named skill')
    body = intro + '\n\n' + '\n'.join(lines)
    if 'outro' in feature:
        body += '\n\n' + text(feature['outro'], where + '.outro').strip()
    parsed = _tree_options('source-check', body)
    indices = {option['id']: index for index, option in enumerate(parsed)}
    actual = [(option['name'], indices[option['requires'][0]] if option['requires'] else None) for option in parsed]
    expected = [(node['name'], node['parent']) for node in nodes]
    if actual != expected:
        raise ValueError(f'{where}: rules contain additional skill branches; put skills in children and keep item sublists indented by one space')

    totals = Counter(node['name'] for node in nodes)
    occurrences = Counter()
    declarations = []
    for node in nodes:
        value, name, location = node['value'], node['name'], node['where']
        occurrences[name] += 1
        definition = local_mechanics(value, name, location)
        if definition:
            target = {'option': name}
            if totals[name] > 1:
                target['occurrence'] = occurrences[name]
            declarations.append({'target': target, 'mechanics': definition, 'where': location})
    feature.pop('intro')
    feature.pop('skills')
    feature.pop('outro', None)
    feature.pop('root_format', None)
    feature['body'] = body
    return declarations
