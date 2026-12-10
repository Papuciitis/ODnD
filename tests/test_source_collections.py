"""Ordinary source collections carry their meaning at any filename or location."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

import importlib.util
from pathlib import Path
import shutil
import tempfile
import unittest

import yaml
from odnd.catalog.compiler import source_records
from odnd.character.character_rules import compile_character_rules
from scripts import import_monsters


ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('collection_chronica', ROOT / 'scripts/import_chronica_monsters.py')
CHRONICA = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CHRONICA)


class SourceCollectionTests(FixtureTestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)

    def write(self, source, document):
        path = self.root / source
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.safe_dump(document, sort_keys=False), encoding='utf-8')

    def catalog(self):
        return {section['key']: section['entries'] for section in compile_data(self.root)}

    def test_multiple_collections_keep_reserved_rule_names_and_groups_at_any_path(self):
        self.write('unfamiliar/mixed.yml', [
            {'section': 'items', 'entries': [{'name': 'Staff', 'group': 'Simple staves',
                'details': {'group': 'staves', 'type': 'simple', 'damage': '1d6b'}}]},
            {'section': 'weapon-rules', 'entries': [
                {'name': 'Properties', 'group': 'Properties',
                 'details': {'name': 'General properties', 'description': 'Exact introductory rules.'}},
                {'name': 'Reach', 'group': 'Properties', 'details': 'Increase reach by 5/10/15 ft.'},
            ]},
        ])
        catalog = self.catalog()
        self.assertEqual(catalog['items'][0]['details'], {'group': 'staves', 'type': 'simple', 'damage': '1d6b'})
        self.assertEqual(catalog['items'][0]['group'], 'Simple staves')
        self.assertEqual(catalog['weapon-rules'][0]['name'], 'Properties')
        self.assertEqual(catalog['weapon-rules'][0]['details']['name'], 'General properties')
        self.assertEqual(catalog['weapon-rules'][1]['details'], 'Increase reach by 5/10/15 ft.')
        self.assertTrue(all(entry['source'] == 'unfamiliar/mixed.yml'
                            for entries in catalog.values() for entry in entries))

    def test_explicit_groups_and_local_client_annotations_work_in_a_new_collection(self):
        self.write('future/local-content.yml', [
            {'section': 'classes', 'entries': [{'name': 'Lamplighter', 'group': 'Base class',
                'sections': [{'heading': 'Local training', 'body': 'At 1st level, practice tending lamps.'}],
                'automation_rules': [{'feature': 'Local training', 'level': 1,
                    'mechanics': {'effects': [{'add': {'restDice': 2}}]}}]}]},
            {'section': 'races', 'entries': [{'name': 'Moonborn', 'speed': '25 ft'}]},
            {'section': 'feats', 'entries': [{'name': 'Steady flame', 'requirements': ['13 Intelligence'],
                'description': 'Keep the flame steady.'}]},
            {'section': 'conditions', 'entries': [{'name': 'Glowing', 'group': 'Local states',
                'description': 'A visible light.'}]},
            {'section': 'spells', 'entries': [{'name': 'Local lantern', 'group': 'Arcane cantrips',
                'upgrades': {'description': 'At 5th level, choose an upgrade.',
                    'options': [{'description': 'Enlarge the light.'}]}}]},
            {'section': 'design-notes', 'entries': [{'name': 'Local design', 'group': 'Prototype',
                'sections': [{'heading': 'Observation', 'body': 'Keep this exact note.'}]}]},
        ])
        catalog = compile_data(self.root)
        metadata = compile_character_rules(catalog)
        self.assertEqual(metadata['classes'][0]['name'], 'Lamplighter')
        feature = metadata['classes'][0]['features'][0]
        self.assertEqual(metadata['automation']['sources'][feature['id']]['effects'], [{'add': {'restDice': 2}}])
        self.assertEqual(metadata['races'][0]['name'], 'Moonborn')
        progression = next(row for row in metadata['spellProgressions'] if row['name'] == 'Local lantern')
        self.assertEqual(progression['levels'], [5])
        self.assertEqual(progression['options'][0]['name'], 'Enlarge the light.')
        self.assertTrue(all(entry['source'] == 'future/local-content.yml' for section in catalog for entry in section['entries']))

    def test_explicit_nested_details_cannot_mix_with_flat_rule_fields(self):
        for field in ('description', 'damage', 'automation_rules'):
            with self.subTest(field=field):
                self.write('unknown.yaml', {'section': 'rules', 'entries': [
                    {'name': 'Mixed', 'details': {'description': 'One source.'}, field: 'Another source.'},
                ]})
                with self.assertRaisesRegex(ValueError, 'unknown.yaml:.*details.*flat'):
                    self.catalog()

    def test_nested_details_reject_empty_text_sequences_and_missing_values(self):
        for details in ('', '   ', [], ['Rule']):
            with self.subTest(details=details):
                self.write('unknown.yaml', {'section': 'rules', 'entries': [{'name': 'Invalid', 'details': details}]})
                with self.assertRaisesRegex(ValueError, 'unknown.yaml:.*details'):
                    self.catalog()
        (self.root / 'unknown.yaml').write_text('section: rules\nentries:\n- name: Missing\n  details:\n', encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'unknown.yaml:.*details'):
            self.catalog()
        # RulesLoader preserves scalar YAML notation as text; typed callers still
        # must provide a mapping or text rather than a null/boolean/number value.
        for details in (None, False, 42):
            with self.subTest(details=details), self.assertRaisesRegex(ValueError, 'details'):
                list(source_records({'section': 'rules', 'entries': [{'name': 'Invalid', 'details': details}]}))

    def test_original_filenames_do_not_accept_unwrapped_legacy_shapes(self):
        cases = {
            'weapons.yaml': {'weapons': []},
            'conditions.yaml': {'conditions': {'Old': {'Prone': {'desc': 'Old rule'}}}},
            'feats.yaml': {'feats': {'Old feat': {'description': 'Old rule'}}},
            'races.yml': [{'name': 'Old race'}],
            'spells/arcane_cantrips.yaml': [{'name': 'Old cantrip'}],
            'class_occultist.yaml': {'Occultist': {'description': 'Old rule'}},
            'arch_spellblade.yaml': {'description': 'Old rule'},
            'maneuver-notes.yaml': {'name': 'Old note', 'description': 'Old rule'},
        }
        for source, document in cases.items():
            for path in (source, 'new-location/unrelated.yaml'):
                with self.subTest(path=path), tempfile.TemporaryDirectory() as directory:
                    root = Path(directory)
                    file = root / path
                    file.parent.mkdir(parents=True, exist_ok=True)
                    file.write_text(yaml.safe_dump(document), encoding='utf-8')
                    with self.assertRaisesRegex(ValueError, 'section.*entries'):
                        compile_data(root)

    def test_multiple_collections_still_resolve_monster_overrides(self):
        self.write('nested/z-original.yml', {'section': 'monsters', 'entries': [{'name': 'Moth', 'hp': '1'}]})
        self.write('nested/a-revisions.yaml', [
            {'section': 'rules', 'entries': [{'name': 'Care', 'description': 'Handle carefully.'}]},
            {'section': 'monsters', 'entries': [], 'monster_overrides': [{
                'target': {'source': 'nested/z-original.yml', 'group': '', 'name': 'Moth'},
                'entry': {'name': 'Giant moth', 'hp': '9'},
            }]},
        ])
        moth = self.catalog()['monsters'][0]
        self.assertEqual((moth['name'], moth['details']['hp']), ('Giant moth', '9'))
        self.assertEqual(moth['source'], 'nested/z-original.yml')

    def test_collection_lists_require_only_standard_collections(self):
        for document in ([], [None], [{'section': 'rules'}], [{'section': 'rules', 'entries': [], 'loader': 'rules'}]):
            with self.subTest(document=document):
                self.write('unknown.yaml', document)
                with self.assertRaisesRegex(ValueError, 'unknown.yaml:'):
                    self.catalog()

    def test_unknown_sections_are_rejected_even_without_entries(self):
        invalid = {'section': 'spelss', 'entries': []}
        for document in (invalid, [{'section': 'rules', 'entries': []}, invalid]):
            with self.subTest(document=document):
                self.write('future/empty.yml', document)
                with self.assertRaisesRegex(ValueError, "future/empty.yml:.*unknown section 'spelss'"):
                    self.catalog()

    def test_valid_empty_collections_remain_valid(self):
        for document in ({'section': 'spells', 'entries': []},
                         [{'section': 'rules', 'entries': []}, {'section': 'spells', 'entries': []}]):
            with self.subTest(document=document):
                self.write('future/empty.yml', document)
                self.assertTrue(all(not entries for entries in self.catalog().values()))

    def test_requirement_declarations_are_validated_in_their_arbitrary_source(self):
        for field, error in (('requirements', 'tradition'), ('requires', 'retired feat fields requires')):
            with self.subTest(field=field):
                self.write('future/benefits.yml', {'section': 'feats', 'entries': [{
                    'name': 'Local qualification', field: [{'text': 'Original eligibility wording.',
                        'casting': {'kind': 'spell', 'traditions': ['unconfigured']}}],
                }]})
                with self.assertRaisesRegex(ValueError, 'future/benefits.yml:.*Local qualification.*' + error):
                    self.catalog()


class SpellSourceLookupTests(FixtureTestCase):
    def test_importers_use_the_selected_catalog_traditions_for_references(self):
        for tradition, group in (('arcane', 'Arcana cantrips'), ('dream', 'Dreamcraft cantrips')):
            with self.subTest(tradition=tradition), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                config = yaml.safe_load((FIXTURE_ROOT / 'data/rules-config.yaml').read_text(encoding='utf-8'))
                for row in config['magicTraditions']:
                    if row['id'] == 'arcane':
                        row['name'] = 'Arcana'
                config['magicTraditions'].append({'id': 'dream', 'name': 'Dreamcraft'})
                config['magicSortOrder'].append('dream')
                (root / 'rules-config.yaml').write_text(yaml.safe_dump(config), encoding='utf-8')
                name = 'minor pyromancy'
                (root / 'spells.yaml').write_text(yaml.safe_dump({'section': 'spells', 'entries': [
                    {'name': name, 'group': tradition, 'lvl': 0, 'types': ['Light']},
                ]}), encoding='utf-8')
                compiled, = next(section for section in compile_data(root) if section['key'] == 'spells')['entries']
                self.assertEqual(compiled['group'], group)

                with self.subTest(importer='workbook'):
                    workbook = {'creatures': {2: {'A': 'Glow spirit'}}, 'spells': {2: {'C': name, 'M': 'Glow spirit'}}}
                    report, unmapped = import_monsters.summon_links(workbook, root)
                    reference, = report['summon_links']
                    self.assertEqual((reference['spell'], reference['group'], unmapped), (name, group, []))
                with self.subTest(importer='chronica'):
                    reference, = CHRONICA.spell_refs('The creature casts fire bolt.', CHRONICA.spell_catalog(root))
                    self.assertEqual((reference['name'], reference['group']), (name, group))

    def test_importers_reference_display_groups_for_bare_spell_traditions(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', root / 'rules-config.yaml')
            (root / 'spells.yaml').write_text(yaml.safe_dump({'section': 'spells', 'entries': [
                {'name': 'Create skeleton', 'group': 'arcane', 'lvl': 1, 'types': ['Necromancy']},
                {'name': 'minor pyromancy', 'group': 'arcane', 'lvl': 0, 'types': ['Fire']},
                {'name': 'Anchor', 'group': 'hex', 'lvl': 0, 'hex_tier': 'greater', 'types': ['Hex 3']},
            ]}), encoding='utf-8')
            self.assertEqual(import_monsters._canonical_spells(root), {
                ('create skeleton', 'arcane spells'): ('Create skeleton', 'Arcane spells'),
                ('minor pyromancy', 'arcane cantrips'): ('minor pyromancy', 'Arcane cantrips'),
                ('anchor', 'greater hexes'): ('Anchor', 'Greater hexes'),
            })
            catalog = CHRONICA.spell_catalog(root)
            reference, = CHRONICA.spell_refs('The creature casts fire bolt.', catalog)
            self.assertEqual((reference['group'], reference['name']), ('Arcane cantrips', 'minor pyromancy'))

    def test_chronica_keeps_scalar_spell_rules_and_resolves_their_references(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', root / 'rules-config.yaml')
            path = root / 'local.yml'
            path.write_text(yaml.safe_dump({'section': 'spells', 'entries': [{
                'name': 'minor pyromancy', 'group': 'Arcane spells', 'details': 'Original printed words.',
            }]}), encoding='utf-8')
            compiled = next(section for section in compile_data(root) if section['key'] == 'spells')['entries'][0]
            self.assertEqual(compiled['details'], 'Original printed words.')
            catalog = CHRONICA.spell_catalog(root)
            references = CHRONICA.spell_refs('The creature casts fire bolt.', catalog)
            self.assertEqual(len(references), 1)
            self.assertEqual((references[0]['name'], references[0]['group'], references[0]['source']),
                             ('minor pyromancy', 'Arcane spells', 'local.yml'))
            self.assertEqual(CHRONICA.current_spell_rule(references[0], catalog), 'Original printed words.')

    def test_chronica_reads_spell_collections_in_monster_named_directories(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / 'monsters'
            path = root / 'monsters/mixed.yml'
            path.parent.mkdir(parents=True)
            path.write_text(yaml.safe_dump([
                {'section': 'monsters', 'entries': [{'name': 'Ignored creature', 'hp': '7'}]},
                {'section': 'spells', 'entries': [{'name': 'Coastal lantern', 'group': 'Mystic cantrips',
                    'details': {'effect': 'Light the shore.'}}]},
            ]), encoding='utf-8')
            shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', root / 'rules-config.yaml')
            (root / 'notes.yaml').write_text('description: An unpublished source note.\n', encoding='utf-8')
            records = CHRONICA.spell_catalog(root)
            self.assertEqual(set(records), {'coastal lantern'})
            record, source = records['coastal lantern']
            self.assertEqual((record['name'], record['group'], record['effect'], source),
                             ('Coastal lantern', 'Mystic cantrips', 'Light the shore.', 'monsters/mixed.yml'))

    def test_both_importers_read_explicit_collections_at_arbitrary_paths(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', root / 'rules-config.yaml')
            path = root / 'strange/cantrips.yml'
            path.parent.mkdir()
            path.write_text(yaml.safe_dump([
                {'section': 'rules', 'entries': [{'name': 'Ignored'}]},
                {'section': 'spells', 'entries': [{'name': 'Local light', 'group': 'Mystic cantrips',
                    'details': {'effect': 'A local, exact rule.'}}]},
            ]), encoding='utf-8')
            self.assertEqual(import_monsters._canonical_spells(root),
                             {('local light', 'mystic cantrips'): ('Local light', 'Mystic cantrips')})
            record, source = CHRONICA.spell_catalog(root)['local light']
            self.assertEqual((record['name'], record['group'], record['effect'], source),
                             ('Local light', 'Mystic cantrips', 'A local, exact rule.', 'strange/cantrips.yml'))

    def test_cantrip_basename_does_not_publish_an_unwrapped_list(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', root / 'rules-config.yaml')
            path = root / 'spells/arcane_cantrips.yaml'
            path.parent.mkdir()
            path.write_text('- name: Unpublished list\n', encoding='utf-8')
            self.assertEqual(import_monsters._canonical_spells(root), {})
            self.assertEqual(CHRONICA.spell_catalog(root), {})


if __name__ == '__main__':
    unittest.main()
