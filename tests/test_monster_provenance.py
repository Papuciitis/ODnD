"""Compact creature sources preserve current rules, evidence and summon identity."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
import json
from pathlib import Path
import tempfile
import unittest

import yaml
from odnd.monsters.monster_source_data import attach_monster_source_records


class MonsterProvenanceTests(FixtureTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.data = self.root / 'data'
        self.data.mkdir()
        self.reference = 'Notebook / p. 2 / Clay guardian'
        self.evidence = {'reference': self.reference, 'source_ref': 'Notebook / p. 2',
                         'original_5e': {'hp': 12, 'flying': False, 'weight': 2.5, 'note': None},
                         'conversion_notes': ['HP completed; use the current printed profile.']}
        self.creature = {'name': 'Clay guardian', 'group': 'Constructs', 'reference': self.reference,
                         'hp': 30, 'ac': '12', 'abilities': {'str': 16},
                         'source_naming': {'previous_names': ['Old clay guardian']},
                         'traits': [{'name': 'Statistics when created by Clay spell',
                                     'description': 'Use 40 HP for that spell only.'}],
                         'material_options': [{'name': 'Glaze', 'id': 'material:glaze',
                                               'effects': {'ac': 2}}]}

    def write(self, creatures=None, evidence=None):
        (self.data / 'guardians.yaml').write_text(yaml.safe_dump(
            {'section': 'monsters', 'entries': creatures if creatures is not None else [self.creature]},
            sort_keys=False), encoding='utf-8')
        path = self.root / 'reference/monsters/provenance.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({'entries': evidence if evidence is not None else [self.evidence]}), encoding='utf-8')

    def compile(self):
        sections = compile_data(self.data)
        return sections, next(s['entries'] for s in sections if s['key'] == 'monsters')

    def test_reference_restores_evidence_without_replacing_current_rules_or_nested_material_ids(self):
        self.write()
        _, creatures = self.compile()
        entry = creatures[0]
        self.assertNotIn('reference', entry['details'])
        self.assertEqual(entry.get('monsterSource'), {'reference': self.reference})
        self.assertEqual(entry['details']['source_ref'], 'Notebook / p. 2')
        self.assertEqual(entry['details']['hp'], '30')
        self.assertEqual(entry['details']['original_5e'], {'hp': '12', 'flying': 'false', 'weight': '2.5', 'note': 'null'})
        self.assertEqual(entry['details']['material_options'][0]['id'], 'material:glaze')
        self.assertEqual(entry['details']['traits'], self.creature['traits'])
        self.assertEqual(entry['details']['source_naming'], self.creature['source_naming'])

    def test_reference_identity_survives_rename_regroup_move_and_source_order_changes(self):
        self.write()
        before = self.compile()[1][0]
        renamed = {**self.creature, 'name': 'Glazed guardian', 'group': 'Figurines'}
        self.write([{'name': 'Other creature', 'group': 'Constructs', 'hp': 2}, renamed])
        (self.data / 'guardians.yaml').rename(self.data / 'figurines.yaml')
        after = self.compile()[1][1]
        self.assertEqual(before['entryId'], after['entryId'])
        self.assertRegex(after['details']['id'], r'^mon-[a-f0-9]{20}$')

    def test_explicit_identity_is_preserved_and_recorded_for_source_export(self):
        self.write([{**self.creature, 'id': 'clay-guardian'}])
        entry = self.compile()[1][0]
        self.assertEqual(entry['details']['id'], 'clay-guardian')
        self.assertEqual(entry.get('monsterSource'), {'reference': self.reference, 'authoredId': 'clay-guardian'})

    def test_typed_source_seed_remains_compact_and_retains_native_values(self):
        self.write()
        sections, creatures = self.compile()
        attach_monster_source_records(sections, self.data)
        self.assertEqual(creatures[0]['sourceRecord'], self.creature)
        self.assertNotIn('original_5e', creatures[0]['sourceRecord'])
        self.assertNotIn('id', creatures[0]['sourceRecord'])

    def test_current_name_spell_links_follow_the_derived_identity_and_keep_spell_modifications(self):
        self.write()
        spell = {'name': 'Clay spell', 'group': 'arcane', 'lvl': '1', 'types': [],
                 'effect': 'Create one guardian with 40 HP for 1 minute.',
                 'summon_links': [{'monster': 'Clay guardian', 'notes': 'Its spell profile has 40 HP.'}]}
        (self.data / 'spells.yaml').write_text(yaml.safe_dump({'section': 'spells', 'entries': [spell]}), encoding='utf-8')
        sections, creatures = self.compile()
        result = next(s['entries'][0] for s in sections if s['key'] == 'spells')
        self.assertEqual(result['details']['summons'][0]['entryId'], creatures[0]['entryId'])
        self.assertEqual(result['details']['summons'][0]['notes'], 'Its spell profile has 40 HP.')
        self.assertEqual(result['details']['effect'], spell['effect'])

    def test_missing_and_duplicate_archive_records_report_the_problem(self):
        self.write(evidence=[])
        with self.assertRaisesRegex(ValueError, 'guardians.yaml.*Clay guardian.*unknown.*Notebook'):
            self.compile()
        self.write(evidence=[self.evidence, self.evidence])
        with self.assertRaisesRegex(ValueError, 'duplicate.*Notebook'):
            self.compile()
        self.write([self.creature, {**self.creature, 'name': 'Duplicate guardian'}])
        with self.assertRaisesRegex(ValueError, 'guardians.yaml.*Duplicate guardian.*reference.*already'):
            self.compile()

    def test_spell_link_survives_browser_rename_without_duplicating_the_creature(self):
        renamed = {**self.creature, 'name': 'Glazed guardian',
                   'source_naming': {'previous_names': ['Clay guardian']}}
        self.write([renamed])
        spell = {'name': 'Clay spell', 'group': 'arcane', 'lvl': '1', 'types': [],
                 'effect': 'Create one guardian.', 'summon_links': ['Clay guardian']}
        (self.data / 'spells.yaml').write_text(yaml.safe_dump({'section': 'spells', 'entries': [spell]}), encoding='utf-8')
        sections, creatures = self.compile()
        summon = next(s['entries'][0] for s in sections if s['key'] == 'spells')['details']['summons'][0]
        self.assertEqual(len(creatures), 1)
        self.assertEqual(summon, {'monster': 'Glazed guardian', 'entryId': creatures[0]['entryId']})

    def test_renamed_spell_links_still_reject_ambiguous_names_and_duplicate_targets(self):
        renamed = {**self.creature, 'name': 'Glazed guardian',
                   'source_naming': {'previous_names': ['Clay guardian']}}
        spell = {'name': 'Clay spell', 'group': 'arcane', 'lvl': '1', 'types': [],
                 'effect': 'Create one guardian.', 'summon_links': ['Clay guardian']}
        spell_path = self.data / 'spells.yaml'
        self.write([renamed, {'name': 'Other guardian', 'hp': 2,
                             'source_naming': {'previous_names': ['Clay guardian']}}])
        spell_path.write_text(yaml.safe_dump({'section': 'spells', 'entries': [spell]}), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'spells.yaml.*summon_links.*ambiguous.*Clay guardian'):
            self.compile()
        self.write([renamed])
        spell['summon_links'].append('Glazed guardian')
        spell_path.write_text(yaml.safe_dump({'section': 'spells', 'entries': [spell]}), encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'spells.yaml.*summon_links.*duplicate.*Glazed guardian'):
            self.compile()

    def test_archive_cannot_hide_active_rules_or_live_name_resolution(self):
        for field in ('hp', 'actions', 'source_naming', 'source_template'):
            with self.subTest(field=field):
                self.write(evidence=[{**self.evidence, field: 'Do not archive this'}])
                with self.assertRaisesRegex(ValueError, 'only source evidence'):
                    self.compile()

    def test_compact_entries_cannot_override_their_linked_evidence(self):
        self.write([{**self.creature, 'original_5e': 'Conflicting snapshot'}])
        with self.assertRaisesRegex(ValueError, 'guardians.yaml.*Clay guardian.*original_5e.*archive'):
            self.compile()

    def test_ordinary_creatures_need_no_archive_or_generated_identity(self):
        (self.data / 'creature.yaml').write_text('section: monsters\nentries:\n- name: New beast\n  hp: 7\n', encoding='utf-8')
        _, creatures = self.compile()
        self.assertEqual(creatures[0]['details'], {'hp': '7'})
        self.assertNotIn('monsterSource', creatures[0])
