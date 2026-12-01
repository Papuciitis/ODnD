"""Register new rule IDs; existing bindings must be updated explicitly for renames."""
import argparse
from copy import deepcopy
import json
from pathlib import Path
import sys
import uuid
import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from compiler import compile_data
from character_rules import compile_character_rules
from rule_identities import encoded, entry_id, identity_nodes, load_registry, legacy_entry_id, monster_editor_id, monster_editor_target
from build import write_page


def register(data_dir):
    path = data_dir / 'rule-identities.yaml'
    document = deepcopy(load_registry(path).document)
    sections = compile_data(data_dir, identity_document=document, allow_unregistered=True)
    existing = {tuple(row['at']) for row in document['entries'] if not row.get('retired')}
    for section in sections:
        for entry in section['entries']:
            selector = [section['key'], entry['group'], entry['name']]
            if tuple(selector) in existing:
                continue
            document['entries'].append({'at': selector, 'id': encoded([section['key'], 'id', str(uuid.uuid4())])})
    sections = compile_data(data_dir, identity_document=document, allow_unregistered=True)
    metadata = compile_character_rules(sections)
    records = {tuple(row['at']): row for row in document['entries'] if not row.get('retired')}
    for section in sections:
        for entry in section['entries']:
            row = records[(section['key'], entry['group'], entry['name'])]
            aliases = list(row.get('aliases', []))
            candidates = [encoded(row['at'])]
            if section['key'] == 'magic-items' and entry.get('details', {}).get('id'):
                candidates.append(legacy_entry_id(section['key'], entry))
            if section['key'] == 'monsters':
                row.setdefault('editorId', monster_editor_id(entry))
                row['editorAliases'] = list(dict.fromkeys([*row.get('editorAliases', []), monster_editor_target(entry)]))
                if entry.get('details', {}).get('id'):
                    candidates.append(encoded(['monsters', 'id', str(entry['details']['id'])]))
            for alias in candidates:
                if alias != row['id'] and alias not in aliases:
                    aliases.append(alias)
            if aliases:
                row['aliases'] = aliases
    known = {row['id'] for key in ('entries', 'nodes') for row in document[key]}
    for identity in sorted(identity_nodes(metadata) - known):
        try:
            at = json.loads(identity)
        except ValueError:
            at = identity
        document['nodes'].append({'at': at, 'id': identity})
    document['strict'] = True
    sections = compile_data(data_dir, identity_document=document)
    compile_character_rules(sections)
    write_page(path, '# Permanent IDs: change source labels and at locators together; never edit an existing id.\n# See docs/stable-rule-identities.md and scripts/manage_rule_ids.py.\n' + yaml.safe_dump(document, allow_unicode=True, sort_keys=False, width=160))
    return len(document['entries']), len(document['nodes'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-dir', type=Path, default=ROOT / 'data')
    parser.add_argument('--register-new', action='store_true', required=True)
    args = parser.parse_args()
    try:
        entries, nodes = register(args.data_dir)
    except (ValueError, TypeError, OSError) as exc:
        parser.exit(1, str(exc) + '\n')
    print(f'Registered {entries} entry IDs and {nodes} feature/choice IDs.')


if __name__ == '__main__':
    main()
