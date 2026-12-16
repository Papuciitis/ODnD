"""Every supplied creature-template example remains a converted, traceable monster."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT

import unittest

from tests.catalog_expectations import authored_relocated_monsters


EXPECTED = {
    'Adult Red Dragon', 'Rootbound Stalker', 'Sprig Buddy', 'Orc Psycho',
    'The False One', 'Horned Skirmisher', 'Antlered Witness',
    'Many-Limbed Ravager', 'Burdened Herald', 'Adhesive Gripper', 'Glassshell Stinger', 'Memory Devourer',
}


class TemplateMonsterTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.entries = {entry['name']: entry for entry in authored_relocated_monsters(FIXTURE_ROOT / 'data', {'monsters/template.yaml'})}

    def test_all_examples_and_two_distinct_ravager_profiles_are_kept(self):
        self.assertEqual(set(self.entries), EXPECTED)
        self.assertEqual(self.entries['Many-Limbed Ravager']['cr'], '4')
        self.assertEqual(self.entries['Burdened Herald']['cr'], '5')
        self.assertNotEqual(self.entries['Many-Limbed Ravager']['hp'], self.entries['Burdened Herald']['hp'])

    def test_every_creature_has_playable_core_and_original_source(self):
        for name, entry in self.entries.items():
            with self.subTest(name=name):
                for key in ('ac', 'hp', 'speed', 'block', 'actions', 'original_5e', 'source_ref', 'conversion_notes'):
                    self.assertTrue(entry[key], key)
                self.assertEqual(set(entry['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
                self.assertTrue(all(1 <= int(score) <= 30 for score in entry['abilities'].values()))
                self.assertTrue(all(action['name'] and action['description'] for action in entry['actions']))

    def test_missing_red_dragon_rule_uses_matching_existing_monster(self):
        dragon = self.entries['Adult Red Dragon']
        presence = next(action['description'] for action in dragon['actions'] if action['name'] == 'Frightful Presence')
        for expected in ('120 ft.', 'DC 19', 'Afraid', '1 minute', '24 hours'):
            self.assertIn(expected, presence)
        self.assertIn('16771-adult-red-dragon', str(dragon['replacement_sources']))
        self.assertEqual(dragon['block'], '0 / +0 check')

    def test_memory_devourer_has_named_donor_and_explicit_provisional_cr(self):
        entry = self.entries['Memory Devourer']
        self.assertEqual(entry['source_naming']['original_name'], 'Jobafo')
        self.assertEqual(entry['cr'], '7')
        self.assertIn('provisional Vara encounter estimate', str(entry['conversion_notes']))
        self.assertIn('5194867-aboleth', str(entry['replacement_sources']))
        self.assertIn('Dominate Mind', str(entry['actions']))
        self.assertIn('69', entry['original_5e'])

    def test_attack_damage_uses_block_dc_and_strike_semantics(self):
        for name, entry in self.entries.items():
            for action in entry['actions']:
                if action['description'].startswith('Melee attack:'):
                    with self.subTest(name=name, action=action['name']):
                        self.assertIn('Block DC', action['description'])
                        self.assertIn('Unblocked strike:', action['description'])


if __name__ == '__main__':
    unittest.main()
