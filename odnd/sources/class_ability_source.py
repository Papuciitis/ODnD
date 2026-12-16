"""Keep printed class options and supported sheet bonuses in the same source entry."""
from collections import Counter
from copy import deepcopy
import re

from odnd.character.character_automation import items, keys, obj, text


def local_mechanics(value, name, where):
    """Expand short bonuses into the existing, validated mechanics vocabulary."""
    definition = deepcopy(obj(value.get('automation', {}), where + '.automation'))
    if 'bonuses' not in value:
        return definition
    bonuses = value['bonuses']
    if isinstance(bonuses, dict):
        if not bonuses:
            raise ValueError(f'{where}.bonuses: expected at least one bonus')
        extra = {'add': deepcopy(bonuses)}
    else:
        equipment = []
        for row in items(bonuses, where + '.bonuses'):
            row = obj(row, where + '.bonuses')
            effects = {key: amount for key, amount in row.items() if key not in {'when', 'upgrades'}}
            if 'when' not in row or not effects:
                raise ValueError(f'{where}.bonuses: conditional bonuses require when and numeric effects')
            rule = {'source': name, 'when': row['when'], 'effects': effects}
            if 'upgrades' in row:
                rule['upgrades'] = deepcopy(row['upgrades'])
            equipment.append(rule)
        if not equipment:
            raise ValueError(f'{where}.bonuses: expected at least one conditional bonus')
        extra = {'add': {'equipmentRules': equipment}}
    definition['effects'] = [extra, *items(definition.get('effects', []), where + '.automation.effects')]
    return definition


def prepare(feature, where):
    """Restore a printed list without reinterpreting nested bullets as prerequisites."""
    if 'options' not in feature:
        return [], []
    keys(feature, {'heading', 'level', 'view', 'intro', 'outro', 'options', 'automation', 'bonuses', 'choice_layout'}, where)
    body = text(feature.get('intro'), where + '.intro')
    options = items(feature['options'], where + '.options')
    if not options:
        raise ValueError(f'{where}.options: expected at least one printed option')
    from odnd.character.character_rules import OPTION_SEPARATOR, _bullet_options, _heading_options, _option_name
    nodes = []
    printed_options = []
    for index, value in enumerate(options):
        location = where + f'.options[{index + 1}]'
        keys(value, {'name', 'rules', 'bonuses', 'automation', 'format'}, location)
        rules = text(value.get('rules'), location + '.rules')
        if 'name' in value:
            name = text(value['name'], location + '.name').strip()
            if '\n' in name or '\r' in name or re.search(OPTION_SEPARATOR, name) or name.startswith('*'):
                raise ValueError(f'{location}.name: expected a single option name')
            style = value.get('format', 'bullet')
            if style == 'bullet':
                # The explicit entry owns its whole rule block. Its bullets
                # describe this option rather than introducing sibling picks.
                lines = rules.split('\n')
                rules = '* ' + name + ' - ' + '\n'.join(
                    '  ' + line if index and line.strip() else line
                    for index, line in enumerate(lines))
            elif style == 'heading':
                rules = name + ' - ' + rules
            elif style == 'group':
                rules = '* ' + name + '\n' + rules
            elif style == 'text':
                rules = '* ' + rules
            else:
                raise ValueError(f'{location}.format: expected bullet, heading, group or text')
        elif 'format' in value:
            raise ValueError(f'{location}: format requires a name')
        first = rules.splitlines()[0].strip()
        first = re.sub(r'^\*\s+', '', first)
        parsed_name = _option_name(first)
        if parsed_name == first:
            parsed_name = first.split('. ')[0].rstrip('.')
        if 'name' in value and parsed_name != name:
            raise ValueError(f'{location}: name must match the printed option')
        name = parsed_name
        parsed = (_bullet_options(rules, not re.search(OPTION_SEPARATOR, first))
                  if rules.lstrip().startswith('*') else _heading_options(rules))
        if len(parsed) != 1 or parsed[0][0] != name:
            raise ValueError(f'{location}: rules must contain one printed option; put other options in separate entries')
        printed_options.append({'name': name, 'details': parsed[0][1]})
        nodes.append((name, value))
        # Literal blocks retain printed whitespace. A newly appended option also
        # starts on a new line when the previous block uses YAML's |- style.
        if not body.endswith('\n'):
            body += '\n'
        body += rules
    totals = Counter(name for name, _ in nodes)
    occurrences = Counter()
    declarations = []
    for name, value in nodes:
        occurrences[name] += 1
        location = where + ' / ' + name
        definition = local_mechanics(value, name, location)
        if definition:
            target = {'option': name}
            if totals[name] > 1:
                target['occurrence'] = occurrences[name]
            declarations.append({'target': target, 'mechanics': definition, 'where': location})
    if 'outro' in feature:
        outro = text(feature.pop('outro'), where + '.outro')
        body = body.rstrip('\n') + '\n\n' + outro
        # The existing prose reader retains closing paragraphs with the final
        # printed option. Keep that contract while authors store the note once,
        # after the complete sortable list.
        printed_options[-1]['details'] = printed_options[-1]['details'].rstrip('\n') + '\n\n' + outro.rstrip()
    feature.pop('intro')
    feature.pop('options')
    feature['body'] = body
    return declarations, printed_options
