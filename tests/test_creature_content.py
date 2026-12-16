"""Complete default creatures and safe cross-creature naming."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
from copy import deepcopy
from collections import Counter
from pathlib import Path
import re
import tempfile
import unittest


from tests.catalog_expectations import authored_monster_inventory, compiled_monster_inventory
from odnd.monsters.monster_names import apply_monster_reference_names


class CatalogInventoryTests(FixtureTestCase):
    def test_nonspell_owned_statblocks_count_as_authored_creatures(self):
        with tempfile.TemporaryDirectory() as directory:
            data = Path(directory)
            (data / 'spells.yaml').write_text(
                'section: rules\nentries:\n- name: Summon\n  summons:\n  - monster:\n      name: Servant\n      group: Spell servants\n      hp: 10\n', encoding='utf-8')
            self.assertEqual(authored_monster_inventory(data),
                             Counter({('spells.yaml', 'Spell servants', 'Servant'): 1}))

    def test_new_source_files_and_renamed_profiles_need_no_catalog_total(self):
        with tempfile.TemporaryDirectory() as directory:
            data = Path(directory)
            (data / 'creatures').mkdir()
            (data / 'creatures/new.yaml').write_text(
                'section: monsters\nentries:\n- name: Original\n  group: Example\n', encoding='utf-8')
            (data / 'rules.yaml').write_text(
                'section: rules\nentries:\n- name: Not a monster\n', encoding='utf-8')
            identity = ('creatures/new.yaml', 'Example', 'Original')
            self.assertEqual(authored_monster_inventory(data), Counter({identity: 1}))
            renamed = {'name': 'Renamed', 'group': 'New group', 'source': 'creatures/new.yaml',
                       'monster_target': dict(zip(('source', 'group', 'name'), identity))}
            self.assertEqual(compiled_monster_inventory([renamed]), authored_monster_inventory(data))


class CreatureContentTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = {s['key']: s for s in compile_data()}
        cls.monsters = {e['name']: e['details'] for e in cls.catalog['monsters']['entries']}

    def test_declared_challenges_are_numeric_and_templates_have_usable_defaults(self):
        self.assertEqual(compiled_monster_inventory(self.catalog['monsters']['entries']),
                         authored_monster_inventory(FIXTURE_ROOT / 'data'))
        spells = {entry['name']: entry for entry in self.catalog['spells']['entries']}
        for monster in self.catalog['monsters']['entries']:
            name, details = monster['name'], monster['details']
            with self.subTest(monster=name):
                if 'cr' in details:
                    self.assertRegex(details['cr'], r'^\d+(?:/\d+)?$', name)
                else:
                    # A partial printed spell profile must not acquire an invented CR.
                    original = details['source_original']
                    self.assertTrue(original['statistics'].strip())
                    spell = spells[original['spell']]
                    self.assertIn(monster['entryId'],
                                  [link['entryId'] for link in spell['details']['summons']])
        self.assertEqual(self.monsters['Infernal Portal']['cr'], '12')
        self.assertEqual(self.monsters['Stoneform Duplicate']['cr'], '1')
        self.assertEqual(self.monsters['Stone illusion duplicate']['cr'], '0')
        for name in ('Stoneform Duplicate', 'Stone illusion duplicate'):
            d = self.monsters[name]
            self.assertTrue(all(str(s).isdigit() for s in d['abilities'].values()))
            self.assertTrue(str(d['ac']).isdigit())
            self.assertTrue(str(d['hp']).isdigit())
            self.assertIn('source_template', d)
            self.assertTrue(any(r['name'] == 'Template setup' for r in d['traits']))

    def test_armored_burrowing_beast_retains_provided_statistics_and_current_block(self):
        d = self.monsters['Burrow Hound Juggernaut']
        self.assertEqual((d['cr'], d['hp'], d['ac'], d['block']), ('6', '85', '19', '3 / +11 check'))
        self.assertEqual([int(d['abilities'][k]) for k in ('str','dex','con','int','wis','cha')], [26,14,20,2,10,2])
        self.assertEqual(d['speed'], '30 ft., burrow 10 ft., swim 10 ft.')
        self.assertIn('solid rock', str(d['traits']))
        self.assertIn('10 ft. in diameter', str(d['traits']))
        self.assertIn('Block DC 19', str(d['actions']))
        self.assertIn('18 temporary HP', str(d['bonus_actions']))
        self.assertIn('6 rounds', str(d['bonus_actions']))
        self.assertEqual(d['original_5e']['ac'], '20; touch 11, flat-footed 18 (+4 armor, +2 DEX, +5 natural, -1 size)')

    def test_current_creature_links_resolve_to_independent_profiles(self):
        for section in self.catalog.values():
            for e in section['entries']:
                details = e['details']
                if not isinstance(details, dict):
                    continue
                for ref in details.get('summons', []):
                    self.assertIn(ref['monster'], self.monsters, e['name'])

    def test_reference_categories_use_neutral_profile_descriptions(self):
        allowed = ('legacy d20', 'level-based d20', 'six-score', 'eight-attribute')
        imported = [d for d in self.monsters.values() if 'source_system' in d]
        self.assertTrue(imported)
        for details in imported:
            self.assertTrue(details['source_system'].lower().startswith(allowed), details['source_system'])


class CreatureReferenceNameTests(FixtureTestCase):
    def test_plain_rule_values_and_shared_spell_names_are_preserved(self):
        sections = {
            'monsters': {'entries': [
                {'name': 'Lightning Mote', 'details': {'source_naming': {'original_name': 'Spark'}, 'actions': []}},
                {'name': 'Caster', 'details': {'actions': [{'name': 'Spark', 'description': 'Casts Spark using its current spell rules.'}]}}
            ]},
            'spells': {'entries': [{'name': 'Spark', 'details': {'effect': 'Original player spell.'}}]},
            'rules': {'entries': [{'name': 'Plain rule', 'details': 'Unstructured rule text.'},
                                   {'name': 'Creature options', 'details': {'summons': [{'monster': 'Spark', 'label': 'Spark'}]}}]}
        }
        before = deepcopy(sections)
        apply_monster_reference_names(sections)
        self.assertEqual(sections['spells'], before['spells'])
        self.assertEqual(sections['monsters']['entries'][1], before['monsters']['entries'][1])
        self.assertEqual(sections['rules']['entries'][0], before['rules']['entries'][0])
        self.assertEqual(sections['rules']['entries'][1]['details']['summons'],
                         [{'monster': 'Lightning Mote', 'label': 'Lightning Mote'}])


if __name__ == '__main__':
    unittest.main()
