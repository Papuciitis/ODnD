"""Verify native monster source values survive the generated catalog boundary."""

import json
from pathlib import Path
import tempfile
from textwrap import dedent
import unittest

from odnd.build import json_text
from catalog_expectations import authored_monster_records
from odnd.catalog.compiler import compile_data
from odnd.monsters.monster_source_data import attach_monster_source_records


ROOT = Path(__file__).resolve().parents[1]


def monsters(sections):
    return next(section['entries'] for section in sections if section['key'] == 'monsters')


class MonsterSourceDataTests(unittest.TestCase):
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
        data_dir = ROOT / 'data'
        sections = compile_data(data_dir)
        compiled = monsters(sections)
        authored = list(authored_monster_records(data_dir, {entry['source'] for entry in compiled}))
        expected = {(source, raw['group'].strip(), raw['name'].strip()): raw for source, raw in authored}
        self.assertEqual(len(expected), len(authored))

        attach_monster_source_records(sections, data_dir)

        self.assertEqual(len(compiled), len(expected))
        for entry in compiled:
            identity = (entry['source'], entry['group'], entry['name'])
            with self.subTest(identity=identity):
                self.assertEqual(json.dumps(entry.get('sourceRecord'), sort_keys=True),
                                 json.dumps(expected.pop(identity), sort_keys=True))
        self.assertEqual(expected, {})


if __name__ == '__main__':
    unittest.main()
