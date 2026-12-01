"""Validate class profiles and compile their references without class-name adapters."""
from copy import deepcopy
import json
import re

from character_automation import ABILITIES, NUMERIC_EFFECTS, flag, items, keys, number, obj, selector, text
from rules_configuration import default_maximum, tradition_ids


def strings(value, label):
    return [text(item, label) for item in items(value, label)]


def recovery(value, label):
    if value not in ('manual', 'short', 'long'):
        raise ValueError(f'{label}: recovery must be manual, short or long')
    return None if value == 'manual' else value


def formula(value, label):
    keys(value, {'basis', 'divisor', 'rounding', 'minimum'}, label)
    result = {'basis': value.get('basis', 'classLevel'),
              'divisor': number(value.get('divisor', 1), label, 1, 100),
              'rounding': value.get('rounding', 'up')}
    if result['basis'] not in {'classLevel', 'characterLevel'} or result['rounding'] not in {'up', 'down'}:
        raise ValueError(f'{label}: invalid level basis or rounding')
    if 'minimum' in value:
        result['minimum'] = number(value['minimum'], label, 0, 100)
    return result


def quantity(value, label):
    keys(value, {'table', 'column', 'base', 'perLevel', 'increases', 'feature', 'amount'}, label)
    if 'table' in value or 'column' in value:
        keys(value, {'table', 'column'}, label)
        return {'table': text(value.get('table'), label), 'column': text(value.get('column'), label)}
    result = {'base': number(value.get('base', 0), label, 0), 'perLevel': number(value.get('perLevel', 0), label, 0)}
    previous = 0
    result['increases'] = []
    for row in items(value.get('increases', []), label):
        keys(row, {'level', 'amount'}, label)
        level = number(row.get('level'), label, 1, 100)
        if level <= previous:
            raise ValueError(f'{label}: increase levels must be unique and ascending')
        previous = level
        result['increases'].append({'level': level, 'amount': number(row.get('amount'), label, 0)})
    if 'feature' in value:
        result.update(feature=text(value['feature'], label), amount=number(value.get('amount', 1), label, 0))
    elif 'amount' in value:
        raise ValueError(f'{label}: amount needs a feature')
    return result


def casting(value, label):
    keys(value, {'mode', 'tradition', 'abilities', 'slotsTable', 'progressionTable', 'maxLevel',
                 'knownSpells', 'cantrips', 'slotCount', 'slotLevelRule', 'maxCastLevelRule', 'maxLearnLevelRule',
                 'startingSpellbook', 'pointResources', 'modifiers', 'recovery', 'sourceHeadings', 'warnings',
                 'preparationRequired', 'saveAbilityMinimum', 'restoreOn', 'restDicePerLevel'}, label)
    result = deepcopy(value)
    if result.get('mode') not in {'leveled', 'occult', 'full', 'rest-dice'} or result.get('tradition') not in set(tradition_ids()) | {'any'}:
        raise ValueError(f'{label}: unsupported casting model or tradition')
    result['abilities'] = strings(value.get('abilities', []), label)
    if not result['abilities'] or set(result['abilities']) - ABILITIES or len(set(result['abilities'])) != len(result['abilities']):
        raise ValueError(f'{label}: choose unique casting abilities')
    for key in ('slotsTable', 'progressionTable'):
        if key in value:
            result[key] = text(value[key], label)
    if 'maxLevel' in value:
        result['maxLevel'] = number(value['maxLevel'], label, 1, 100)
    for key in ('knownSpells', 'cantrips', 'slotCount'):
        if key in value:
            result[key] = quantity(value[key], label + '.' + key)
    for key in ('slotLevelRule', 'maxCastLevelRule', 'maxLearnLevelRule'):
        if key in value:
            result[key] = formula(value[key], label + '.' + key)
    for key in ('recovery', 'sourceHeadings', 'warnings'):
        result[key] = strings(value.get(key, []), label + '.' + key)
    result['preparationRequired'] = flag(value.get('preparationRequired', False), label)
    if 'saveAbilityMinimum' in value:
        result['saveAbilityMinimum'] = number(value['saveAbilityMinimum'], label, -100, 100)
    result['restoreOn'] = recovery(value.get('restoreOn', 'manual'), label)
    result['restDicePerLevel'] = number(value.get('restDicePerLevel', 1), label, 1, 100)
    if 'startingSpellbook' in value:
        book = value['startingSpellbook']
        keys(book, {'base', 'ability', 'spellLevel', 'perAdditionalClassLevel'}, label)
        if book.get('ability') not in ABILITIES:
            raise ValueError(f'{label}: unknown spellbook ability')
        result['startingSpellbook'] = {key: number(book.get(key), label, 0) for key in ('base', 'spellLevel', 'perAdditionalClassLevel')}
        result['startingSpellbook']['ability'] = book['ability']
    resources, seen = [], set()
    for resource in items(value.get('pointResources', []), label):
        keys(resource, {'id', 'name', 'minLevel', 'capacity', 'restoreOn', 'recovery'}, label)
        row = deepcopy(resource)
        row['id'] = text(resource.get('id'), label)
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_-]*', row['id']) or row['id'] in seen:
            raise ValueError(f'{label}: point-resource IDs must be unique identifiers')
        seen.add(row['id'])
        row['name'] = text(resource.get('name'), label)
        row['minLevel'] = number(resource.get('minLevel', 1), label, 1, 100)
        capacity = obj(resource.get('capacity'), label)
        keys(capacity, {'base', 'ability', 'proficiency', 'effect'}, label)
        row['capacity'] = deepcopy(capacity)
        if 'base' in capacity:
            row['capacity']['base'] = number(capacity['base'], label)
        if 'ability' in capacity and capacity['ability'] not in ABILITIES:
            raise ValueError(f'{label}: unknown capacity ability')
        if 'proficiency' in capacity:
            row['capacity']['proficiency'] = flag(capacity['proficiency'], label)
        if 'effect' in capacity and capacity['effect'] not in NUMERIC_EFFECTS:
            raise ValueError(f'{label}: unsupported capacity effect')
        row['restoreOn'] = recovery(resource.get('restoreOn', 'manual'), label)
        row['recovery'] = strings(resource.get('recovery', []), label)
        resources.append(row)
    result['pointResources'] = resources
    modifiers = []
    for modifier in items(value.get('modifiers', []), label):
        keys(modifier, {'source', 'resource', 'amount', 'level'}, label)
        keys(modifier.get('source'), {'entry', 'feature', 'level', 'group', 'option'}, label + '.modifier.source')
        row = {'source': selector(modifier.get('source'), label), 'resource': modifier.get('resource'),
               'amount': number(modifier.get('amount'), label)}
        if row['resource'] not in {'occultSlots', 'fullSlots', 'eachSlotLevel', 'slot'}:
            raise ValueError(f'{label}: unsupported casting modifier')
        if 'feature' not in row['source'] or 'group' in row['source'] and 'option' not in row['source']:
            raise ValueError(f'{label}: a casting modifier must select a feature or an option')
        if row['resource'] == 'slot':
            row['level'] = number(modifier.get('level'), label, 1, 100)
        elif 'level' in modifier:
            raise ValueError(f'{label}: only a slot modifier has a spell level')
        modifiers.append(row)
    result['modifiers'] = modifiers
    if result['mode'] in {'occult', 'full'} and 'slotCount' not in result:
        raise ValueError(f'{label}: this casting model requires a slot count')
    if result['mode'] == 'occult' and 'slotLevelRule' not in result or result['mode'] == 'rest-dice' and 'maxCastLevelRule' not in result:
        raise ValueError(f'{label}: this casting model requires a casting-level formula')
    return result


def mechanics(value, label):
    keys(value, {'casting', 'multiclassTraining', 'recurringChoices'}, label)
    result = {}
    if 'casting' in value:
        result['casting'] = casting(value['casting'], label + '.casting')
    if 'multiclassTraining' in value:
        training = value['multiclassTraining']
        keys(training, {'armor', 'weapons', 'tools', 'skills', 'skillOptions', 'instrument'}, label)
        row = deepcopy(training)
        for key in ('armor', 'weapons', 'tools'):
            if key in row:
                row[key] = text(row[key], label)
        if 'skills' in row:
            row['skills'] = number(row['skills'], label, 0, 100)
        if 'skillOptions' in row:
            if isinstance(row['skillOptions'], list):
                row['skillOptions'] = strings(row['skillOptions'], label)
            elif row['skillOptions'] not in {'class', 'all'}:
                raise ValueError(f'{label}: skillOptions must be class, all or a skill list')
        if 'instrument' in row:
            row['instrument'] = flag(row['instrument'], label)
        result['multiclassTraining'] = row
    result['recurringChoices'] = []
    for rule in items(value.get('recurringChoices', []), label):
        keys(rule, {'feature', 'level', 'group', 'perLevel', 'improvementFeature', 'improvementAmount'}, label)
        row = {'feature': text(rule.get('feature'), label), 'perLevel': number(rule.get('perLevel', 0), label, 0)}
        for key in ('group', 'improvementFeature'):
            if key in rule:
                row[key] = text(rule[key], label)
        if 'level' in rule:
            row['level'] = number(rule['level'], label, 1, 100)
        row['improvementAmount'] = number(rule.get('improvementAmount', 1), label, 0)
        result['recurringChoices'].append(row)
    return result


def attach(sections, document=None):
    entries = {(section['key'], entry['group'], entry['name']): entry for section in sections.values() for entry in section['entries']}
    for identity, entry in entries.items():
        if isinstance(entry['details'], dict) and 'class_mechanics' in entry['details']:
            if identity[:2] != ('classes', 'Base class'):
                raise ValueError(f'{entry["source"]}: class_mechanics requires a base class')
            entry['classMechanics'] = mechanics(entry['details'].pop('class_mechanics'), entry['source'] + ': class_mechanics')
    from rule_identities import entry_lookup
    entries = {tuple(json.loads(reference)): entry for reference, (_, entry) in entry_lookup(sections).items()}
    if document is None:
        return
    keys(document, {'version', 'classes'}, 'character-classes.yaml')
    number(document.get('version'), 'class profile version', 1, 1)
    for index, record in enumerate(items(document.get('classes'), 'class profiles')):
        label = f'character-classes.yaml class {index + 1}'
        keys(record, {'entry', 'mechanics'}, label)
        identity = tuple(strings(record.get('entry'), label))
        if len(identity) != 3 or identity[:2] != ('classes', 'Base class') or identity not in entries:
            raise ValueError(f'{label}: missing base class {identity!r}')
        entry = entries[identity]
        if 'classMechanics' in entry:
            raise ValueError(f'{label}: duplicate class profile')
        entry['classMechanics'] = mechanics(record.get('mechanics'), label)


def table_rows(sections, heading, label):
    tables = [body for name, body, _ in sections if name == heading and isinstance(body, dict) and 'columns' in body]
    if len(tables) != 1:
        raise ValueError(f'{label}: table {heading!r} must resolve once')
    body = tables[0]
    columns = body['columns']
    if not columns or not re.fullmatch(r'(?:.+ )?level', columns[0], re.I) or len(set(columns)) != len(columns):
        raise ValueError(f'{label}: casting tables need a Level column and unique columns')
    rows = {}
    for row in body['rows']:
        if len(row) != len(columns):
            raise ValueError(f'{label}: mismatched table columns')
        level = number(row[0], label, 1, 100)
        if level in rows:
            raise ValueError(f'{label}: duplicate levels')
        rows[level] = dict(zip(columns[1:], row[1:]))
    if not rows:
        raise ValueError(f'{label}: casting tables must have level rows')
    return columns[1:], rows


def compile_casting(config, sections, progression, features):
    if config is None:
        return None
    label = 'class casting'
    bodies = {heading: body for heading, body, _ in sections}
    referenced = {}
    def table(heading):
        if heading not in referenced:
            referenced[heading] = table_rows(sections, heading, label)
        return referenced[heading]
    if config.get('progressionTable'):
        table(config['progressionTable'])
    slot_columns, slot_rows = [], {}
    if config.get('slotsTable'):
        columns, slot_rows = table(config['slotsTable'])
        slot_columns = [(column, int(match[1])) for column in columns if (match := re.fullmatch(r'Level (\d+)(?: slots)?', column, re.I))]
        if not slot_columns:
            raise ValueError(f'{label}: slotsTable has no levelled spell-slot columns')
        slot_levels = [level for _, level in slot_columns]
        if len(set(slot_levels)) != len(slot_levels) or any(not 1 <= level <= 100 for level in slot_levels):
            raise ValueError(f'{label}: slot levels must be unique integers from 1 to 100')
    for key in ('knownSpells', 'cantrips', 'slotCount'):
        field = config.get(key)
        if field and 'table' in field:
            columns, _ = table(field['table'])
            if field['column'] not in columns:
                raise ValueError(f'{label}: missing column {field["column"]!r} in {field["table"]!r}')
        if field and field.get('feature') and not any(feature['name'].casefold() == field['feature'].casefold() for feature in features):
            raise ValueError(f'{label}: missing quantity-granting feature {field["feature"]!r}')
    levels = sorted({level for _, rows in referenced.values() for level in rows})
    if not levels:
        levels = [row['level'] for row in progression] or list(range(1, config.get('maxLevel', default_maximum()) + 1))
    if config.get('maxLevel'):
        levels = [level for level in levels if level <= config['maxLevel']]
    if not levels:
        raise ValueError(f'{label}: no supported progression levels')
    for heading, (_, rows) in referenced.items():
        missing = set(levels) - rows.keys()
        if missing:
            raise ValueError(f'{label}: {heading!r} is missing level {min(missing)}')
    def read_quantity(field, level):
        if field is None:
            return None
        if 'table' in field:
            rows = table(field['table'])[1]
            raw = rows[level][field['column']]
            return 0 if str(raw).strip() in ('-', '–', '—') else number(raw, label, 0)
        value = field['base'] + field['perLevel'] * (level - 1) + sum(row['amount'] for row in field['increases'] if row['level'] <= level)
        value += field.get('amount', 0) * sum(feature['level'] <= level and feature['name'].casefold() == field.get('feature', '').casefold() for feature in features)
        return value
    def references(headings):
        result = []
        for heading in headings:
            if heading not in bodies:
                raise ValueError(f'{label}: missing recovery source {heading!r}')
            result.append({'name': heading, 'details': bodies[heading]})
        return result
    result = {key: deepcopy(config.get(key)) for key in ('tradition', 'mode', 'slotLevelRule', 'maxCastLevelRule', 'maxLearnLevelRule', 'startingSpellbook')}
    result.update(progression=[], recovery=references(config['recovery']), pointResources=[], modifiers=deepcopy(config['modifiers']),
                  warnings=deepcopy(config['warnings']), sourceHeadings=list(dict.fromkeys([*config['sourceHeadings'], *referenced, *config['recovery']])),
                  maxLevel=max(levels), preparationRequired=config['preparationRequired'], restoreOn=config['restoreOn'], restDicePerLevel=config['restDicePerLevel'])
    if 'saveAbilityMinimum' in config:
        result['saveAbilityMinimum'] = config['saveAbilityMinimum']
    for level in levels:
        slots = []
        if slot_rows:
            for column, slot_level in slot_columns:
                raw = slot_rows[level][column]
                count = 0 if str(raw).strip() in ('-', '–', '—') else number(raw, label, 0)
                if count:
                    slots.append({'level': slot_level, 'max': count})
        result['progression'].append({'level': level, 'slots': slots, **{key: read_quantity(config.get(key), level) for key in ('slotCount', 'knownSpells', 'cantrips')}})
    for resource in config['pointResources']:
        result['pointResources'].append({**deepcopy(resource), 'recovery': references(resource['recovery'])})
    return result


def apply_recurring(config, features, progression):
    maximum = max((row['level'] for row in progression), default=default_maximum())
    for rule in config.get('recurringChoices', []):
        candidates = [feature for feature in features if rule['feature'] in {feature['name'], feature.get('displayName')} and ('level' not in rule or feature['level'] == rule['level'])]
        if len(candidates) != 1:
            raise ValueError(f'recurringChoices: feature {rule["feature"]!r} must resolve once')
        feature = candidates[0]
        groups = [group for group in feature['choices'] if 'group' not in rule or group['label'] == rule['group']]
        if not groups:
            raise ValueError(f'recurringChoices: {rule["feature"]!r} has no matching choices')
        improvements = [row['level'] for row in features if row['name'].casefold() == rule.get('improvementFeature', '').casefold()]
        if rule.get('improvementFeature') and not improvements:
            raise ValueError(f'recurringChoices: missing improvement feature {rule["improvementFeature"]!r}')
        for group in groups:
            group['countByLevel'] = [{'level': level, 'count': group['count'] + rule['perLevel'] * (level - feature['level']) + rule['improvementAmount'] * sum(grant <= level for grant in improvements)} for level in range(feature['level'], maximum + 1)]


def resolve_modifiers(metadata):
    owners = {owner['entryId']: owner for key in ('classes', 'archetypes', 'races') for owner in metadata[key]}
    for cls in metadata['classes']:
        profile = cls.get('casting')
        if not profile:
            continue
        modifiers = []
        for row in profile['modifiers']:
            select = row['source']
            identity = json.dumps(select['entry'], ensure_ascii=False, separators=(',', ':')) if 'entry' in select else cls['entryId']
            from rule_identities import reference_id
            owner = owners.get(reference_id(identity))
            candidates = [feature for feature in owner.get('features', owner.get('traits', [])) if select['feature'] in {feature['name'], feature.get('displayName')} and ('level' not in select or feature['level'] == select['level'])] if owner else []
            if 'option' in select:
                candidates = [option for feature in candidates for group in feature['choices'] if 'group' not in select or select['group'] in {group['label'], group.get('displayLabel')} for option in group['options'] if select['option'] in {option['name'], option.get('displayName')}]
            if len(candidates) != 1:
                raise ValueError(f'casting modifier: source must resolve once: {select!r}')
            modifiers.append({('optionId' if 'option' in select else 'featureId'): candidates[0]['id'], **{key: value for key, value in row.items() if key != 'source'}})
        profile['modifiers'] = modifiers
