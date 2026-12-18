"""Compile the current readable feat fields into the shared mechanics model."""
from copy import deepcopy

from odnd.character.character_automation import NUMERIC_EFFECTS, flag, items, mechanics, number, obj, text
from odnd.catalog.rules_configuration import ability_codes


FIELDS = {
    'choices': 'choices', 'effects': 'effects', 'notes': 'notes', 'grants': 'grants', 'vision': 'vision',
    'resources': 'resources', 'actions': 'actions', 'hex_grants': 'hex_grants',
    'repeat_requirements': 'repeatRequirements', 'ability_increase': 'abilityIncrease',
    'training': 'trainingProgressions', 'context_rules': 'contextRules',
    'spell_modifiers': 'spellModifiers', 'casting_class': 'castingClass',
}
RETIRED = ({'automation', 'automation_rules', 'requires', 'prerequisites'}
           | (set(FIELDS.values()) - set(FIELDS)) | {'repeatLimit'})


def _choices(raw, label):
    choices, printed = deepcopy(items(raw, label + '.choices')), []
    for row in choices:
        obj(row, label + '.choice')
        if 'name' in row:
            if 'label' in row:
                raise ValueError(f'{label}: use choice name without a second label')
            row['label'] = text(row.pop('name'), label + '.choice.name')
        location = label + '.choices.' + text(row.get('key'), label + '.choice.key')
        if row.get('type') == 'ability' and 'abilities' not in row:
            dynamic = any(flag(row[key], location + '.' + key)
                          for key in ('includeCastingAbilities', 'includeCombatAbility') if key in row)
            row['abilities'] = [] if dynamic else list(ability_codes())
        if 'bonuses_per_value' in row and 'value_range' not in row:
            raise ValueError(f'{location}: bonuses_per_value needs value_range')
        if 'value_range' in row:
            bounds = items(row.pop('value_range'), location + '.value_range')
            if len(bounds) != 2:
                raise ValueError(f'{location}: value_range needs a minimum and maximum')
            low, high = (number(value, location + '.value_range', 0, 100) for value in bounds)
            if low > high or 'options' in row or row.get('type', 'select') != 'select':
                raise ValueError(f'{location}: value_range needs ordered bounds and no other options')
            bonuses = obj(row.pop('bonuses_per_value', {}), location + '.bonuses_per_value')
            if bonuses.keys() - NUMERIC_EFFECTS:
                raise ValueError(f'{location}: bonuses_per_value supports only fixed numeric bonuses')
            bonuses = {key: number(value, location + '.bonuses_per_value.' + key) for key, value in bonuses.items()}
            row['options'] = [{'name': str(value), **({'bonuses': {key: value * amount for key, amount in bonuses.items()}}
                                                    if bonuses else {})} for value in range(low, high + 1)]
        if 'options' not in row:
            continue
        for option in items(row['options'], location + '.options'):
            obj(option, location + '.option')
            name = text(option.get('name'), location + '.option.name')
            if 'effects' in option or 'details' in option:
                raise ValueError(f'{location}: use option bonuses and rules')
            option.setdefault('id', name)
            if 'bonuses' in option:
                option['effects'] = option.pop('bonuses')
            if 'rules' in option:
                rules = text(option.pop('rules'), location + '.' + name + '.rules')
                option['details'] = rules
                printed.append(f'* {name}: {rules}')
    return choices, printed


def _ability_increase(rule):
    positive = lambda changes: any(amount > 0 for amount in changes.values())
    return any(row.get('target') == 'abilities' and row.get('amount', 1) > 0
               or positive(row.get('add', {}).get('abilities', {})) for row in rule['effects']) or any(
        positive(option.get('effects', {}).get('abilities', {}))
        for choice in rule['choices'] for option in choice.get('options', []))


def normalize(entry):
    """One current feat source format; no legacy-source or saved-sheet adapter."""
    label = entry['name']
    fields = obj(entry['details'], label + ' feat fields')
    if 'rules' in fields:
        if 'description' in fields:
            raise ValueError(f'{label}: use rules without a second description')
        rule = text(fields['rules'], label + '.rules')
        restored = {('description' if key == 'rules' else key): (rule if key == 'rules' else value)
                    for key, value in fields.items()}
        fields.clear()
        fields.update(restored)
    retired = RETIRED & fields.keys()
    if retired:
        raise ValueError(f'{label}: retired feat fields {", ".join(sorted(retired))}; use the current root feat fields')
    definition = {target: fields.pop(source) for source, target in FIELDS.items() if source in fields}
    repeat = fields.pop('repeat', 1)
    definition['repeatLimit'] = 100 if repeat == 'unlimited' else number(repeat, label + '.repeat', 1, 100)
    if 'bonuses' in fields:
        definition['effects'] = [{'add': fields.pop('bonuses')}, *items(definition.get('effects', []), label + '.effects')]
    definition['choices'], printed = _choices(definition.get('choices', []), label)
    if printed:
        description = fields.get('description', '')
        if not isinstance(description, str):
            raise ValueError(f'{label}: description must be text when options have rules')
        fields['description'] = '\n\n'.join(part for part in (description.rstrip(), '\n'.join(printed)) if part)
    rule = mechanics(definition, label)
    rule.setdefault('abilityIncrease', _ability_increase(rule))
    entry['automation'] = rule
