"""Compare catalog coverage with authored inventories instead of fixed totals."""

from collections import Counter
from pathlib import Path

from tests.fixture_data import FIXTURE_ROOT

import yaml

from odnd.catalog.compiler import RulesLoader


MONSTER_REFERENCE = FIXTURE_ROOT / 'reference/monsters'


class AuthoredMonsterLoader(yaml.SafeLoader):
    """Keep authored timestamp spelling while retaining other native YAML types."""


AuthoredMonsterLoader.add_constructor('tag:yaml.org,2002:timestamp', AuthoredMonsterLoader.construct_scalar)


def monster_fields(entry, default_group=''):
    fields = entry.get('details', entry)
    return {'group': entry.get('group', default_group), 'name': entry['name'], **fields}


def authored_monster_records(data_root, sources=None):
    """Yield source paths and typed creature mappings, including spell-owned blocks."""
    data_root = Path(data_root)
    paths = sorted(path for path in data_root.rglob('*') if path.suffix.lower() in {'.yaml', '.yml'})
    def embedded(value):
        if isinstance(value, dict):
            for reference in value.get('summons', []):
                if isinstance(reference, dict) and isinstance(reference.get('monster'), dict):
                    yield reference['monster']
            for child in value.values():
                yield from embedded(child)
        elif isinstance(value, list):
            for child in value:
                yield from embedded(child)
    for path in paths:
        source = path.relative_to(data_root).as_posix()
        if not path.is_file() or sources is not None and source not in sources:
            continue
        document = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=AuthoredMonsterLoader)
        for collection in document if isinstance(document, list) else [document]:
            if isinstance(collection, dict) and collection.get('section') == 'monsters':
                for entry in collection.get('entries', []):
                    yield source, monster_fields(entry)
        for entry in embedded(document):
            yield source, monster_fields(entry, 'Summoned creatures')


def authored_monster_inventory(data_root, sources=None):
    """Read source identities independently of compilation and naming overrides."""
    return Counter((source, entry['group'].strip(), entry['name'].strip())
                   for source, entry in authored_monster_records(data_root, sources))


def authored_monster_profiles(data_root):
    """Read current typed rules together with their independently linked evidence."""
    archive_path = Path(data_root).parent / 'reference/monsters/provenance.json'
    if archive_path.is_file():
        import json
        evidence = {row['reference']: {key: value for key, value in row.items() if key != 'reference'}
                    for row in json.loads(archive_path.read_text(encoding='utf-8'))['entries']}
    else:
        evidence = {}
    for source, raw in authored_monster_records(data_root):
        fields = dict(raw)
        reference = fields.pop('reference', None)
        yield source, {**evidence.get(reference, {}), **fields}


def compiled_monster_inventory(entries):
    """Resolve authored identities for both ordinary collections and override fixtures."""
    inventory = Counter()
    for entry in entries:
        target = entry.get('monster_target', entry)
        inventory[(target.get('source', entry['source']), target['group'], target['name'])] += 1
    return inventory


def archived_monster_records(sources):
    """Read historical source coordinates without relying on active file layout."""
    return authored_monster_records(MONSTER_REFERENCE / 'collections', sources)


def original_monster_name(entry):
    details = entry.get('details', entry)
    return details.get('source_naming', {}).get('original_name', entry['name'])


def authored_relocated_monsters(data_root, sources):
    """Find the active, typed records for archived creatures by their historical identities."""
    by_original = {(entry['group'], original_monster_name(entry)): entry
                   for _, entry in authored_monster_profiles(data_root)}
    return [by_original[(entry['group'], entry['name'])] for _, entry in archived_monster_records(sources)]


ARCHIVED_ORIGINAL_MONSTER_SOURCES = frozenset({
    'monsters.yaml',
    'monsters/template.yaml',
    'monsters/steel-dragons.yaml',
    'monsters/chronica.yaml',
    'monsters/smash-and-grab.yaml',
    'monsters/tarta-wiki.yaml',
    'monsters/tarta-elementals-low.yaml',
    'monsters/tarta-elementals-high.yaml',
    'monsters/tarta-summons.yaml',
})


def authored_review_records(data_root):
    """Read editorial records directly from their owning pending spell sources."""
    records = []
    for path in sorted((Path(data_root) / 'geomancy-review').glob('source-*.yaml')):
        document = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=RulesLoader)
        records.extend({'name': entry['name'], **entry['review']} for entry in document['entries'] if isinstance(entry.get('review'), dict))
    return records
