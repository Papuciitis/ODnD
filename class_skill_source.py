"""Compile human-authored skill entries into the existing text tree and mechanics."""
from collections import Counter
from copy import deepcopy
import re

from character_automation import items, keys, obj, text


def prepare(feature, where):
    """Consume intro/skills; return declarations bound to their actual tree nodes."""
    if 'skills' not in feature:
        return []
    keys(feature, {'heading', 'view', 'level', 'intro', 'skills', 'automation', 'choice_layout'}, where)
    if feature.get('view') != 'skill-tree':
        raise ValueError(f'{where}: structured skills require view: skill-tree')
    intro = text(feature.get('intro'), where + '.intro').strip()
    from character_rules import OPTION_SEPARATOR, _option_name, _tree_options
    lines, nodes = [], []

    def walk(values, depth=0, parent=None):
        for index, value in enumerate(items(values, where + '.skills')):
            location = where + f'.skills[{index + 1}]'
            keys(value, {'rules', 'bonuses', 'automation', 'children'}, location)
            rule = text(value.get('rules'), location + '.rules').strip()
            first, *rest = rule.splitlines()
            if not re.search(OPTION_SEPARATOR, first) or re.match(r'^\s*\*', first):
                raise ValueError(f'{location}: rules must begin with Skill name - Full rule; use children for branches')
            name = _option_name(first)
            location = where + ' / ' + name
            node_index = len(nodes)
            nodes.append({'name': name, 'parent': parent, 'value': value, 'where': location})
            lines.append('  ' * depth + '* ' + first)
            # Embedded crafting/item bullets retain their authored indentation.
            # They are prose within this skill, rather than prerequisite nodes.
            lines.extend(rest)
            if 'children' in value:
                walk(value['children'], depth + 1, node_index)

    walk(feature['skills'])
    if not nodes:
        raise ValueError(f'{where}: skills must contain at least one named skill')
    body = intro + '\n\n' + '\n'.join(lines)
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
        definition = deepcopy(obj(value.get('automation', {}), location + '.automation'))
        if 'bonuses' in value:
            bonuses = value['bonuses']
            if isinstance(bonuses, dict):
                if not bonuses:
                    raise ValueError(f'{location}.bonuses: expected at least one bonus')
                extra = {'add': deepcopy(bonuses)}
            else:
                equipment = []
                for row in items(bonuses, location + '.bonuses'):
                    row = obj(row, location + '.bonuses')
                    if 'when' not in row or len(row) < 2:
                        raise ValueError(f'{location}.bonuses: conditional bonuses require when and numeric effects')
                    equipment.append({'source': name, 'when': row['when'],
                                      'effects': {key: amount for key, amount in row.items() if key != 'when'}})
                if not equipment:
                    raise ValueError(f'{location}.bonuses: expected at least one conditional bonus')
                extra = {'add': {'equipmentRules': equipment}}
            definition['effects'] = [extra, *items(definition.get('effects', []), location + '.automation.effects')]
        if definition:
            target = {'option': name}
            if totals[name] > 1:
                target['occurrence'] = occurrences[name]
            declarations.append({'target': target, 'mechanics': definition, 'where': location})
    feature.pop('intro')
    feature.pop('skills')
    feature['body'] = body
    return declarations
