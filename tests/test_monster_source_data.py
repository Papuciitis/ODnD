"""Verify native monster source values survive the generated catalog boundary."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, REPO_ROOT

import json
from pathlib import Path
import tempfile
from textwrap import dedent
import unittest
from odnd.build import json_text
from tests.catalog_expectations import authored_monster_records
from odnd.monsters.monster_source_data import attach_monster_source_records


def monsters(sections):
    return next(section['entries'] for section in sections if section['key'] == 'monsters')


class MonsterSourceDataTests(FixtureTestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def write(self, source, text):
        path = self.root / source
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(dedent(text).lstrip(), encoding='utf-8')

    def test_family_seed_preserves_scalars_and_unmodified_authored_statblock(self):
        self.write('monsters/sky_dragons.yml', '''
            section: monsters
            entries:
            - name: Lantern Drake
              group: Drakes
              xp: 18000
              description: It travels beside the Clay Drake.
              original_5e:
                weight: 2.5
                legendary: false
                note: null
                values: [3, '3']
            - name: Glazed Drake
              group: Drakes
              xp: '3000'
              source_naming:
                previous_names: [Clay Drake]
        ''')
        self.write('conditions/unrelated.yaml', '''
            section: conditions
            entries:
            - name: Hard Light
              description: A rule with no statblock.
        ''')
        sections = compile_data(self.root)
        drake, peer = monsters(sections)
        self.assertEqual(drake['details']['xp'], '18000')
        self.assertEqual(drake['details']['description'], 'It travels beside the Glazed Drake.')
        # A file without compiled monsters should never be opened by this pass.
        self.write('conditions/unrelated.yaml', 'not a collection')

        attach_monster_source_records(sections, self.root)

        expected = {
            'name': 'Lantern Drake', 'group': 'Drakes', 'xp': 18000,
            'description': 'It travels beside the Clay Drake.',
            'original_5e': {'weight': 2.5, 'legendary': False, 'note': None, 'values': [3, '3']},
        }
        self.assertEqual(json.dumps(drake.get('sourceRecord'), sort_keys=True),
                         json.dumps(expected, sort_keys=True))
        self.assertEqual(peer['sourceRecord']['xp'], '3000')
        self.assertEqual(peer['sourceRecord']['source_naming'], {'previous_names': ['Clay Drake']})
        self.assertEqual(drake['details']['xp'], '18000')
        self.assertEqual(drake['details']['description'], 'It travels beside the Glazed Drake.')

    def test_unquoted_provenance_timestamps_reach_catalog_json_as_authored_text(self):
        self.write('monsters/stonebirds.yaml', '''
            section: monsters
            entries:
            - name: Shale Finch
              group: Stonebirds
              original_5e:
                recorded: 2026-12-02
                retrieved: 2026-12-02t13:04:05.00120+02:00
        ''')
        sections = compile_data(self.root)
        attach_monster_source_records(sections, self.root)

        try:
            payload = json_text(sections)
        except TypeError as exc:
            self.fail(f'Provenance timestamps must be representable in catalog JSON: {exc}')

        record = monsters(json.loads(payload))[0]['sourceRecord']
        self.assertEqual(record['original_5e'], {
            'recorded': '2026-12-02',
            'retrieved': '2026-12-02t13:04:05.00120+02:00',
        })

    def test_explicit_and_flat_nonspell_summons_supply_typed_seeds(self):
        self.write('rules/material-creatures.yml', '''
            - section: monsters
              entries:
              - name: Old Marble
                xp: 10
            - section: rules
              entries:
              - name: Borrow a Figurine
                details:
                  summons:
                  - monster: Old Marble
                  - monster:
                      name: Bronze Figurine
                      details:
                        material: {cost: 90, refundable: true}
              - name: Lead a Figurine
                summons:
                - monster:
                    name: Glass Figurine
                    group: Trained figurines
                    hp: 43
        ''')
        sections = compile_data(self.root)

        attach_monster_source_records(sections, self.root)

        self.assertEqual([entry.get('sourceRecord') for entry in monsters(sections)], [
            {'name': 'Old Marble', 'group': '', 'xp': 10},
            {'name': 'Bronze Figurine', 'group': 'Summoned creatures',
             'material': {'cost': 90, 'refundable': True}},
            {'name': 'Glass Figurine', 'group': 'Trained figurines', 'hp': 43},
        ])

    def test_source_mismatch_fails_with_the_owning_path(self):
        source = 'monsters/stonebirds.yaml'
        original = dedent('''
            section: monsters
            entries:
            - name: Shale Finch
              group: Stonebirds
              hp: 7
        ''').lstrip()
        self.write(source, original)
        sections = compile_data(self.root)

        for contents, problem in ((original.replace('Shale Finch', 'Flint Finch'), 'missing'),
                                  (original + '- name: Shale Finch\n  group: Stonebirds\n', 'ambiguous')):
            with self.subTest(problem=problem):
                self.write(source, contents)
                with self.assertRaisesRegex(ValueError, rf'{source}: .*{problem}.*Shale Finch'):
                    attach_monster_source_records(sections, self.root)

    def test_all_current_monster_seeds_match_their_typed_source(self):
        from odnd.catalog.compiler import compile_data as compile_live_data
        data_dir = REPO_ROOT / 'data'
        sections = compile_live_data(data_dir)
        self.assert_source_records(data_dir, sections)

    def assert_source_records(self, data_dir, sections):
        compiled = monsters(sections)
        authored = list(authored_monster_records(data_dir, {entry['source'] for entry in compiled}))
        expected = {(source, raw['group'].strip(), raw['name'].strip()): raw for source, raw in authored}
        self.assertEqual(len(expected), len(authored))

        attach_monster_source_records(sections, data_dir)

        self.assertEqual(len(compiled), len(expected))
        for entry in compiled:
            owner = entry.get('monster_target', entry)
            identity = (owner['source'], owner['group'], owner['name'])
            with self.subTest(identity=identity):
                self.assertIn(identity, expected, 'The live seed check must accept supported source identities')
                record = expected.pop(identity)
                if 'monster_target' in entry:
                    self.assertNotIn('sourceRecord', entry, 'A replacement has no editable seed in its target source')
                    self.assertEqual((record['group'].strip(), record['name'].strip()),
                                     (owner['group'], owner['name']))
                else:
                    self.assertEqual(json.dumps(entry.get('sourceRecord'), sort_keys=True),
                                     json.dumps(record, sort_keys=True))
        self.assertEqual(expected, {})

    def test_live_seed_check_accepts_overrides_and_keeps_regular_and_inline_typed_records(self):
        self.write('couriers.yaml', '''
            section: monsters
            entries:
            - name: Original courier
              group: Couriers
              hp: 7
            - name: Courier peer
              hp: '9'
              original_5e:
                reviewed: false
                number: 2
                recorded: 2026-12-02
                retrieved: 2026-12-02t13:04:05.00120+02:00
        ''')
        self.write('courier-rules.yaml', '''
            section: rules
            entries:
            - name: Borrow a courier
              details:
                summons:
                - monster:
                    name: Borrowed courier
                    details: {hp: 5, material: {refundable: true}}
        ''')
        self.write('overrides.yaml', '''
            section: monsters
            entries: []
            monster_overrides:
            - target: {source: couriers.yaml, group: Couriers, name: Original courier}
              entry: {name: Winter courier, group: Winter couriers, hp: 17}
        ''')
        sections = compile_data(self.root)
        original = dict((raw['name'], raw) for _, raw in authored_monster_records(self.root))
        self.assertEqual(original['Courier peer']['original_5e']['recorded'], '2026-12-02')
        self.assertEqual(original['Courier peer']['original_5e']['retrieved'], '2026-12-02t13:04:05.00120+02:00')
        self.assert_source_records(self.root, sections)
        by_name = {entry['name']: entry for entry in monsters(sections)}
        self.assertNotIn('sourceRecord', by_name['Winter courier'])
        self.assertEqual(by_name['Courier peer']['sourceRecord'], {
            'name': 'Courier peer', 'group': '', 'hp': '9',
            'original_5e': {'reviewed': False, 'number': 2, 'recorded': '2026-12-02',
                            'retrieved': '2026-12-02t13:04:05.00120+02:00'}})
        self.assertEqual(by_name['Borrowed courier']['sourceRecord'], {
            'name': 'Borrowed courier', 'group': 'Summoned creatures',
            'hp': 5, 'material': {'refundable': True}})
        self.assertEqual(original['Original courier'], {'name': 'Original courier', 'group': 'Couriers', 'hp': 7})


if __name__ == '__main__':
    unittest.main()
