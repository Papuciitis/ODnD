"""Compare catalog coverage with authored inventories instead of fixed totals."""

from collections import Counter
from pathlib import Path

import yaml

from compiler import RulesLoader


def authored_monster_inventory(data_root, sources=None):
    """Read source identities independently of compilation and naming overrides."""
    data_root = Path(data_root)
    paths = sorted(data_root.rglob('*.yaml'))
    inventory = Counter()
    for path in paths:
        source = path.relative_to(data_root).as_posix()
        if not path.is_file() or sources is not None and source not in sources:
            continue
        document = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=RulesLoader)
        if not isinstance(document, dict) or document.get('section') != 'monsters':
            continue
        for entry in document.get('entries', []):
            inventory[(source, entry.get('group', document.get('group', '')).strip(), entry['name'].strip())] += 1
    return inventory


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
})
