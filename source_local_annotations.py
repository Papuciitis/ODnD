"""Compile annotations beside class and ancestry rules into existing metadata.

The source pass restores printed rules and remembers their positions temporarily.
Resolution uses the character compiler's actual feature rows, including parent
archetype levels, and removes all temporary provenance before publishing data.
"""
from copy import deepcopy
import re

from character_automation import flag, items, keys, mechanics, number, obj, text


def _independent(value, where, active=None):
    """Expand shared YAML aliases per occurrence before stripping annotations."""
    if not isinstance(value, (list, dict)):
        return value
    active = set() if active is None else active
    if id(value) in active:
        raise ValueError(f'{where}: cyclic YAML rule aliases are not supported')
    active.add(id(value))
    try:
        if isinstance(value, list):
            return [_independent(item, where, active) for item in value]
        return {key: _independent(item, where, active) for key, item in value.items()}
    finally:
        active.remove(id(value))


def _rules(value, where):
    if not isinstance(value, (str, list, dict)) or not value:
        raise ValueError(f'{where}: rules must contain printed text, a list or a mapping')
    return value


def normalize(section, entry):
    """Unwrap only known feature/trait contexts; defer binding until actual rows exist."""
    if section not in {'classes', 'races'} or not isinstance(entry['details'], dict):
        return
    if section == 'classes' and entry['group'] != 'Base class' and not re.search(r' archetypes?$', entry['group'], re.I):
        return
    where = f"{entry['source']}: {entry['name']}"
    details = entry['details'] = _independent(entry['details'], where)
    items(details.get('automation_rules', []), where + '.automation_rules')
    items(details.get('choice_layouts', []), where + '.choice_layouts')
    pending = []

    def declare(target, definition, location, declarations):
        declarations.append({'target': target, 'mechanics': mechanics(definition, location + '.automation'), 'where': location})

    def option(value, target, location, declarations, *, unnamed=False):
        if not isinstance(value, dict) or not ({'rules', 'automation'} & value.keys()):
            return value
        keys(value, {'rules', 'automation'}, location)
        if 'rules' not in value or 'automation' not in value:
            raise ValueError(f'{location}: an annotated option needs rules and automation')
        original = _rules(value['rules'], location)
        if unnamed:
            if not isinstance(original, str):
                raise ValueError(f'{location}: an unnamed option needs printed text; use a named option for lists or mappings')
            from character_rules import _option_name
            target = {**target, 'option': _option_name(original)}
        declare(target, value['automation'], location, declarations)
        return original

    def groups(body, location, declarations):
        if not isinstance(body, dict):
            return body
        for label, values in body.items():
            if label in {'name', 'desc', 'description', 'flavor'}:
                continue
            target = {'group': label}
            group_where = location + ' / ' + str(label)
            if isinstance(values, list):
                for index, value in enumerate(values):
                    if not isinstance(value, dict):
                        continue
                    item_where = group_where + f'[{index + 1}]'
                    if {'rules', 'automation'} & value.keys():
                        values[index] = option(value, target, item_where, declarations, unnamed=True)
                    else:
                        for name, rules in value.items():
                            value[name] = option(rules, {**target, 'option': name}, item_where + ' / ' + str(name), declarations)
            elif isinstance(values, dict):
                for name, rules in values.items():
                    values[name] = option(rules, {**target, 'option': name}, group_where + ' / ' + str(name), declarations)
        return body

    def feature(position, name, body, annotations=None, owning_level=None, skill_declarations=()):
        name = text(name, where + '.feature')
        location = where + ' / ' + name
        annotations = dict(annotations or {})
        if isinstance(body, dict):
            if 'rules' in body:
                keys(body, {'rules', 'automation', 'choice_layout', 'option_automation'}, location)
                original = _rules(body['rules'], location)
                own_annotations = {key: value for key, value in body.items() if key != 'rules'}
            else:
                own_annotations = {key: body.pop(key) for key in ('automation', 'choice_layout', 'option_automation') if key in body}
                original = body
            if annotations.keys() & own_annotations.keys():
                raise ValueError(f'{location}: duplicate local annotation')
            annotations.update(own_annotations)
        else:
            original = body
        row = {'position': position, 'where': location, 'declarations': [], 'literals': []}
        if owning_level is not None:
            row['owningLevel'] = number(owning_level, location + '.level', 1, 100)
        for declaration in skill_declarations:
            declare(declaration['target'], declaration['mechanics'], declaration['where'], row['declarations'])
        if 'automation' in annotations:
            declare({}, annotations['automation'], location, row['declarations'])
        if 'option_automation' in annotations:
            option_where = location + '.option_automation'
            for name, definition in obj(annotations['option_automation'], option_where).items():
                name = text(name, option_where)
                declare({'option': name}, definition, option_where + ' / ' + name, row['declarations'])
        original = groups(original, location, row['declarations'])
        if 'choice_layout' in annotations:
            if section != 'classes':
                raise ValueError(f'{location}: choice_layout requires a class or archetype')
            layout = deepcopy(obj(annotations['choice_layout'], location + '.choice_layout'))
            if 'feature' in layout:
                raise ValueError(f'{location}: choice_layout already belongs to this feature')
            for group in items(layout.get('groups'), location + '.choice_layout.groups'):
                group = obj(group, location)
                for literal in items(group.get('options', []), location):
                    literal = obj(literal, location)
                    if 'automation' in literal:
                        target = {'group': text(group.get('label'), location), 'option': text(literal.get('name'), location)}
                        declare(target, literal.pop('automation'), location + ' / ' + target['option'], row['literals'])
            row['layout'] = layout
        if row['declarations'] or 'layout' in row:
            pending.append(row)
        return original

    if section == 'races':
        for position, trait in enumerate(items(details.get('traits', []), where + '.traits')):
            obj(trait, where + '.traits')
            feature(position, trait.get('name'), trait, owning_level=1)
    else:
        position = 0
        for record in items(details.get('sections', []), where + '.sections'):
            if not isinstance(record, dict):
                continue
            from class_skill_source import prepare as prepare_skills
            skill_declarations = prepare_skills(record, where + ' / ' + str(record.get('heading', '')))
            annotations = {key: record.pop(key) for key in ('automation', 'choice_layout', 'option_automation') if key in record}
            body = feature(position, record.get('heading'), record.get('body', ''), annotations, record.get('level'), skill_declarations)
            if 'body' in record:
                record['body'] = body
            position += 1
        for heading, values in list(details.items()):
            level = re.fullmatch(r'lvl\s+(\d+)', heading, re.I)
            if level and isinstance(values, dict):
                for name, body in list(values.items()):
                    values[name] = feature(position, name, body, owning_level=level[1])
                    position += 1
    if pending:
        entry['_localAnnotations'] = pending


def _targets(features, select):
    rows = [row for row in features if ('feature' not in select or row['name'] == select['feature']) and
            ('level' not in select or row['level'] == int(select['level']))]
    if 'group' in select or 'option' in select:
        rows = [group for feature in rows for group in feature.get('choices', [])
                if 'group' not in select or group['label'] == select['group']]
    if 'option' in select:
        rows = [option for group in rows for option in group['options'] if option['name'] == select['option']]
    if 'occurrence' in select:
        index = int(select['occurrence']) - 1
        rows = rows[index:index + 1]
    return rows


def resolve(sections):
    """Bind temporary positions through the same actual owner factory used by the builder."""
    pending = [entry for section in sections for entry in section['entries'] if entry.get('_localAnnotations')]
    if not pending:
        return
    from character_rules import compile_owners
    from class_list_layouts import apply_layouts
    from rule_identities import entry_id
    origins = {}
    metadata = compile_owners(sections, origins)
    owners = {owner['entryId']: owner for key in ('classes', 'archetypes', 'races') for owner in metadata[key]}
    contexts = []
    for section in sections:
        for entry in section['entries']:
            if not entry.get('_localAnnotations'):
                continue
            identity = entry_id(section['key'], entry)
            owner = owners[identity]
            features = owner.get('features', owner.get('traits', []))
            for row in entry['_localAnnotations']:
                own = origins[identity].get(row['position'], [])
                where = row['where']
                if not own:
                    raise ValueError(f'{where}: no character feature exists at this source location')
                for feature in own:
                    matches = [candidate for candidate in features if candidate['name'] == feature['name'] and candidate['level'] == feature['level']]
                    if len(matches) != 1:
                        raise ValueError(f'{where}: local feature occurrence is ambiguous at level {feature["level"]}')
                # Ordinary annotations belong to the authored level container.
                # A later level mentioned in its prose can create another real
                # feature row, but does not repeat the original permanent bonus.
                ordinary = [feature for feature in own if feature['level'] == row['owningLevel']] if 'owningLevel' in row else own
                if not ordinary or row['declarations'] and len(ordinary) != 1:
                    raise ValueError(f'{where}: ordinary local automation has an ambiguous owning occurrence')
                layout_targets = ordinary
                if 'layout' in row:
                    layout = deepcopy(row['layout'])
                    if 'level' in layout:
                        selected_level = number(layout['level'], where + '.choice_layout.level', 1, 100)
                        if selected_level not in {feature['level'] for feature in ordinary}:
                            raise ValueError(f'{where}: choice_layout level must identify its own feature occurrence')
                        layout_targets = [feature for feature in ordinary if feature['level'] == selected_level]
                    if flag(layout.get('allLevels', False), where):
                        layout_targets = [feature for feature in features if feature['name'] == own[0]['name']]
                    elif len(layout_targets) != 1:
                        raise ValueError(f'{where}: recurring local layout requires allLevels or a local level')
                    else:
                        layout['level'] = layout_targets[0]['level']
                    entry.setdefault('choiceLayouts', []).append({'feature': own[0]['name'], **layout})
                contexts.append((entry, features, ordinary, layout_targets, row))
    apply_layouts(metadata, sections)
    claimed = {}
    for entry, features, own, layout_targets, row in contexts:
        declarations = [(feature, declaration) for feature in own for declaration in row['declarations']]
        declarations += [(feature, declaration) for feature in layout_targets for declaration in row['literals']]
        for feature, declaration in declarations:
            where = declaration['where']
            select = {'feature': feature['name'], 'level': feature['level'], **declaration['target']}
            targets = _targets([feature], select)
            if len(targets) != 1:
                raise ValueError(f'{where}: local annotation must resolve once in its own feature, found {len(targets)}')
            target, = targets
            if 'option' in select and 'group' not in select:
                select['group'] = next(group['label'] for group in feature.get('choices', [])
                    if any(option['id'] == target['id'] for option in group['options']))
            if entry['entryId'] not in claimed:
                claimed[entry['entryId']] = {source['id'] for old in entry.get('automationRules', [])
                    for source in _targets(features, old['select'])}
            if target['id'] in claimed[entry['entryId']]:
                raise ValueError(f'{where}: duplicate automation for this rule')
            claimed[entry['entryId']].add(target['id'])
            entry.setdefault('automationRules', []).append({'select': select, 'mechanics': deepcopy(declaration['mechanics'])})
    for entry in pending:
        del entry['_localAnnotations']
