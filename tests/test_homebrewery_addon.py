"""Cross-collection integrity for the Tarta Homebrewery add-on."""
from pathlib import Path
import unittest

from catalog_expectations import (ARCHIVED_ORIGINAL_MONSTER_SOURCES, archived_monster_records,
                                  original_monster_name)
from compiler import compile_data

ROOT = Path(__file__).resolve().parents[1]
REVIEW_CREATURE_IDS = {'homebrewery-resilient-plant', 'homebrewery-geochemical-golem'}
TARTA_CREATURE_OPTION_SOURCES = {'monsters/tarta-elementals-low.yaml', 'monsters/tarta-elementals-high.yaml',
                                 'monsters/tarta-summons.yaml'}


class HomebreweryAddonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = {section['key']: section for section in compile_data(ROOT / 'data')}
        cls.monsters = {e['name']: e for e in cls.catalog['monsters']['entries']}
        cls.by_id = {entry['details']['id']: entry for entry in cls.monsters.values() if 'id' in entry['details']}
        cls.by_original = {(entry['group'], original_monster_name(entry)): entry for entry in cls.monsters.values()}
        cls.archived = list(archived_monster_records(ARCHIVED_ORIGINAL_MONSTER_SOURCES))

    def test_all_printed_creatures_and_completed_templates_are_in_the_compiled_catalog(self):
        for source, original in self.archived:
            with self.subTest(source=source, name=original['name']):
                entry = self.by_original[(original['group'], original['name'])]
                if 'id' in original:
                    self.assertEqual(entry['details']['id'], str(original['id']))
                if source.startswith('monsters/tarta-'):
                    self.assertTrue(entry['details']['original_5e'])
                    self.assertTrue(entry['details']['source_ref'])
                    self.assertEqual(set(entry['details']['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
        for identity, name, source in [
            ('homebrewery-resilient-plant', 'Resilient Plant', 'monsters/plants.yaml'),
            ('homebrewery-geochemical-golem', 'Geochemical Golem', 'monsters/earth-elementals.yaml'),
        ]:
            with self.subTest(monster=identity):
                entry = self.by_id[identity]
                self.assertEqual((entry['source'], entry['group'], entry['name']),
                                 (source, 'Tarta Homebrewery - Summons', name))
                self.assertTrue(entry['details']['original_5e'])
                self.assertTrue(entry['details']['source_ref'])
                self.assertEqual(set(entry['details']['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
        self.assertEqual({name: self.monsters[name]['details']['cr'] for name in ('Stoneform Duplicate', 'Stone illusion duplicate')},
                         {'Stoneform Duplicate': '1', 'Stone illusion duplicate': '0'})

    def test_every_forward_and_reverse_creation_link_resolves(self):
        for section in self.catalog.values():
            for e in section['entries']:
                for reference in (e['details'].get('summons', []) if isinstance(e['details'], dict) else []):
                    self.assertIn(reference['monster'], self.monsters, e['name'])
        for e in self.monsters.values():
            for reference in e['details'].get('summoned_by', []):
                targets = self.catalog[reference['section']]['entries']
                self.assertTrue(any(t['name'] == reference['name'] and t['group'] == reference['group'] for t in targets), (e['name'], reference))

    def test_golem_material_options_match_the_canonical_material_inventory(self):
        golem = self.monsters['Geochemical Golem']['details']
        options = golem['material_options']
        canonical = {e['name'] for e in self.catalog['rules']['entries']
                     if isinstance(e['details'], dict) and 'source_golem_option' in e['details']}
        self.assertEqual({o['name'] for o in options}, canonical)
        self.assertEqual(len({o['name'] for o in options}), len(options))
        for option in options:
            target = next(e for e in self.catalog['rules']['entries'] if e['name'] == option['name'] and e['group'] == option['group'])
            self.assertEqual(option['cost_gp'], target['details']['source_golem_option']['cost_gp'])
            self.assertEqual(option['effect'], target['details']['source_golem_option']['effect'])
        self.assertNotIn('Moissanite', [o['name'] for o in options])
        self.assertEqual(golem['ac'], '16 (natural armor)')
        configuration = next(e for e in self.catalog['rules']['entries'] if e['name'] == 'Geochemical Golem infusion options')['details']
        live_rules = ' '.join(section['body'] for section in configuration['sections'])
        self.assertNotIn('creating spell', live_rules)
        self.assertNotIn("spell's material cost", live_rules)
        self.assertIn('optional construction budget', live_rules)

    def test_no_new_geomorphy_spells_or_player_feature_modules_are_published(self):
        spells = self.catalog['spells']['entries']
        self.assertFalse(any(e['group'] in ['Geomorphy spells', 'Geomancy spells'] for e in spells))
        self.assertFalse(any(e['source'] == 'draft-spells/tarta-homebrewery-summons.yaml' for e in spells))
        self.assertFalse(any(e['source'] == 'draft-reference/tarta-summoning-features.yaml' for e in self.catalog['rules']['entries']))

    def test_creature_option_menu_references_every_standalone_profile(self):
        options = next(e for e in self.catalog['rules']['entries'] if e['name'] == 'Tarta creature options')
        names = {reference['monster'] for reference in options['details']['summons']}
        expected = {self.by_original[(entry['group'], entry['name'])]['name']
                    for source, entry in self.archived if source in TARTA_CREATURE_OPTION_SOURCES}
        expected.update(self.by_id[identity]['name'] for identity in REVIEW_CREATURE_IDS)
        self.assertEqual(names, expected)
        self.assertEqual(options['details']['summon_label'], 'Creature options')
        for name in expected:
            self.assertNotIn('summoned_by', self.monsters[name]['details'])

    def test_duplicate_resources_and_independent_concentration_are_bounded(self):
        duplicate = self.monsters['Stoneform Duplicate']['details']
        text = ' '.join(row['description'] for row in duplicate['traits'])
        self.assertIn('concentration', text)
        self.assertIn('Block points are shared', text)
        self.assertIn('verbal components', duplicate['languages'])
        self.assertIn('movement speeds', duplicate['source_template']['speed'])
        self.assertNotIn('free command', text)

    def test_animated_earth_can_attempt_to_break_control_without_a_command(self):
        earth = self.monsters['Awakened Earth']['details']
        action = next(row for row in earth['actions'] if row['name'] == 'Break control')
        self.assertIn('independently', action['description'])
        self.assertIn('cannot prevent', action['description'])


if __name__ == '__main__':
    unittest.main()
