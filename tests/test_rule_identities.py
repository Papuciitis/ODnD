"""Renames must preserve real compiled choice ownership and declaration targets."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest
import yaml

from compiler import compile_data
from character_rules import compile_character_rules
from tests.test_class_mechanics import document


def identity(*parts):
    return json.dumps(list(parts), ensure_ascii=False, separators=(',', ':'))


class RuleIdentityTests(unittest.TestCase):
    def compile(self, source, registry, automation=None):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'classes.yaml').write_text(yaml.safe_dump(source, sort_keys=False), encoding='utf-8')
            (path / 'rule-identities.yaml').write_text(yaml.safe_dump(registry, sort_keys=False), encoding='utf-8')
            if automation:
                (path / 'character-automation.yaml').write_text(yaml.safe_dump(automation, sort_keys=False), encoding='utf-8')
            sections = compile_data(path)
            return sections, compile_character_rules(sections)

    def test_class_feature_and_option_renames_keep_ids_and_declared_bonuses(self):
        source = document()
        entry = source['entries'][0]
        entry['name'] = 'Renamed caster'
        entry['sections'][2]['heading'] = 'Renamed training'
        entry['sections'][2]['body'] = 'At 1st level, choose one of the following:\n* Second - Second rules.\n* Renamed first - First rules.'
        cls = identity('classes', 'Base class', 'Unregistered caster')
        feature = identity(cls, 'feature', 'Local training', 0, 1)
        group = identity(feature, 'choice', 'Choose features')
        option = identity(group, 'First', 0)
        registry = {'version': 1, 'entries': [{'at': ['classes', 'Base class', 'Renamed caster'], 'id': cls}], 'nodes': [
            {'at': [cls, 'feature', 'Renamed training', 0, 1], 'id': feature},
            {'at': [feature, 'choice', 'Choose features'], 'id': group},
            {'at': [group, 'Renamed first', 0], 'id': option}]}
        automation = {'version': 1, 'rules': [{'entry': ['classes', 'Base class', 'Unregistered caster'], 'feature': 'Local training', 'level': 1, 'group': 'Choose features', 'option': 'First', 'mechanics': {'effects': [{'add': {'ac': 3}}]}}]}
        sections, metadata = self.compile(source, registry, automation)
        compiled = metadata['classes'][0]
        self.assertEqual(compiled['id'], cls)
        self.assertEqual(compiled['displayName'], 'Renamed caster')
        training = next(row for row in compiled['features'] if row['id'] == feature)
        self.assertEqual(training['displayName'], 'Renamed training')
        choice = training['choices'][0]
        self.assertEqual(choice['id'], group)
        self.assertEqual(next(row for row in choice['options'] if row['id'] == option)['displayName'], 'Renamed first')
        self.assertEqual(metadata['automation']['sources'][option]['effects'][0]['add']['ac'], 3)
        self.assertEqual(choice['countByLevel'][-1]['count'], 4)
        current = identity('classes', 'Base class', 'Renamed caster')
        self.assertEqual(metadata['identities']['aliases'][current], cls)
        actual = next(s for s in sections if s['key'] == 'classes')['entries'][0]
        self.assertEqual(actual['name'], 'Renamed caster')
        self.assertEqual(actual['entryId'], cls)

    def test_feature_rename_keeps_a_level_supplied_only_by_the_original_progression_table(self):
        source = document()
        entry = source['entries'][0]
        entry['sections'][0]['body']['rows'] = [[1, '-'], [2, 'Local improvement'], [3, 'Local training']]
        entry['sections'][2] = {'heading': 'Renamed training', 'body': 'Choose one of the following:\n* First - First rules.'}
        cls = identity('classes', 'Base class', entry['name'])
        feature = identity(cls, 'feature', 'Local training', 0, 3)
        registry = {'version': 1, 'entries': [{'at': ['classes', 'Base class', entry['name']], 'id': cls}], 'nodes': [{'at': [cls, 'feature', 'Renamed training', 0, 3], 'id': feature}]}
        _, metadata = self.compile(source, registry)
        training = next(row for row in metadata['classes'][0]['features'] if row['id'] == feature)
        self.assertEqual(training['level'], 3)
        self.assertEqual(training['displayName'], 'Renamed training')

    def test_regrouped_entries_keep_their_saved_reference(self):
        source = {'section': 'feats', 'entries': [{'name': 'New hardy', 'group': 'Resilience', 'description': 'Unchanged rule.'}]}
        old = identity('feats', '', 'Hardy')
        registry = {'version': 1, 'entries': [{'at': ['feats', 'Resilience', 'New hardy'], 'id': old}], 'nodes': []}
        sections, metadata = self.compile(source, registry)
        feat = next(s for s in sections if s['key'] == 'feats')['entries'][0]
        self.assertEqual(feat['entryId'], old)
        self.assertEqual(metadata['identities']['aliases'][identity('feats', 'Resilience', 'New hardy')], old)
        self.assertEqual(feat['details']['description'], 'Unchanged rule.')

    def test_registration_adds_new_ids_and_refuses_to_guess_a_rename(self):
        import subprocess
        import sys
        script = Path(__file__).resolve().parents[1] / 'scripts/manage_rule_ids.py'
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            source = {'section': 'feats', 'entries': [{'name': 'New feat', 'description': 'Original text.'}]}
            filename = path / 'feats-new.yaml'
            filename.write_text(yaml.safe_dump(source), encoding='utf-8')
            def run():
                return subprocess.run([sys.executable, str(script), '--data-dir', str(path), '--register-new'], capture_output=True, text=True)
            result = run()
            self.assertEqual(result.returncode, 0, result.stderr)
            registry_path = path / 'rule-identities.yaml'
            registry = yaml.safe_load(registry_path.read_text(encoding='utf-8'))
            permanent = registry['entries'][0]['id']
            self.assertEqual(json.loads(permanent)[:2], ['feats', 'id'])
            before = registry_path.read_bytes()
            source['entries'][0]['name'] = 'Renamed feat'
            filename.write_text(yaml.safe_dump(source), encoding='utf-8')
            result = run()
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(registry_path.read_bytes(), before, 'a guessed rename must never overwrite the registry')
            registry['entries'][0]['at'][2] = 'Renamed feat'
            registry_path.write_text(yaml.safe_dump(registry, sort_keys=False), encoding='utf-8')
            self.assertEqual(run().returncode, 0)
            self.assertEqual(yaml.safe_load(registry_path.read_text(encoding='utf-8'))['entries'][0]['id'], permanent)

    def test_published_catalog_has_permanent_entry_and_nested_ids(self):
        from rule_identities import identity_nodes
        root = Path(__file__).resolve().parents[1]
        sections = compile_data(root / 'data')
        metadata = compile_character_rules(sections)
        references = [entry.get('entryId') for section in sections for entry in section['entries']]
        self.assertTrue(all(references), 'every published entry must have a permanent identity')
        self.assertEqual(len(references), len(set(references)))
        declared = {row['id'] for key in ('entries', 'nodes') for row in sections.identities.document[key]}
        self.assertFalse(identity_nodes(metadata) - declared, 'every published nested choice needs a permanent identity')

    def test_latest_mystic_spells_keep_authored_rules_with_registered_identities(self):
        root = Path(__file__).resolve().parents[1]
        sources = []
        for level, name in ((2, 'Earth-claw'), (5, 'Soul strike')):
            document = yaml.safe_load((root / f'data/draft-spells/lvl-{level}-mystic-spells.yaml').read_text(encoding='utf-8'))
            sources.append(next(row for row in document['entries'] if row['name'] == name))
        from rule_identities import load_registry
        registry = deepcopy(load_registry(root / 'data/rule-identities.yaml').document)
        locators = [['spells', row['group'], row['name']] for row in sources]
        registry['entries'] = [row for row in registry['entries'] if row['at'] in locators]
        registry['nodes'] = []
        self.assertCountEqual([row['at'] for row in registry['entries']], locators)
        sections, metadata = self.compile({'section': 'spells', 'entries': sources}, registry)
        spells = {row['name']: row for section in sections if section['key'] == 'spells' for row in section['entries']}
        for source in sources:
            self.assertEqual(spells[source['name']]['details'], {key: value for key, value in source.items() if key not in ('name', 'group')})
        earth = spells['Earth-claw']['entryId']
        self.assertEqual(json.loads(earth)[:2], ['spells', 'id'])
        self.assertEqual(metadata['identities']['aliases'][identity('spells', 'Mystic spells', 'Earth-claw')], earth)
        self.assertEqual(spells['Soul strike']['entryId'], identity('spells', 'Mystic spells', 'Soul strike'))

    def test_duplicate_ids_and_ambiguous_aliases_are_rejected(self):
        source = {'section': 'feats', 'entries': [{'name': 'A'}, {'name': 'B'}]}
        a, b = identity('feats', '', 'A'), identity('feats', '', 'B')
        records = [{'at': ['feats', '', 'A'], 'id': a}, {'at': ['feats', '', 'B'], 'id': b}]
        cases = []
        value = deepcopy(records); value[1]['id'] = a; cases.append(value)
        value = deepcopy(records); value[0]['aliases'] = [b]; cases.append(value)
        value = deepcopy(records); value[0]['aliases'] = [b]; value[1]['aliases'] = [a]; cases.append(value)
        for entries in cases:
            with self.subTest(entries=entries), self.assertRaisesRegex(ValueError, 'ID|alias'):
                self.compile(source, {'version': 1, 'entries': entries, 'nodes': []})

    def test_retirement_does_not_hide_an_unrelated_missing_node(self):
        retired = identity('feats', '', 'Removed')
        active = identity('feats', '', 'New entry')
        node = identity(active, 'Text mentions ' + retired, 0)
        registry = {'version': 1, 'entries': [{'at': ['feats', '', 'Removed'], 'id': retired, 'retired': True}, {'at': ['feats', '', 'New entry'], 'id': active}], 'nodes': [{'at': json.loads(node), 'id': node}]}
        with self.assertRaisesRegex(ValueError, 'node identity.*missing'):
            self.compile({'section': 'feats', 'entries': [{'name': 'New entry'}]}, registry)

    def test_published_monster_identity_keeps_the_existing_editor_key(self):
        saved = identity('monsters', 'Old group', 'Old creature')
        editor = identity('monsters/old.yaml', 'Old group', 'Old creature')
        registry = {'version': 1, 'entries': [{'at': ['monsters', 'New group', 'New creature'], 'id': saved, 'editorId': editor}], 'nodes': []}
        sections, _ = self.compile({'section': 'monsters', 'entries': [{'name': 'New creature', 'group': 'New group', 'hp': 30}]}, registry)
        creature = next(section for section in sections if section['key'] == 'monsters')['entries'][0]
        self.assertEqual(creature['entryId'], saved)
        self.assertEqual(creature['editorId'], editor)

    def test_retiring_a_feature_reserves_its_nested_choices_until_it_is_restored(self):
        source = document()
        original = deepcopy(source)
        cls = identity('classes', 'Base class', 'Unregistered caster')
        feature = identity(cls, 'feature', 'Local training', 0, 1)
        group = identity(feature, 'choice', 'Choose features')
        option = identity(group, 'First', 0)
        source['entries'][0]['sections'].pop(2)
        source['entries'][0]['class_mechanics']['recurringChoices'] = []
        registry = {'version': 1, 'entries': [{'at': ['classes', 'Base class', 'Unregistered caster'], 'id': cls}], 'nodes': [
            {'at': json.loads(feature), 'id': feature, 'retired': True},
            {'at': json.loads(group), 'id': group}, {'at': json.loads(option), 'id': option}]}
        _, metadata = self.compile(source, registry)
        self.assertTrue({feature, group, option} <= set(metadata['identities']['retired']))
        registry['nodes'][0]['retired'] = False
        _, metadata = self.compile(original, registry)
        self.assertEqual(next(row for row in metadata['classes'][0]['features'] if row['id'] == feature)['choices'][0]['id'], group)
        self.assertFalse(metadata['identities']['retired'])

    def test_renamed_oath_heading_and_child_keep_their_choice_group(self):
        cls = identity('classes', 'Base class', 'Oath keeper')
        feature = identity(cls, 'feature', 'Oath', 0, 1)
        group = identity(feature, 'choice', 'Oaths')
        option = identity(group, 'Oath of Mercy', 0)
        source = {'section': 'classes', 'entries': [{'name': 'Oath keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Promise', 'body': 'At 1st level, choose one of the following.'},
            {'heading': 'Mercy pact', 'body': 'Original mercy rules.'}]}]}
        registry = {'version': 1, 'entries': [{'at': ['classes', 'Base class', 'Oath keeper'], 'id': cls}], 'nodes': [
            {'at': [cls, 'feature', 'Promise', 0, 1], 'id': feature},
            {'at': json.loads(group), 'id': group}, {'at': [group, 'Mercy pact', 0], 'id': option}]}
        _, metadata = self.compile(source, registry)
        oath = next(row for row in metadata['classes'][0]['features'] if row['id'] == feature)
        self.assertEqual(oath['choices'][0]['options'][0]['id'], option)
        self.assertEqual(oath['choices'][0]['options'][0]['displayName'], 'Mercy pact')

    def test_a_current_entry_label_cannot_steal_another_rules_legacy_reference(self):
        original = identity('feats', '', 'Original')
        source = {'section': 'feats', 'entries': [{'name': 'Renamed'}, {'name': 'Original'}]}
        registry = {'version': 1, 'entries': [{'at': ['feats', '', 'Renamed'], 'id': original},
                    {'at': ['feats', '', 'Original'], 'id': identity('feats', 'id', 'new-rule')}], 'nodes': []}
        with self.assertRaisesRegex(ValueError, 'reserved|alias|ID'):
            self.compile(source, registry)

    def test_two_monsters_cannot_share_a_pinned_editor_identity(self):
        source = {'section': 'monsters', 'entries': [{'name': 'A', 'group': 'Beasts'}, {'name': 'B', 'group': 'Beasts'}]}
        registry = {'version': 1, 'entries': [{'at': ['monsters', 'Beasts', name], 'id': identity('monsters', 'Beasts', name), 'editorId': 'same-editor'} for name in ('A', 'B')], 'nodes': []}
        with self.assertRaisesRegex(ValueError, 'editor'):
            self.compile(source, registry)

    def test_registration_pins_new_monster_editor_keys_and_native_magic_aliases(self):
        import subprocess
        import sys
        script = Path(__file__).resolve().parents[1] / 'scripts/manage_rule_ids.py'
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'monster-new.yaml').write_text(yaml.safe_dump({'section': 'monsters', 'entries': [{'name': 'New creature', 'group': 'Beasts', 'hp': 10}]}), encoding='utf-8')
            (path / 'magic-new.yaml').write_text(yaml.safe_dump({'section': 'magic-items', 'entries': [{'name': 'New item', 'group': 'Weapons', 'id': 'native-item', 'magic_bonus': 2}]}), encoding='utf-8')
            result = subprocess.run([sys.executable, str(script), '--data-dir', str(path), '--register-new'], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            sections = compile_data(path)
            creature = next(section for section in sections if section['key'] == 'monsters')['entries'][0]
            item = next(section for section in sections if section['key'] == 'magic-items')['entries'][0]
            self.assertEqual(creature['editorId'], identity('monster-new.yaml', 'Beasts', 'New creature'))
            self.assertIn(identity('magic-items', '', 'native-item'), item['entryAliases'])

    def test_saved_node_ids_and_positional_source_locators_have_separate_resolution(self):
        spell = identity('spells', 'Arcane cantrips', 'Moving upgrades')
        first, second = spell + ':upgrade:0', spell + ':upgrade:1'
        source = {'section': 'spells', 'entries': [{'name': 'Moving upgrades', 'group': 'Arcane cantrips', 'upgrades': 'At 3rd level, choose one upgrade.\n* Second - Second rules.\n* First - First rules.'}]}
        registry = {'version': 1, 'entries': [{'at': ['spells', 'Arcane cantrips', 'Moving upgrades'], 'id': spell}], 'nodes': [
            {'at': first, 'id': second}, {'at': second, 'id': first}, {'at': spell + ':upgrades', 'id': spell + ':upgrades'}]}
        sections, metadata = self.compile(source, registry)
        options = metadata['spellProgressions'][0]['options']
        self.assertIn('First', next(option for option in options if option['id'] == first)['details'])
        self.assertIn('Second', next(option for option in options if option['id'] == second)['details'])
        self.assertEqual(sections.identities.resolve(first), first)
        self.assertNotIn(first, metadata['identities']['aliases'])

    def test_a_node_locator_cannot_reclaim_a_retired_explicit_alias(self):
        from rule_identities import Registry
        owner = identity('classes', 'Base class', 'Owner')
        retired = identity(owner, 'feature', 'Retired', 0, 1)
        legacy = identity(owner, 'feature', 'Legacy alias', 0, 1)
        document = {'version': 1, 'entries': [{'at': ['classes', 'Base class', 'Owner'], 'id': owner}], 'nodes': [
            {'at': json.loads(retired), 'id': retired, 'retired': True, 'aliases': [legacy]},
            {'at': json.loads(legacy), 'id': identity(owner, 'feature', 'New source', 0, 1)}]}
        with self.assertRaisesRegex(ValueError, 'alias|reserved'):
            Registry(document)

    def test_editor_locator_history_is_published_without_changing_the_rule_id(self):
        saved = identity('monsters', 'Old group', 'Original')
        legacy = identity('monsters/first.yaml', 'Old group', 'First')
        document = {'version': 1, 'entries': [{'at': ['monsters', 'New group', 'Current'], 'id': saved,
                    'editorId': identity('monsters/original.yaml', 'Old group', 'Original'), 'editorAliases': [legacy]}], 'nodes': []}
        sections, _ = self.compile({'section': 'monsters', 'entries': [{'name': 'Current', 'group': 'New group', 'hp': 10}]}, document)
        entry = next(section for section in sections if section['key'] == 'monsters')['entries'][0]
        self.assertIn(legacy, entry['editorAliases'])
        self.assertEqual(entry['entryId'], saved)

    def test_entry_aliases_cannot_cross_the_review_and_player_section_boundary(self):
        source = {'section': 'spells', 'entries': [{'name': 'Approved', 'group': 'Mystic spells'}]}
        document = {'version': 1, 'entries': [{'at': ['spells', 'Mystic spells', 'Approved'], 'id': identity('spells', 'Mystic spells', 'Approved'),
                    'aliases': [identity('geomancy-review', '', 'Pending')]}], 'nodes': []}
        with self.assertRaisesRegex(ValueError, 'alias'):
            self.compile(source, document)

    def test_missing_active_bindings_require_explicit_retirement(self):
        source = {'section': 'feats', 'entries': [{'name': 'New entry'}]}
        old = {'at': ['feats', '', 'Removed'], 'id': identity('feats', '', 'Removed')}
        with self.assertRaisesRegex(ValueError, 'identity.*missing|missing.*identity'):
            self.compile(source, {'version': 1, 'entries': [old], 'nodes': []})
        old['retired'] = True
        sections, metadata = self.compile(source, {'version': 1, 'entries': [old], 'nodes': []})
        self.assertIn(old['id'], metadata['identities']['retired'])
        self.assertEqual(len(next(s for s in sections if s['key'] == 'feats')['entries']), 1)


if __name__ == '__main__':
    unittest.main()
