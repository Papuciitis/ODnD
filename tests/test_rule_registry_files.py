"""Registry files form one identity namespace and stay modular when registered."""
from copy import deepcopy
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import yaml

from compiler import compile_data
from rule_identities import encoded, load_registry


class RuleRegistryFileTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.data = Path(self.temporary.name)
        self.root = self.data / 'rule-identities.yaml'
        self.write(self.root, {'version': 1, 'strict': True, 'entries': [], 'nodes': []})

    def write(self, path, document):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.safe_dump(document, allow_unicode=True, sort_keys=False), encoding='utf-8')

    def shard(self, name, entries=None, nodes=None, **metadata):
        path = self.data / 'rule-identities' / name
        self.write(path, {'version': 1, 'entries': entries or [], 'nodes': nodes or [], **metadata})
        return path

    def entry(self, name, **extra):
        return {'at': ['feats', '', name], 'id': encoded(['feats', '', name]), **extra}

    def test_discovers_nested_yaml_and_yml_with_root_entries_in_one_namespace(self):
        self.write(self.root, {'version': 1, 'strict': True, 'entries': [self.entry('Root')], 'nodes': []})
        first = self.entry('First', aliases=[encoded(['feats', '', 'Old first'])])
        self.shard('feats.yaml', [first])
        node = {'at': [first['id'], 'choice', 'Training'], 'id': 'training-node'}
        self.shard('nested/training.yml', nodes=[node])
        registry = load_registry(self.root)
        self.assertEqual(registry.ids, {self.entry('Root')['id'], first['id'], 'training-node'})
        self.assertEqual(registry.resolve(encoded(['feats', '', 'Old first'])), first['id'])
        self.assertEqual(registry.parent_ids['training-node'], first['id'])
        self.assertTrue(registry.strict)

    def test_monolithic_registry_still_loads_without_a_sibling_directory(self):
        record = self.entry('Legacy')
        self.write(self.root, {'version': 1, 'entries': [record], 'nodes': []})
        registry = load_registry(self.root)
        self.assertEqual(registry.entries, [record])
        self.assertFalse(registry.strict)

    def test_missing_policy_root_with_shards_fails_instead_of_losing_identities(self):
        self.shard('feats.yaml', [self.entry('First')])
        self.root.unlink()
        with self.assertRaisesRegex(ValueError, 'root.*policy|policy.*root'):
            load_registry(self.root)

    def test_missing_registry_without_shards_remains_permissive(self):
        self.root.unlink()
        registry = load_registry(self.root)
        self.assertFalse(registry.strict)
        self.assertFalse(registry.ids)

    def test_cross_file_duplicate_ids_and_aliases_name_both_files(self):
        for conflict in ('id', 'alias', 'locator', 'editor'):
            with self.subTest(conflict=conflict):
                first, second = self.entry('First'), self.entry('Second')
                if conflict == 'id':
                    second['id'] = first['id']
                elif conflict == 'alias':
                    first['aliases'] = [second['id']]
                elif conflict == 'locator':
                    second['at'] = first['at']
                else:
                    first['editorId'] = second['editorId'] = 'shared-editor'
                self.shard('a.yaml', [first])
                self.shard('b.yml', [second])
                with self.assertRaises(ValueError) as caught:
                    load_registry(self.root)
                self.assertIn('rule-identities/a.yaml', str(caught.exception).replace('\\', '/'))
                self.assertIn('rule-identities/b.yml', str(caught.exception).replace('\\', '/'))

    def test_shard_metadata_and_duplicate_yaml_fields_are_validated_with_path(self):
        invalid = [
            {'version': 2, 'entries': [], 'nodes': []},
            {'version': 1, 'entries': [], 'nodes': [], 'strict': False},
            {'version': 1, 'entries': {}, 'nodes': []},
            {'version': 1, 'entries': [], 'nodes': [], 'unexpected': []},
        ]
        for document in invalid:
            with self.subTest(document=document):
                path = self.data / 'rule-identities/broken.yaml'
                self.write(path, document)
                with self.assertRaisesRegex(ValueError, 'broken.yaml'):
                    load_registry(self.root)
        path.write_text('version: 1\nentries: []\nentries: []\nnodes: []\n', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'broken.yaml.*duplicate'):
            load_registry(self.root)

    def test_root_controls_allow_unregistered_for_the_aggregate(self):
        self.shard('feats.yaml', [self.entry('First')], strict=True)
        self.assertFalse(load_registry(self.root, allow_unregistered=True).strict)
        self.assertEqual(len(load_registry(self.root).entries), 1)

    def test_compiler_excludes_shards_from_rule_source_discovery(self):
        self.write(self.data / 'feats.yaml', {'section': 'feats', 'entries': [{'name': 'First'}]})
        self.shard('nested/feats.yaml', [self.entry('First')])
        sections = compile_data(self.data)
        feats = next(section for section in sections if section['key'] == 'feats')['entries']
        self.assertEqual([entry['entryId'] for entry in feats], [encoded(['feats', '', 'First'])])

    def test_windows_reserved_registry_paths_ignore_case(self):
        self.write(self.data / 'feats.yaml', {'section': 'feats', 'entries': [{'name': 'First'}]})
        self.write(self.data / 'Rule-Identities/custom.yaml', {'version': 1, 'entries': [self.entry('First')], 'nodes': []})
        if not (self.data / 'rule-identities').is_dir():
            self.skipTest('case-insensitive filesystem behavior')
        sections = compile_data(self.data)
        self.assertIn(self.entry('First')['id'], sections.identities.ids)

    def test_failed_migration_rolls_back_created_shards_and_preserves_original_bytes(self):
        import rule_identity_files
        race = {'at': ['races', '', 'Elf'], 'id': encoded(['races', '', 'Elf'])}
        document = {'version': 1, 'strict': True, 'entries': [self.entry('First'), race], 'nodes': []}
        self.write(self.root, document)
        before = self.root.read_bytes()
        original_write = rule_identity_files._write
        calls = 0
        def fail_second_write(path, content):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise OSError('injected disk failure')
            return original_write(path, content)
        with patch.object(rule_identity_files, '_write', side_effect=fail_second_write):
            with self.assertRaisesRegex(OSError, 'injected disk failure'):
                rule_identity_files.write_registry(self.root, document, modular=True)
        self.assertEqual(self.root.read_bytes(), before)
        self.assertEqual(list((self.data / 'rule-identities').rglob('*.yaml')), [])
        self.assertEqual(load_registry(self.root).entries, document['entries'])

    def test_failed_modular_update_restores_changed_shards_and_policy_root(self):
        import rule_identity_files
        first = self.entry('First')
        self.shard('feats.yaml', [first])
        self.shard('other.yaml', [self.entry('Second')])
        document = deepcopy(load_registry(self.root).document)
        document['entries'][0]['aliases'] = [encoded(['feats', '', 'Earlier first'])]
        document['entries'][1]['aliases'] = [encoded(['feats', '', 'Earlier second'])]
        before = {path: path.read_bytes() for path in self.data.rglob('*.yaml')}
        original_write = rule_identity_files._write
        calls = 0
        def fail_second_write(path, content):
            nonlocal calls
            calls += 1
            if calls == 2:
                raise OSError('injected disk failure')
            return original_write(path, content)
        with patch.object(rule_identity_files, '_write', side_effect=fail_second_write):
            with self.assertRaisesRegex(OSError, 'injected disk failure'):
                rule_identity_files.write_registry(self.root, document)
        self.assertEqual({path: path.read_bytes() for path in self.data.rglob('*.yaml')}, before)
        self.assertFalse(load_registry(self.root).aliases)

    def test_failed_initial_modular_write_removes_its_new_root_and_shards(self):
        import rule_identity_files
        self.root.unlink()
        document = {'version': 1, 'strict': True, 'entries': [self.entry('First')], 'nodes': []}
        original_write = rule_identity_files._write
        def fail_after_root_write(path, content):
            original_write(path, content)
            if path == self.root:
                raise OSError('injected root failure')
        with patch.object(rule_identity_files, '_write', side_effect=fail_after_root_write):
            with self.assertRaisesRegex(OSError, 'injected root failure'):
                rule_identity_files.write_registry(self.root, document, modular=True)
        self.assertFalse(self.root.exists())
        self.assertEqual(list((self.data / 'rule-identities').rglob('*.yaml')), [])
        self.assertFalse(load_registry(self.root).ids)

    def test_register_new_keeps_existing_shards_and_is_byte_idempotent(self):
        existing = self.entry('First', aliases=[encoded(['feats', '', 'Earlier first'])])
        shard = self.shard('custom/feats.yml', [existing])
        self.write(self.data / 'feats.yaml', {'section': 'feats', 'entries': [{'name': 'First'}, {'name': 'New feat'}]})
        script = Path(__file__).resolve().parents[1] / 'scripts/manage_rule_ids.py'
        def run():
            return subprocess.run([sys.executable, str(script), '--data-dir', str(self.data), '--register-new'], capture_output=True, text=True)
        result = run()
        self.assertEqual(result.returncode, 0, result.stderr)
        stub = yaml.safe_load(self.root.read_text(encoding='utf-8'))
        self.assertEqual(stub, {'version': 1, 'strict': True, 'entries': [], 'nodes': []})
        self.assertEqual(yaml.safe_load(shard.read_text(encoding='utf-8'))['entries'], [existing])
        registry = load_registry(self.root)
        self.assertEqual(len(registry.entries), 2)
        created = next(row for row in registry.entries if row['at'][2] == 'New feat')
        self.assertEqual(json.loads(created['id'])[:2], ['feats', 'id'])
        before = {path.relative_to(self.data): path.read_bytes() for path in self.data.rglob('*.y*ml')}
        result = run()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual({path.relative_to(self.data): path.read_bytes() for path in self.data.rglob('*.y*ml')}, before)
        self.write(self.data / 'feats.yaml', {'section': 'feats', 'entries': [{'name': 'First'}, {'name': 'New feat'}, {'name': 'Later feat'}]})
        result = run()
        self.assertEqual(result.returncode, 0, result.stderr)
        registry = load_registry(self.root)
        self.assertEqual(len(registry.entries), 3)
        self.assertEqual(registry.by_id[created['id']], created)
        self.assertEqual(yaml.safe_load(self.root.read_text(encoding='utf-8'))['entries'], [])

    def test_migration_preserves_fields_and_keeps_owner_nodes_in_bounded_domain_files(self):
        from rule_identity_files import write_registry
        from rule_identities import Registry
        fighter = {'at': ['classes', 'Base class', 'Fighter'], 'id': encoded(['classes', 'Base class', 'Old fighter']), 'aliases': [encoded(['classes', 'Base class', 'Older fighter'])]}
        knight = {'at': ['classes', 'Fighter archetypes', 'Knight'], 'id': encoded(['classes', 'Fighter archetypes', 'Knight'])}
        elf = {'at': ['races', '', 'Elf'], 'id': encoded(['races', '', 'Elf'])}
        spell = {'at': ['spells', 'Arcane cantrips', 'Spark'], 'id': encoded(['spells', 'Arcane cantrips', 'Spark'])}
        monster = {'at': ['monsters', 'Old beasts', 'Removed'], 'id': encoded(['monsters', 'Old beasts', 'Removed']), 'editorId': 'original-editor', 'editorAliases': ['earlier-editor'], 'retired': True}
        nodes = [{'at': [entry['id'], 'feature', 'Training', 0, 1], 'id': encoded([entry['id'], 'feature', 'Original training', 0, 1]), 'aliases': ['historical-node-' + str(index)]} for index, entry in enumerate((fighter, knight, elf, spell))]
        entries = [fighter, knight, elf, spell, monster] + [self.entry('Extra feat ' + str(index)) for index in range(600)]
        document = {'version': 1, 'strict': True, 'entries': entries, 'nodes': nodes}
        before = Registry(document)
        self.write(self.root, document)
        write_registry(self.root, document, modular=True)
        after = load_registry(self.root)
        self.assertEqual(after.by_id, before.by_id)
        self.assertEqual(after.aliases, before.aliases)
        self.assertEqual(after.generated, before.generated)
        self.assertEqual(after.retired, before.retired)
        self.assertEqual(after.editor_owners, before.editor_owners)
        for owner, expected in ((fighter, 'classes/fighter.yaml'), (knight, 'classes/fighter.yaml'), (elf, 'races/elf.yaml'), (spell, 'spells/arcane-cantrips.yaml')):
            value = yaml.safe_load((self.data / 'rule-identities' / expected).read_text(encoding='utf-8'))
            self.assertIn(owner, value['entries'])
            self.assertTrue(any(row['at'][0] == owner['id'] for row in value['nodes']))
        shards = list((self.data / 'rule-identities').rglob('*.yaml'))
        self.assertTrue((self.data / 'rule-identities/feats-02.yaml').is_file())
        self.assertLessEqual(max(len(file.read_text(encoding='utf-8').splitlines()) for file in shards), 1800)
        before_bytes = {file: file.read_bytes() for file in [self.root, *shards]}
        write_registry(self.root, after.document)
        self.assertEqual({file: file.read_bytes() for file in [self.root, *shards]}, before_bytes)


if __name__ == '__main__':
    unittest.main()
