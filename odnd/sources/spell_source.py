"""Normalize spell authoring fields for the compendium and character builder."""

import re
from unicodedata import normalize as unicode_normalize
from warnings import warn

import yaml

from odnd.character.character_automation import flag, items, keys, mechanics, number, text
from odnd.catalog.rule_identities import entry_id, node_id
from odnd.catalog.rules_configuration import configuration, load_configuration, skill_names, using


HEX_TIERS = {'minor', 'major', 'greater'}
HEX_GROUPS = {f'{tier} hexes' for tier in HEX_TIERS}
LOCAL_ID = re.compile(r'[A-Za-z0-9]+(?:[_-][A-Za-z0-9]+)*')


def spell_progression_kind(group):
    group = group.casefold()
    if group in HEX_GROUPS:
        return 'hex'
    if group == 'cantrips' or group.endswith(' cantrips'):
        return 'cantrip'
    if group.endswith(' spells'):
        return 'spell'
    return None


def spell_display_group(group, details, label):
    """Project a source tradition and printed level into current reference coordinates."""
    if group == 'Magic rules':
        return group
    traditions = {row['id']: row['name'] for row in configuration()['magicTraditions']}
    if not isinstance(details, dict):
        if group == 'hex' or group in traditions:
            raise ValueError(f'{label}.details: expected spell fields including lvl and types')
        return group
    if group == 'hex':
        tier = details.get('hex_tier')
        if not isinstance(tier, str) or tier not in HEX_TIERS:
            raise ValueError(f'{label}.hex_tier: expected minor, major or greater')
        number(details.get('lvl'), f'{label}.lvl', 0, 0)
        return f'{tier.title()} hexes'
    if group in traditions:
        if 'hex_tier' in details:
            raise ValueError(f'{label}.hex_tier: only valid with group hex')
        lvl = details.get('lvl')
        if isinstance(lvl, bool) or not re.fullmatch(r'0|[1-9][0-9]*', str(lvl)):
            raise ValueError(f'{label}.lvl: expected a nonnegative integer')
        return f"{traditions[group]} {'cantrips' if str(lvl) == '0' else 'spells'}"

    # Existing display-group inputs also serve the synthetic catalog API.
    legacy_groups = HEX_GROUPS | {f'{name.casefold()} {kind}' for name in traditions.values()
                                 for kind in ('cantrips', 'spells')}
    raw = details.get('upgrades')
    structured = ({'hex_tier', 'summon_links'} & details.keys()
                  or isinstance(raw, dict) and {'meta', 'items'} & raw.keys())
    has_spell_fields = {'id', 'lvl', 'types'} & details.keys()
    if structured or (has_spell_fields and group.casefold() not in legacy_groups):
        raise ValueError(f'{label}.group: expected a configured spell tradition or hex, got {group!r}')
    return group


def catalog_spell_records(data_dir):
    """Read spell references from the selected catalog for creature imports."""
    from odnd.catalog.compiler import RulesLoader, source_records

    config_path = data_dir / 'rules-config.yaml'
    selected = load_configuration(config_path if config_path.is_file() else None)
    records = []
    with using(selected):
        for path in sorted(data_dir.rglob('*')):
            if not path.is_file() or path.suffix.lower() not in ('.yaml', '.yml'):
                continue
            data = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=RulesLoader)
            for collection in data if isinstance(data, list) else [data]:
                if not isinstance(collection, dict) or collection.get('section') != 'spells':
                    continue
                for _, group, name, details in source_records(collection):
                    source = path.relative_to(data_dir).as_posix()
                    group = spell_display_group(group.strip(), details, f'{source}: {name}')
                    records.append((source, group, name, details))
    return records


def local_id(fields, label, generated):
    value = fields.get('id', generated)
    if not isinstance(value, str) or not LOCAL_ID.fullmatch(value):
        raise ValueError(f'{label}.id: expected a short ID using letters, digits, underscores or hyphens')
    return value


def slug(name):
    folded = unicode_normalize('NFKD', name.casefold()).encode('ascii', 'ignore').decode('ascii')
    return '_'.join(re.findall(r'[a-z0-9]+', folded))


def fixed_upgrade_effects(value, label):
    for index, effect in enumerate(items(value, f'{label}.effects'), 1):
        location = f'{label}.effects[{index}]'
        keys(effect, {'add', 'when'}, location)
        if not effect.get('add'):
            raise ValueError(f'{location}: upgrade effects must add fixed values')
        if 'when' in effect:
            keys(effect['when'], {'level', 'basis'}, f'{location}.when')
    return mechanics({'effects': value}, label)


def upgrade_repeat_limit(kind, label):
    if kind == 'solo':
        return 1
    if kind == 'multi':
        return None
    if isinstance(kind, str) and re.fullmatch(r'multi-[1-9][0-9]*', kind):
        return int(kind.removeprefix('multi-'))
    raise ValueError(f'{label}.type: expected solo, multi or multi-N with a positive integer N')


def upgrade_references(source, option_id, by_id, by_name, label):
    resolved = []
    for reference in items(source, label):
        reference = text(reference, label)
        target = by_id.get(reference)
        if target is None:
            candidates = by_name.get(reference.casefold(), [])
            if len(candidates) > 1:
                raise ValueError(f'{label}: ambiguous item name {reference!r}; use a current item ID')
            if not candidates or candidates[0] is None:
                raise ValueError(f'{label}: unknown item {reference!r} in this upgrade list')
            target = candidates[0]
        if target == option_id:
            raise ValueError(f'{label}: an item cannot reference itself')
        if target in resolved:
            raise ValueError(f'{label}: duplicate reference to {reference!r}')
        resolved.append(target)
    return resolved


def normalize_upgrades(entry, raw):
    label = f"{entry['name']}.upgrades"
    keys(raw, {'meta', 'items'}, label)
    meta = raw.get('meta')
    keys(meta, {'name', 'id', 'type', 'desc', 'unlock'}, f'{label}.meta')
    name = text(meta.get('name'), f'{label}.meta.name').strip()
    list_id = node_id(entry_id('spells', entry), local_id(meta, f'{label}.meta', slug(name) or 'upgrades'))
    desc = meta.get('desc')
    if not isinstance(desc, str):
        raise ValueError(f'{label}.meta.desc must be text')
    header = {'id': list_id, 'name': name, 'desc': desc}
    if 'type' in meta:
        header['type'] = text(meta['type'], f'{label}.meta.type')
    if 'unlock' in meta:
        location = f'{label}.meta.unlock'
        unlock = meta['unlock']
        keys(unlock, {'skill', 'bonuses'}, location)
        raw_skill = text(unlock.get('skill'), f'{location}.skill')
        skill = next((name for name in skill_names() if name.casefold() == raw_skill.casefold()), None)
        if skill is None:
            raise ValueError(f'{location}.skill: unknown skill {raw_skill!r}')
        bonuses = [number(value, f'{location}.bonuses[{index}]')
                   for index, value in enumerate(items(unlock.get('bonuses'), f'{location}.bonuses'), 1)]
        if not bonuses or bonuses != sorted(set(bonuses)):
            raise ValueError(f'{location}.bonuses: expected nonempty, increasing, unique skill bonuses')
        header['unlock'] = {'skill': skill, 'bonuses': bonuses}

    options, pending = [], []
    by_id, by_name = {}, {}
    for index, item in enumerate(items(raw.get('items'), f'{label}.items'), 1):
        location = f'{label}.items[{index}]'
        keys(item, {'name', 'id', 'type', 'desc', 'prerequisite_set', 'exclusivity_set', 'effects', 'vision'}, location)
        desc = item.get('desc', '')
        if not isinstance(desc, str):
            raise ValueError(f'{location}.desc must be text')
        if not desc.strip():
            warn(f"{entry['source']}: {location} {item.get('name')!r} has no desc and was skipped", stacklevel=2)
            continue
        name = text(item.get('name'), f'{location}.name').strip()
        identity = local_id(item, location, slug(name) or f'upgrade_{index}')
        if identity in by_id:
            raise ValueError(f'{location}.id: duplicate upgrade item ID {identity!r}; give each item an explicit id')
        scoped_id = node_id(list_id, identity)
        by_id[identity] = scoped_id
        by_name.setdefault(name.casefold(), []).append(scoped_id if 'id' not in item else None)
        kind = item.get('type', 'solo')
        option = {'id': scoped_id, 'name': name, 'desc': desc, 'type': kind,
                  'repeatLimit': upgrade_repeat_limit(kind, location)}
        if 'effects' in item:
            option['automation'] = fixed_upgrade_effects(item['effects'], location)
        if 'vision' in item:
            option.setdefault('automation', mechanics({}, location))['vision'] = mechanics({'vision': item['vision']}, location)['vision']
        options.append(option)
        pending.append((item, option, location))

    for item, option, location in pending:
        for field, target in (('prerequisite_set', 'requires'), ('exclusivity_set', 'excludes')):
            if field in item:
                option[target] = upgrade_references(item[field], option['id'], by_id, by_name, f'{location}.{field}')

    entry['details']['upgrades'] = readable_upgrades(header['desc'], (option['desc'] for option in options))
    entry['spellUpgrades'] = {'meta': header, 'items': options}


def readable_upgrades(description, options):
    return '\n'.join(([description] if description else []) + ['* ' + option for option in options])


def normalize_legacy_upgrades(entry, raw):
    """Keep the older catalog/API fixture shape working through the same emitters."""
    label = f"{entry['name']}.upgrades"
    keys(raw, {'description', 'options'}, label)
    description = text(raw['description'], f'{label}.description').strip() if 'description' in raw else ''
    options = []
    for index, item in enumerate(items(raw.get('options'), f'{label}.options')):
        location = f'{label}.options[{index + 1}]'
        keys(item, {'description', 'repeatLimit', 'effects'}, location)
        option = {'id': node_id(entry_id('spells', entry), 'upgrade', index),
                  'description': text(item.get('description'), f'{location}.description').strip()}
        if 'repeatLimit' in item:
            option['repeatLimit'] = number(item['repeatLimit'], f'{location}.repeatLimit', 1, 100)
        if 'effects' in item:
            option['automation'] = fixed_upgrade_effects(item['effects'], location)
        options.append(option)
    if not options:
        raise ValueError(f'{label}: structured upgrades need at least one option')
    entry['details']['upgrades'] = readable_upgrades(description, (option['description'] for option in options))
    entry['spellUpgrades'] = {'description': description, 'options': options}


def effect_headings(effect, label):
    """Only unindented, titled bullets are selectable. Keep the printed effect intact."""
    headings = []
    seen = set()
    for line in text(effect, label).splitlines():
        if not re.match(r'^[*•]\s', line):
            continue
        match = re.match(r'^[*•]\s+<b>([^<>]+)</b>', line, re.I)
        name = match[1].strip() if match else ''
        if not name or name.casefold() in seen:
            raise ValueError(f'{label}: each top-level bullet needs a distinct <b>name</b>')
        seen.add(name.casefold())
        headings.append(name)
    if not headings:
        raise ValueError(f'{label}: expected at least one named effect')
    return headings


def attach_spell_effect_lists(sections):
    """Let the monster manual display checklists without loading every spell."""
    choices = {}
    for spell in sections['spells']['entries']:
        if 'effectChoices' in spell:
            key = spell['group'], spell['name']
            if key in choices:
                raise ValueError(f'{key}: ambiguous spell effect list')
            choices[key] = spell['effectChoices']
    manual = sections['monsters']
    if choices:
        manual['spellEffectLists'] = [
            {'name': name, 'group': group, 'effects': effects}
            for (group, name), effects in choices.items()
        ]
    for creature in manual['entries']:
        for ref in creature['details'].get('spell_references') or []:
            if not isinstance(ref, dict) or 'known_effects' not in ref:
                continue
            label = f"{creature['source']}: {creature['name']}, {ref.get('name')}.known_effects"
            known = items(ref['known_effects'], label)
            allowed = choices.get((ref.get('group'), ref.get('name')))
            if not allowed or any(name not in allowed for name in known) or len(set(known)) != len(known):
                raise ValueError(f'{label}: expected distinct names from the linked spell’s effect choices')


def normalize_spell(entry):
    details = entry['details']
    source_group = entry['group']
    name = entry['name']
    entry['group'] = spell_display_group(source_group, details, name)
    if not isinstance(details, dict) or source_group == 'Magic rules':
        return
    label = f'{name}.effect_choices'
    if flag(details.pop('effect_choices', False), label):
        entry['effectChoices'] = effect_headings(details.get('effect'), label)
    raw = details.get('upgrades')
    if entry['group'] != source_group:
        details['id'] = local_id(details, name, f"{source_group}_{slug(name) or 'spell'}")
        for index, tag in enumerate(items(details.get('types'), f'{name}.types'), 1):
            text(tag, f'{name}.types[{index}]')
        if 'upgrades' in details:
            normalize_upgrades(entry, raw)
    elif isinstance(raw, dict) and spell_progression_kind(entry['group']) and (
            spell_progression_kind(entry['group']) != 'spell' or {'description', 'options'} & raw.keys()):
        normalize_legacy_upgrades(entry, raw)
