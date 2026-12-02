"""Compare catalog coverage with authored inventories instead of fixed totals."""

from collections import Counter
from pathlib import Path

import yaml

from compiler import RulesLoader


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
        document = yaml.safe_load(path.read_text(encoding='utf-8-sig'))
        if isinstance(document, dict) and document.get('section') == 'monsters':
            for entry in document.get('entries', []):
                yield source, {'group': document.get('group', ''), **entry}
        for entry in embedded(document):
            yield source, {'group': 'Summoned creatures', **entry}


def authored_monster_inventory(data_root, sources=None):
    """Read source identities independently of compilation and naming overrides."""
    return Counter((source, entry['group'].strip(), entry['name'].strip())
                   for source, entry in authored_monster_records(data_root, sources))


def compiled_monster_inventory(entries):
    """Renamed creatures retain their authored identity in monster_target."""
    inventory = Counter()
    for entry in entries:
        target = entry.get('monster_target', entry)
        inventory[(target.get('source', entry['source']), target['group'], target['name'])] += 1
    return inventory

ORIGINAL_MONSTER_SOURCES = frozenset({
    'monsters.yaml',
    'monsters/template.yaml',
    'monsters/steel-dragons.yaml',
    'monsters/chronica.yaml',
    'monsters/smash-and-grab.yaml',
    'monsters/tarta-wiki.yaml',
    'monsters/tarta-elementals-low.yaml',
    'monsters/tarta-elementals-high.yaml',
    'monsters/tarta-summons.yaml',
    'geomancy-review/source-55-60.yaml',
    'geomancy-review/source-61-67.yaml',
})


def authored_review_records(data_root):
    """Read editorial records directly from their owning pending spell sources."""
    records = []
    for path in sorted((Path(data_root) / 'geomancy-review').glob('source-*.yaml')):
        document = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=RulesLoader)
        records.extend({'name': entry['name'], **entry['review']} for entry in document['entries'] if isinstance(entry.get('review'), dict))
    return records
