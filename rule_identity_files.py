"""Discover and persist identity shards without changing their shared namespace."""
from copy import deepcopy
from pathlib import Path
import os
import re
import tempfile

import yaml


HEADER = ('# Permanent IDs: change source labels and at locators together; never edit an existing id.\n'
          '# See docs/stable-rule-identities.md and scripts/manage_rule_ids.py.\n')
MAX_SHARD_LINES = 1800


class IdentityLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        value = super().construct_mapping(node, deep=deep)
        if len(value) != len(node.value):
            raise ValueError('duplicate identity YAML field')
        return value


def registry_files(path):
    """The root supplies policy; all sibling YAML shards are discovered in order."""
    path = Path(path)
    directory = path.with_suffix('')
    return ([path] if path.is_file() else []) + sorted(
        file for file in directory.rglob('*')
        if file.is_file() and file.suffix.lower() in ('.yaml', '.yml'))


def is_registry_source(path):
    parts = tuple(part.casefold() for part in Path(path).parts)
    return bool(parts) and (parts == ('rule-identities.yaml',) or parts[0] == 'rule-identities')


def read_registry_documents(path):
    """Validate file metadata before merging records for Registry validation."""
    path = Path(path)
    documents = {}
    strict = False
    files = registry_files(path)
    if files and not path.is_file():
        raise ValueError(f'{path.name}: root identity policy document is required when registry shards exist')
    for file in files:
        try:
            value = yaml.load(file.read_text(encoding='utf-8-sig'), Loader=IdentityLoader)
            if not isinstance(value, dict) or value.keys() - {'version', 'strict', 'entries', 'nodes'} or type(value.get('version')) is not int or value['version'] != 1:
                raise ValueError('invalid identity document/version')
            if type(value.get('strict', False)) is not bool:
                raise ValueError('identity strict flag must be boolean')
            if file == path:
                strict = value.get('strict', False)
            elif 'strict' in value and value['strict'] != strict:
                raise ValueError('shard strict flag conflicts with the root identity policy')
            if any(not isinstance(value.get(kind, []), list) for kind in ('entries', 'nodes')):
                raise ValueError('identity records must be lists')
            documents[file] = value
        except (ValueError, TypeError, yaml.YAMLError) as exc:
            raise ValueError(f'{file.relative_to(path.parent).as_posix()}: {exc}') from exc
    return documents


def read_registry(path):
    documents = read_registry_documents(path)
    document = deepcopy(documents.get(Path(path), {'version': 1}))
    for kind in ('entries', 'nodes'):
        document[kind] = [deepcopy(row) for value in documents.values() for row in value.get(kind, [])]
    return document, list(documents)


def _slug(value):
    return re.sub(r'[^\w-]+', '-', value.casefold()).strip('-') or 'other'


def _domain(row, kind, registry, entry_ids):
    owner = row if kind == 'entries' else next(
        (registry.by_id[identity] for identity in registry.ancestors(row['id'])
         if identity in entry_ids), None)
    if owner is None:
        return Path('other-nodes.yaml')
    section, group, name = owner['at']
    if section == 'classes':
        family = re.sub(r' archetypes?$', '', group, flags=re.IGNORECASE) if 'archetype' in group.casefold() else name
        return Path('classes') / (_slug(family) + '.yaml')
    if section == 'races':
        return Path('races') / (_slug(name) + '.yaml')
    if section == 'spells':
        return Path('spells') / (_slug(group) + '.yaml')
    return Path(section + '.yaml')


def _dump(document):
    return HEADER + yaml.safe_dump(document, allow_unicode=True, sort_keys=False, width=160)


def _atomic_bytes(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
            temporary = Path(output.name)
            output.write(content)
        os.replace(temporary, path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def _write(path, content):
    """Replace each changed file atomically and leave identical files untouched."""
    if path.is_file() and path.read_text(encoding='utf-8') == content:
        return
    _atomic_bytes(path, content.encode('utf-8'))


def _write_set(contents, directory, policy_path):
    """Restore the previous complete registry when any file operation fails."""
    previous = {target: target.read_bytes() if target.is_file() else None for target in contents}
    touched = []
    registry_root = directory.resolve()
    policy_target = policy_path.resolve()
    try:
        for target, content in contents.items():
            touched.append(target)
            _write(target, content)
    except BaseException:
        for target in reversed(touched):
            original = previous[target]
            if original is None:
                # Only this write's files can be removed, and resolved targets
                # must be the named policy file or stay under the shard root.
                resolved = target.resolve()
                if resolved != policy_target and not resolved.is_relative_to(registry_root):
                    raise ValueError('registry rollback target escaped the shard directory')
                target.unlink(missing_ok=True)
            elif not target.is_file() or target.read_bytes() != original:
                _atomic_bytes(target, original)
        raise


def write_registry(path, document, *, modular=None):
    """Retain monolithic fixtures, existing shard ownership and every record field.

    Passing modular=True also migrates a monolithic registry. New records are
    grouped by domain; class families and ancestry owners keep their nodes near
    their entries. Large domains continue in numbered files.
    """
    from rule_identities import Registry
    registry = Registry(document)
    path = Path(path)
    directory = path.with_suffix('')
    if modular is None:
        modular = directory.is_dir()
    if not modular:
        _write(path, _dump(document))
        return
    existing = read_registry_documents(path)
    origins = {(kind, row['id']): file for file, value in existing.items() if file != path
               for kind in ('entries', 'nodes') for row in value.get(kind, [])}
    # Keep author-chosen filenames and empty shards, so registration never moves
    # existing bindings merely because their labels or domain grouping changed.
    shards = {file: {'version': 1, 'entries': [], 'nodes': []} for file in existing if file != path}
    sizes = {file: len(_dump(value).splitlines()) for file, value in shards.items()}
    entry_ids = {row['id'] for row in registry.entries}
    pending = []
    for kind in ('entries', 'nodes'):
        for row in document.get(kind, []):
            origin = origins.get((kind, row['id']))
            if origin is None:
                pending.append((kind, row))
            else:
                shards[origin][kind].append(row)
                sizes[origin] += len(yaml.safe_dump([row], allow_unicode=True, width=160).splitlines())
    for kind, row in pending:
        domain = _domain(row, kind, registry, entry_ids)
        size = len(yaml.safe_dump([row], allow_unicode=True, width=160).splitlines())
        target, index = directory / domain, 1
        while target in shards and sizes[target] + size > MAX_SHARD_LINES:
            index += 1
            target = directory / domain.with_name(f'{domain.stem}-{index:02d}{domain.suffix}')
        if target not in shards:
            shards[target] = {'version': 1, 'entries': [], 'nodes': []}
            sizes[target] = len(_dump(shards[target]).splitlines())
        shards[target][kind].append(row)
        sizes[target] += size
    stub = {'version': 1, 'strict': document.get('strict', False), 'entries': [], 'nodes': []}
    contents = {target: _dump(value) for target, value in shards.items()}
    contents[path] = _dump(stub)
    _write_set(contents, directory, path)
