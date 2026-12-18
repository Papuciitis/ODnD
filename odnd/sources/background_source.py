"""Compile ability-local background controls into the existing background source."""
from copy import deepcopy

from odnd.character.character_automation import LIST_EFFECTS, MAP_EFFECTS, NUMERIC_EFFECTS, items, keys, mechanics, obj, text
from odnd.sources.class_ability_source import local_mechanics


LIST_FIELDS = {'choices', 'effects', 'contextRules', 'resources', 'actions', 'spellModifiers', 'vision',
               'grants', 'baseGrants', 'featGrants', 'notes', 'facets', 'trainingProgressions'}
RESERVED_FIELDS = {'id', 'name', 'group', 'details', 'abilities', 'proficiencies',
                   'source', 'sources', 'related_entries', 'automation', 'automation_rules'}


def normalize(entry):
    """Restore the printed named fields; keep resource/action ownership unchanged."""
    if not isinstance(entry['details'], dict):
        return
    where = f"{entry['source']}: {entry['name']}"
    fields = obj(entry['details'], where)
    if 'abilities' in fields:
        restored = {}
        for key, value in fields.items():
            if key != 'abilities':
                restored[key] = value
                continue
            for record in items(value, where + '.abilities'):
                keys(record, {'name', 'rules', 'bonuses', 'automation'}, where + '.abilities')
                name = text(record.get('name'), where + '.abilities.name')
                if 'rules' not in record:
                    raise ValueError(f'{where} / {name}: a named ability needs rules')
                if name in restored or name in fields or name in RESERVED_FIELDS:
                    raise ValueError(f'{where}: duplicate or reserved ability name {name}')
                restored[name] = {key: item for key, item in record.items() if key != 'name'}
        fields.clear()
        fields.update(restored)
    definition = {}
    abilities = []
    for name, value in list(fields.items()):
        if name in {'automation', 'automation_rules'} or not isinstance(value, dict):
            continue
        if not {'rules', 'bonuses', 'automation'} & value.keys():
            continue
        location = where + ' / ' + name
        keys(value, {'rules', 'bonuses', 'automation'}, location)
        fields[name] = text(value.get('rules'), location + '.rules')
        local = local_mechanics(value, name, location)
        if local:
            abilities.append(name)
        if local and {'automation', 'automation_rules'} & fields.keys():
            raise ValueError(f'{location}: keep controls beside their abilities instead of mixing local and root automation')
        for key, raw in local.items():
            if key in LIST_FIELDS:
                definition.setdefault(key, []).extend(deepcopy(items(raw, location + '.' + key)))
            elif key in definition:
                raise ValueError(f'{location}: duplicate background field {key}')
            else:
                definition[key] = deepcopy(raw)
    if not definition:
        return
    # Separate abilities can contribute disjoint parts of the old fixed add.
    # Keep overlapping fields and conditional effects as distinct operations.
    effects = []
    for row in definition.get('effects', []):
        if (isinstance(row, dict) and set(row) == {'add'} and isinstance(row['add'], dict)
                and effects and isinstance(effects[-1], dict) and set(effects[-1]) == {'add'}
                and isinstance(effects[-1]['add'], dict) and not effects[-1]['add'].keys() & row['add'].keys()
                and (effects[-1]['add'].keys() | row['add'].keys()) <= NUMERIC_EFFECTS | MAP_EFFECTS | LIST_EFFECTS):
            effects[-1]['add'].update(row['add'])
        else:
            effects.append(row)
    if 'effects' in definition:
        definition['effects'] = effects
    # Validate once: one ability may declare the resource used by another.
    entry['automation'] = mechanics(definition, where + ' / ' + ', '.join(abilities))
