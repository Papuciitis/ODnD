"""Read typed monster records for browser exports from their compiled owners."""

from collections import defaultdict

import yaml

from odnd.catalog.compiler import collection_documents, mapping, name_text, named_records


class _TypedSourceLoader(yaml.SafeLoader):
    def construct_mapping(self, node, deep=False):
        fields = super().construct_mapping(node, deep=deep)
        if len(fields) != len(node.value):
            raise ValueError(f'duplicate typed source key in mapping at line {node.start_mark.line + 1}')
        return fields


# Catalog JSON carries authored dates and datetimes as text.
_TypedSourceLoader.add_constructor('tag:yaml.org,2002:timestamp', _TypedSourceLoader.construct_scalar)


def _raw_monsters(data):
    for collection in collection_documents(data):
        for owner in collection['entries']:
            if collection['section'] == 'monsters':
                yield owner, ''
            details = owner.get('details', owner)
            if isinstance(details, dict):
                for summon in details.get('summons', []):
                    monster = summon.get('monster')
                    if isinstance(monster, dict):
                        yield monster, 'Summoned creatures'


def _source_records(data):
    records = {}
    for raw, default_group in _raw_monsters(data):
        _, group, name, details = next(named_records('monsters', [{'group': default_group, **raw}]))
        identity = (group.strip(), name_text(name, 'monster source name'))
        fields = mapping(details, f'{name} monster source details')
        if {'name', 'group'} & fields.keys():
            raise ValueError(f'{name}: monster source details cannot shadow name or group')
        if identity in records:
            raise ValueError(f'ambiguous monster source record {identity!r}')
        records[identity] = {'name': name, 'group': group, **fields}
    return records


def attach_monster_source_records(sections, data_dir):
    """Attach export seeds without changing the catalog's compiled rules."""
    owners = defaultdict(list)
    for section in sections:
        if section['key'] == 'monsters':
            for entry in section['entries']:
                owners[entry['source']].append(entry)

    for source, entries in owners.items():
        try:
            data = yaml.load((data_dir / source).read_text(encoding='utf-8-sig'), Loader=_TypedSourceLoader)
            records = _source_records(data)
            for entry in entries:
                # Only canonical records own their current source. A legacy
                # replacement points to the original, so it has no seed there.
                owner = entry.get('monster_target', entry)
                identity = (owner['group'], owner['name'])
                record = records.pop(identity, None)
                if record is None:
                    raise ValueError(f'missing monster source record {identity!r}')
                if owner is entry:
                    entry['sourceRecord'] = record
            if records:
                raise ValueError(f'unknown monster source record {next(iter(records))!r}')
        except (AttributeError, KeyError, OSError, TypeError, ValueError, yaml.YAMLError) as exc:
            raise ValueError(f'{source}: {exc}') from exc
