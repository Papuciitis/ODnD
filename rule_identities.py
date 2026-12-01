"""Permanent rule IDs with explicit source locators and conservative aliases."""
from contextlib import contextmanager
from contextvars import ContextVar
from copy import deepcopy
import json
from pathlib import Path
import yaml

_active = ContextVar('vara_rule_identities', default=None)
SECTIONS = {'rules','classes','items','magic-items','weapon-rules','feats','races','spells','geomancy-review','conditions','backgrounds','monsters','design-notes'}
RESERVED = {'__proto__', 'constructor', 'prototype'}


def encoded(parts):
    return json.dumps(parts, ensure_ascii=False, separators=(',', ':'))


def legacy_entry_id(section, entry):
    if section == 'magic-items' and isinstance(entry.get('details'), dict) and entry['details'].get('id'):
        return encoded([section, '', str(entry['details']['id'])])
    return encoded([section, entry.get('group', ''), entry['name']])


def entry_id(section, entry):
    return entry.get('entryId') or legacy_entry_id(section, entry)


def monster_editor_target(entry):
    target = entry.get('monster_target') or {'source': entry.get('source', ''), 'group': entry.get('group', ''), 'name': entry['name']}
    return encoded([target.get('source', ''), target.get('group', ''), target['name']])


def monster_editor_id(entry):
    details = entry.get('details', {})
    return entry.get('editorId') or ('id:' + str(details['id']) if details.get('id') else monster_editor_target(entry))


def canonical_label(identity, fallback):
    try:
        parts = json.loads(identity)
        if not isinstance(parts, list):
            return fallback
        if len(parts) == 3 and isinstance(parts[0], str) and parts[0] in SECTIONS:
            return fallback if parts[1] == 'id' or parts[0] == 'magic-items' else parts[2]
        if len(parts) >= 3 and parts[1] in ('feature', 'trait', 'choice'):
            return parts[2]
        if len(parts) == 3 and isinstance(parts[1], str) and isinstance(parts[2], int):
            return parts[1]
    except (ValueError, TypeError):
        pass
    return fallback


def named(identity, name, field='name'):
    canonical = canonical_label(identity, name)
    result = {field: canonical}
    if canonical != name:
        result['displayName' if field == 'name' else 'displayLabel'] = name
    return result


def identity_nodes(metadata):
    found = set()
    def visit(value):
        if isinstance(value, dict):
            identity = value.get('id')
            if isinstance(identity, str) and identity.startswith('['):
                found.add(identity)
            for key, child in value.items():
                if key != 'identities':
                    visit(child)
        elif isinstance(value, list):
            for child in value:
                visit(child)
    visit(metadata)
    return found


class IdentityLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        value = super().construct_mapping(node, deep=deep)
        if len(value) != len(node.value):
            raise ValueError('duplicate identity YAML field')
        return value


def _text(value):
    if not isinstance(value, str) or not value.strip() or value != value.strip() or value in RESERVED:
        raise ValueError('identity ID/alias must be nonempty text without surrounding whitespace or reserved keys')
    return value


class Registry:
    def __init__(self, document=None, allow_unregistered=False):
        self.document = deepcopy({'version': 1, 'entries': [], 'nodes': []} if document is None else document)
        if not isinstance(self.document, dict) or self.document.keys() - {'version','entries','nodes','strict'} or self.document.get('version') != 1 or type(self.document.get('version')) is not int:
            raise ValueError('invalid identity document/version')
        if type(self.document.get('strict', False)) is not bool:
            raise ValueError('identity strict flag must be boolean')
        self.strict = self.document.get('strict', False) and not allow_unregistered
        self.entries, self.nodes = [], []
        self.ids, self.aliases, self.generated = set(), {}, {}
        self.active_entries, self.retired = set(), set()
        locations = set()
        for kind in ('entries', 'nodes'):
            records = self.document.get(kind, [])
            if not isinstance(records, list):
                raise ValueError('identity records must be lists')
            for row in records:
                if not isinstance(row, dict) or row.keys() - {'at','id','aliases','retired','editorId','editorAliases'} or not {'at','id'} <= row.keys():
                    raise ValueError('identity records require at/id and only supported fields')
                primary = _text(row['id'])
                if primary in self.ids:
                    raise ValueError('duplicate permanent identity ID: ' + primary)
                self.ids.add(primary)
                if type(row.get('retired', False)) is not bool:
                    raise ValueError('identity retired flag must be boolean')
                if 'editorId' in row:
                    _text(row['editorId'])
                    if kind != 'entries':
                        raise ValueError('editorId requires an entry identity')
                if 'editorAliases' in row:
                    if kind != 'entries' or not isinstance(row['editorAliases'], list):
                        raise ValueError('editor aliases require an entry and a list')
                    for alias in row['editorAliases']:
                        _text(alias)
                at = row['at']
                if kind == 'entries':
                    if not isinstance(at, list) or len(at) != 3 or any(not isinstance(part, str) for part in at) or at[0] not in SECTIONS or not at[2].strip():
                        raise ValueError('entry identity needs [section, group, name]')
                    try:
                        reference = json.loads(primary)
                    except ValueError:
                        reference = None
                    if not isinstance(reference, list) or len(reference) != 3 or any(not isinstance(part, str) for part in reference) or reference[0] != at[0]:
                        raise ValueError('entry identity ID must retain its section in a three-part JSON reference')
                elif not isinstance(at, (list, str)) or isinstance(at, list) and (not at or any(type(part) not in (str, int) for part in at)):
                    raise ValueError('node identity at must be ID components or a generated ID')
                locator = encoded(at) if isinstance(at, list) else _text(at)
                if (kind, locator) in locations:
                    raise ValueError('duplicate identity locator: ' + locator)
                locations.add((kind, locator))
                if not isinstance(row.get('aliases', []), list):
                    raise ValueError('identity aliases must be a list')
                for alias in row.get('aliases', []):
                    _text(alias)
                    if kind == 'entries':
                        try:
                            reference = json.loads(alias)
                        except ValueError:
                            reference = None
                        if not isinstance(reference, list) or len(reference) != 3 or any(not isinstance(part, str) for part in reference) or reference[0] != at[0]:
                            raise ValueError('entry alias must retain its section in a three-part JSON reference')
                (self.entries if kind == 'entries' else self.nodes).append(row)
                if row.get('retired'):
                    self.retired.add(primary)
                else:
                    self.generated[locator] = primary
        self.by_id = {row['id']: row for row in self.entries + self.nodes}
        self.parent_ids = {}
        def nearest(value, seen=None):
            seen = set() if seen is None else seen
            if not isinstance(value, str) or value in seen:
                return None
            seen.add(value)
            if value in self.ids:
                return value
            try:
                parts, _ = json.JSONDecoder().raw_decode(value)
                if isinstance(parts, list) and parts and isinstance(parts[0], str):
                    if parts[0] in SECTIONS:
                        root = encoded(parts)
                        return root if root in self.ids else None
                    return nearest(parts[0], seen)
            except (ValueError, TypeError):
                pass
            return None
        for row in self.nodes:
            at = row['at']
            parent = None
            if isinstance(at, list):
                parent = nearest(at[0])
            else:
                try:
                    parts, _ = json.JSONDecoder().raw_decode(at)
                    if isinstance(parts, list) and parts and isinstance(parts[0], str):
                        parent = nearest(encoded(parts) if parts[0] in SECTIONS else parts[0])
                except (ValueError, TypeError):
                    pass
            self.parent_ids[row['id']] = parent
        explicit_retired = set(self.retired)
        for primary in self.ids:
            ancestors = list(self.ancestors(primary))
            if explicit_retired.intersection(ancestors):
                self.retired.add(primary)
        self.generated = {key: value for key, value in self.generated.items() if value not in self.retired}
        owners = {primary: primary for primary in self.ids}
        for row in self.entries + self.nodes:
            for alias in row.get('aliases', []):
                if alias in owners and owners[alias] != row['id']:
                    raise ValueError('ambiguous identity alias or alias cycle: ' + alias)
                owners[alias] = row['id']
                if alias != row['id'] and row['id'] not in self.retired:
                    self.aliases[alias] = row['id']
        for row in self.entries:
            locator = encoded(row['at'])
            if locator in owners and owners[locator] != row['id']:
                raise ValueError('current entry label is reserved by another permanent ID/alias: ' + locator)
        self.editor_owners = {}
        for row in self.entries:
            for key in [row.get('editorId'), *row.get('editorAliases', [])]:
                if key is None:
                    continue
                if key in self.editor_owners and self.editor_owners[key] != row['id']:
                    raise ValueError('ambiguous editor identity alias: ' + key)
                self.editor_owners[key] = row['id']
        self.source_names = {}
        for row in self.nodes:
            at = row['at']
            if isinstance(at, list) and len(at) >= 4 and row['id'] not in self.retired:
                self.source_names.setdefault(tuple(at[:4]), set()).add(canonical_label(row['id'], str(at[2])))
        # Current locators are conveniences, never replacements for an existing ID.
        for locator, primary in self.generated.items():
            if locator != primary and locator not in self.ids:
                if locator in owners and owners[locator] != primary:
                    raise ValueError('current node locator is reserved by an identity alias: ' + locator)
                if locator in self.aliases and self.aliases[locator] != primary:
                    raise ValueError('ambiguous current identity alias: ' + locator)
                self.aliases[locator] = primary

    def resolve(self, value):
        """Resolve a saved reference; canonical IDs are always opaque and authoritative."""
        return value if value in self.ids else self.aliases.get(value, value)

    def generated_id(self, value):
        """Bind a current source coordinate, including explicitly reordered positions."""
        return self.generated.get(value, self.aliases.get(value, value))

    def attach(self, sections):
        section_list = list(sections.values()) if isinstance(sections, dict) else sections
        actual = {encoded([s['key'], e['group'], e['name']]): (s['key'], e) for s in section_list for e in s['entries']}
        known = set()
        for row in self.entries:
            locator = encoded(row['at'])
            if row.get('retired'):
                continue
            if locator not in actual:
                raise ValueError('active identity target is missing; update its at locator or retire the ID: ' + locator)
            section, entry = actual[locator]
            entry['entryId'] = row['id']
            if 'editorId' in row:
                entry['editorId'] = row['editorId']
            if section == 'monsters':
                entry['editorAliases'] = list(dict.fromkeys([*row.get('editorAliases', []), monster_editor_target(entry)]))
            aliases = [alias for alias, primary in self.aliases.items() if primary == row['id']]
            if aliases:
                entry['entryAliases'] = aliases
            canonical = canonical_label(row['id'], entry['name'])
            if canonical != entry['name']:
                entry['canonicalName'] = canonical
            self.active_entries.add(row['id'])
            known.add(locator)
        if self.strict and actual.keys() - known:
            raise ValueError('unregistered entry identity; run scripts/manage_rule_ids.py --register-new: ' + next(iter(actual.keys() - known)))
        seen, editor_keys = set(), set()
        for section in section_list:
            for entry in section['entries']:
                value = entry_id(section['key'], entry)
                if value in seen:
                    raise ValueError('duplicate compiled entry identity ID: ' + value)
                seen.add(value)
                if section['key'] == 'monsters':
                    editor = monster_editor_id(entry)
                    if editor in editor_keys:
                        raise ValueError('duplicate monster editor identity: ' + editor)
                    editor_keys.add(editor)
                    for key in [editor, *entry.get('editorAliases', [])]:
                        if key in self.editor_owners and self.editor_owners[key] != value:
                            raise ValueError('monster editor identity is reserved: ' + key)

    def source_name(self, owner, kind, current_name, occurrence):
        names = self.source_names.get((owner, kind, current_name, occurrence), set())
        if len(names) > 1:
            raise ValueError('ambiguous canonical feature name in identity bindings')
        return next(iter(names), current_name)

    def ancestors(self, identity):
        seen = set()
        while identity is not None:
            if identity in seen:
                raise ValueError('circular identity parent bindings')
            seen.add(identity)
            yield identity
            identity = self.parent_ids.get(identity)

    def finish(self, metadata):
        actual = identity_nodes(metadata)
        if actual.intersection(self.retired):
            raise ValueError('retired identity ID is still active; restore that binding or give new content a new ID')
        for row in self.nodes:
            if row['id'] not in self.retired and row['id'] not in actual:
                raise ValueError('active node identity target is missing; update its at locator or retire the ID: ' + row['id'])
        if self.strict and actual - self.ids:
            raise ValueError('unregistered feature/choice identity; run scripts/manage_rule_ids.py --register-new: ' + next(iter(actual - self.ids)))
        if self.entries or self.nodes:
            metadata['identities'] = {'version': 1, 'aliases': dict(self.aliases), 'retired': sorted(self.retired)}


def load_registry(path=None, allow_unregistered=False):
    if path is None or not Path(path).is_file():
        return Registry(allow_unregistered=allow_unregistered)
    try:
        value = yaml.load(Path(path).read_text(encoding='utf-8-sig'), Loader=IdentityLoader)
        if value is None:
            raise ValueError('identity document must not be empty')
        return Registry(value, allow_unregistered)
    except (ValueError, TypeError, yaml.YAMLError) as exc:
        raise ValueError(f'{Path(path).name}: {exc}') from exc


@contextmanager
def using_registry(registry=None):
    selected = registry if registry is not None else Registry()
    token = _active.set(selected)
    try:
        yield selected
    finally:
        _active.reset(token)


def current_registry():
    return _active.get()


def source_name(owner, kind, name, occurrence):
    registry = _active.get()
    return registry.source_name(owner, kind, name, occurrence) if registry else name


def reference_id(value):
    registry = _active.get()
    return registry.resolve(value) if registry else value


def resolve_id(value):
    registry = _active.get()
    return registry.generated_id(value) if registry else value


def entry_lookup(sections):
    section_list = list(sections.values()) if isinstance(sections, dict) else sections
    result, current = {}, []
    for section in section_list:
        for entry in section['entries']:
            pair = (section['key'], entry)
            for reference in [entry_id(section['key'], entry), *entry.get('entryAliases', [])]:
                if reference in result and result[reference][1] is not entry:
                    raise ValueError('ambiguous entry ID/alias: ' + reference)
                result[reference] = pair
            current.append((legacy_entry_id(section['key'], entry), pair))
    for reference, pair in current:
        result.setdefault(reference, pair)
    return result
