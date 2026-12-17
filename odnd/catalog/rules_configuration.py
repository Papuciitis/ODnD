"""Validate shared rules and scope compiler helpers to one catalog's definitions."""
from contextlib import contextmanager
from contextvars import ContextVar
from copy import deepcopy
from pathlib import Path
import re

import yaml

from odnd.paths import ROOT


# These are the six persisted ability keys supported by the character schema.
# Names, skills and progression parameters come from the configuration instead.
ABILITY_IDS = ('str', 'dex', 'con', 'int', 'wis', 'cha')
ABILITY_SCORE_LIMIT = 1000000  # Existing persisted-score bound, not a game limit.
DEFAULT_PATH = ROOT / 'data/rules-config.yaml'
_active = ContextVar('vara_rules_configuration', default=None)


class ConfigurationLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        value = super().construct_mapping(node, deep=deep)
        if len(value) != len(node.value):
            raise ValueError('rules configuration: duplicate YAML field')
        return value


def fields(value, expected, label):
    if not isinstance(value, dict) or set(value) != set(expected):
        raise ValueError(f'{label}: expected only {", ".join(sorted(expected))}')


def text(value, label):
    if not isinstance(value, str) or not value.strip() or value != value.strip():
        raise ValueError(f'{label}: expected nonempty text without surrounding whitespace')
    return value


def integer(value, label, minimum, maximum=100):
    if isinstance(value, bool) or not isinstance(value, int) or not minimum <= value <= maximum:
        raise ValueError(f'{label}: expected an integer from {minimum} to {maximum}')
    return value


def validate(value):
    expected = {'version', 'abilities', 'skills', 'magicTraditions', 'magicSortOrder', 'levels', 'proficiency', 'abilityModifiers', 'conditions', 'equipment'}
    if isinstance(value, dict) and 'abilityScoreGeneration' in value:
        expected.add('abilityScoreGeneration')
    if isinstance(value, dict) and 'deathSaves' in value:
        expected.add('deathSaves')
    fields(value, expected, 'rules configuration')
    integer(value['version'], 'configuration version', 1, 1)
    fields(value['abilities'], ABILITY_IDS, 'abilities')
    result = deepcopy(value)
    result['abilities'] = {key: text(value['abilities'][key], 'ability name') for key in ABILITY_IDS}
    if len({name.casefold() for name in result['abilities'].values()}) != len(ABILITY_IDS):
        raise ValueError('ability names must be unique')
    skills = value['skills']
    if not isinstance(skills, dict) or not skills:
        raise ValueError('skills must be a nonempty mapping')
    seen = set()
    for name, ability in skills.items():
        text(name, 'skill name')
        if '.' in name or name.casefold() in seen or name.casefold() in {'__proto__', 'constructor', 'prototype'} or ability not in ABILITY_IDS:
            raise ValueError('skill names must be unique, avoid periods/reserved keys and reference a supported ability')
        seen.add(name.casefold())
    traditions = value['magicTraditions']
    if not isinstance(traditions, list) or not traditions:
        raise ValueError('magicTraditions must be a nonempty list')
    ids, names = set(), set()
    for tradition in traditions:
        fields(tradition, {'id', 'name'}, 'magic tradition')
        identity = text(tradition['id'], 'tradition ID')
        name = text(tradition['name'], 'tradition name')
        if not re.fullmatch(r'[a-z][a-z0-9-]*', identity) or identity in {'__proto__', 'constructor', 'prototype'} or identity in ids or name.casefold() in names:
            raise ValueError('magic tradition IDs and names must be unique')
        ids.add(identity)
        names.add(name.casefold())
    order = value['magicSortOrder']
    if not isinstance(order, list) or len(order) != len(ids) or any(not isinstance(item, str) for item in order) or set(order) != ids:
        raise ValueError('magicSortOrder must list every magic tradition exactly once')
    fields(value['levels'], {'defaultMaximum'}, 'levels')
    integer(value['levels']['defaultMaximum'], 'default maximum level', 1)
    fields(value['proficiency'], {'base', 'levelsPerIncrease'}, 'proficiency')
    integer(value['proficiency']['base'], 'base proficiency', 0)
    integer(value['proficiency']['levelsPerIncrease'], 'proficiency interval', 1)
    fields(value['abilityModifiers'], {'base', 'pointsPerModifier'}, 'ability modifiers')
    integer(value['abilityModifiers']['base'], 'neutral ability score', 0, 1000000)
    integer(value['abilityModifiers']['pointsPerModifier'], 'ability modifier interval', 1, 1000000)
    if 'abilityScoreGeneration' in value:
        result['abilityScoreGeneration'] = ability_generation_settings(value['abilityScoreGeneration'])
    if 'deathSaves' in value:
        result['deathSaves'] = death_save_settings(value['deathSaves'])
    result['conditions'] = condition_settings(value['conditions'])
    result['equipment'] = equipment_settings(value['equipment'])
    return result


def death_save_settings(value):
    fields(value, {'successThreshold', 'successesOnSuccess', 'failuresOnFailure',
                   'naturalOneFailures', 'naturalTwentyHealing'}, 'death saves')
    for key, amount in value.items():
        integer(amount, 'death-save ' + key, 0 if key in {'successThreshold', 'naturalTwentyHealing'} else 1, 1000000)
    return deepcopy(value)


def ability_generation_settings(value):
    fields(value, {'pointBuy', 'standardArray', 'roll'}, 'ability score generation')
    result = deepcopy(value)
    point_buy = value['pointBuy']
    fields(point_buy, {'budget', 'costs'}, 'point buy')
    integer(point_buy['budget'], 'point-buy budget', 0, ABILITY_SCORE_LIMIT)
    costs = point_buy['costs']
    if not isinstance(costs, dict) or not costs:
        raise ValueError('point-buy costs must be a nonempty score mapping')
    normalized = {}
    for score, cost in costs.items():
        if isinstance(score, bool) or not isinstance(score, (int, str)):
            raise ValueError('point-buy score keys must be canonical integers')
        try:
            number = int(score)
        except ValueError:
            raise ValueError('point-buy score keys must be canonical integers') from None
        if str(number) != str(score) or str(number) in normalized:
            raise ValueError('point-buy score keys must be unique canonical integers')
        integer(number, 'point-buy ability score', 0, ABILITY_SCORE_LIMIT)
        normalized[str(number)] = integer(cost, 'point-buy cost', 0, ABILITY_SCORE_LIMIT)
    result['pointBuy']['costs'] = normalized
    scores = value['standardArray']
    if not isinstance(scores, list) or len(scores) != len(ABILITY_IDS):
        raise ValueError('standard array must contain exactly six ability scores')
    for score in scores:
        integer(score, 'standard-array ability score', 0, ABILITY_SCORE_LIMIT)
    roll = value['roll']
    fields(roll, {'dice', 'sides', 'dropLowest'}, 'ability score roll')
    dice = integer(roll['dice'], 'ability roll dice count', 1)
    sides = integer(roll['sides'], 'ability roll die sides', 2, ABILITY_SCORE_LIMIT)
    drop = integer(roll['dropLowest'], 'ability roll dropped dice', 0, dice - 1)
    if (dice - drop) * sides > ABILITY_SCORE_LIMIT:
        raise ValueError('ability roll maximum exceeds the supported ability-score bound')
    return result


def condition_settings(value):
    fields(value, {'healing', 'fatigue'}, 'conditions')
    result = deepcopy(value)
    if not isinstance(value['healing'], list):
        raise ValueError('condition healing rules must be a list')
    seen = set()
    for row in value['healing']:
        fields(row, {'name', 'numerator', 'divisor', 'rounding'}, 'condition healing')
        name = text(row['name'], 'condition name').casefold()
        if name in seen or row['rounding'] not in {'up', 'down'}:
            raise ValueError('healing condition names must be unique and rounding must be up or down')
        seen.add(name)
        integer(row['numerator'], 'healing numerator', 0)
        integer(row['divisor'], 'healing divisor', 1)
    fatigue = value['fatigue']
    fields(fatigue, {'name', 'maximum', 'penalties', 'shortRest', 'longRestClears'}, 'fatigue')
    text(fatigue['name'], 'fatigue name')
    maximum = integer(fatigue['maximum'], 'maximum fatigue', 1)
    fields(fatigue['shortRest'], {'ability', 'minimum'}, 'fatigue recovery')
    if fatigue['shortRest']['ability'] not in ABILITY_IDS or type(fatigue['longRestClears']) is not bool:
        raise ValueError('fatigue recovery requires a supported ability and a boolean clear flag')
    integer(fatigue['shortRest']['minimum'], 'minimum fatigue recovery', 0)
    if not isinstance(fatigue['penalties'], dict):
        raise ValueError('fatigue penalties must be a mapping')
    penalties = {}
    for level, penalty in fatigue['penalties'].items():
        try:
            number = int(level)
        except (ValueError, TypeError):
            raise ValueError('fatigue penalty levels must be integers') from None
        if str(number) != str(level) or not 1 <= number <= maximum or str(number) in penalties:
            raise ValueError('fatigue penalty levels must be unique supported levels')
        if not isinstance(penalty, dict) or set(penalty) not in ({'flat'}, {'die'}):
            raise ValueError('a fatigue penalty must specify flat or die')
        key = next(iter(penalty))
        integer(penalty[key], 'fatigue penalty', 2 if key == 'die' else 0)
        penalties[str(number)] = deepcopy(penalty)
    result['fatigue']['penalties'] = penalties
    return result


def equipment_settings(value):
    fields(value, {'attunementLimit', 'armor', 'weapons'}, 'equipment')
    integer(value['attunementLimit'], 'attunement limit', 0)
    armor = value['armor']
    fields(armor, {'bulkName', 'slowName', 'bulkDexterityPerPoint', 'bulkStrengthPerPoint', 'minimumAC', 'unarmoredBaseAC', 'slowFeetPerPoint'}, 'armor parameters')
    weapons = value['weapons']
    fields(weapons, {'agileName', 'balancedName', 'effortName', 'overdrawName', 'reachName', 'meleeAbility', 'rangedAbility', 'agileAbility', 'balancedAbilities', 'effortAbility', 'overdrawAbility', 'shieldAbility', 'baseReach', 'reachTiers', 'blockDCBase'}, 'weapon parameters')
    for key, raw in [*armor.items(), *weapons.items()]:
        if key.endswith('Name'):
            if not isinstance(raw, str) or not re.fullmatch(r'[A-Za-z][A-Za-z -]*', raw):
                raise ValueError('property names must contain letters, spaces or hyphens')
        elif key.endswith('Ability'):
            if raw not in ABILITY_IDS:
                raise ValueError('equipment requires a supported ability')
        elif key not in {'balancedAbilities', 'reachTiers'}:
            integer(raw, 'equipment parameter', 0)
    choices = weapons['balancedAbilities']
    if not isinstance(choices, list) or not choices or any(code not in ABILITY_IDS for code in choices) or len(set(choices)) != len(choices):
        raise ValueError('Balanced requires unique supported abilities')
    tiers = weapons['reachTiers']
    if not isinstance(tiers, dict) or not tiers:
        raise ValueError('Reach requires tier distances')
    for key, distance in tiers.items():
        if not isinstance(key, str) or not re.fullmatch(r'[IVX]+', key):
            raise ValueError('Reach tier keys must be Roman numerals')
        integer(distance, 'Reach distance', 0)
    return deepcopy(value)


def load_configuration(path=None):
    path = Path(path) if path is not None else DEFAULT_PATH
    try:
        return validate(yaml.load(path.read_text(encoding='utf-8-sig'), Loader=ConfigurationLoader))
    except (ValueError, TypeError, yaml.YAMLError) as exc:
        raise ValueError(f'{path.name}: {exc}') from exc


_default = load_configuration()


def configuration():
    return _active.get() or _default


@contextmanager
def using(value=None):
    token = _active.set(validate(configuration() if value is None else value))
    try:
        yield configuration()
    finally:
        _active.reset(token)


class CompiledCatalog(list):
    """Keep the existing JSON-array contract while carrying compiler configuration."""
    def __init__(self, sections, selected):
        super().__init__(sections)
        self.configuration = selected


def ability_codes():
    return tuple(configuration()['abilities'])


def ability_names():
    return {key: name.lower() for key, name in configuration()['abilities'].items()}


def skill_names():
    return tuple(configuration()['skills'])


def tradition_ids():
    return tuple(row['id'] for row in configuration()['magicTraditions'])


def default_maximum():
    return configuration()['levels']['defaultMaximum']


def decorate_definitions(sections, selected):
    armor, weapons = selected['equipment']['armor'], selected['equipment']['weapons']
    properties = {armor['bulkName']: 'bulk', armor['slowName']: 'slow',
                  **{weapons[key + 'Name']: key for key in ('agile', 'balanced', 'effort', 'overdraw', 'reach')}}
    for section in sections:
        for entry in section['entries']:
            name = entry['name'].casefold()
            if section['key'] == 'conditions':
                if name == selected['conditions']['fatigue']['name'].casefold():
                    entry['ruleMechanics'] = {'kind': 'fatigue'}
                elif any(name == rule['name'].casefold() for rule in selected['conditions']['healing']):
                    entry['ruleMechanics'] = {'kind': 'healing', 'name': entry['name']}
            elif section['key'] in {'rules', 'weapon-rules'}:
                for label, identity in properties.items():
                    if name == label.casefold() or name.startswith(label.casefold() + ' '):
                        entry['ruleMechanics'] = {'kind': 'equipment', 'property': identity}
                        break
