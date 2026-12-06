"""Complete encounter profiles keep their original spell-facing statistics."""
from fractions import Fraction
from pathlib import Path
import json
import re
import unittest

from odnd.catalog.compiler import compile_data

ROOT = Path(__file__).resolve().parents[1]
CREATORS = {
    'Animated item': 'Animate item',
    'Siege golem': 'Siege golem',
    'Minor wisp': 'Conjure minor wisp',
    'Greater elemental': 'Summon greater elemental',
    'Poisoned spiderling': 'Spawn spiderlings',
    'Servant wisp': 'Meld to the void',
    'Lesser skeleton': 'Lesser skeleton',
    'Necrofungus undead': 'Necrofungus',
    'Shadow apparition': 'Shadow apparition',
    'Dark spirit': 'Rile dark spirits',
    'Bound wraith': 'Bind wraith',
}


class CompletedSpellCreatureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = {section['key']: section for section in compile_data(ROOT / 'data')}
        cls.monsters = {entry['name']: entry for entry in cls.catalog['monsters']['entries']}
        cls.spells = {entry['name']: entry for entry in cls.catalog['spells']['entries']}

    def test_requested_profiles_have_usable_encounter_metadata_and_actions(self):
        for name in CREATORS:
            with self.subTest(creature=name):
                details = self.monsters[name]['details']
                self.assertTrue(details.get('size'), name)
                self.assertTrue(details.get('type'), name)
                self.assertGreaterEqual(Fraction(details['cr']), 0)
                self.assertEqual(set(details['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
                self.assertTrue(all(re.fullmatch(r'[1-9]\d*', str(score)) for score in details['abilities'].values()))
                self.assertEqual(details['ability_score_status'], 'reconstructed')
                self.assertTrue(details.get('actions'))
                self.assertTrue(all(action.get('name') and action.get('description') for action in details['actions']))
                self.assertRegex(json.dumps(details.get('notes', '')), re.compile('provisional', re.I))

    def test_printed_history_is_preserved_without_repeating_the_active_statblock(self):
        for name in CREATORS:
            with self.subTest(creature=name):
                details = self.monsters[name]['details']
                printed = details['source_original']['statistics']
                self.assertTrue(printed)
                for trait in details.get('traits', []):
                    self.assertNotIn(printed, trait.get('description', ''), name)
                    self.assertNotEqual(trait['name'], 'Standalone reference', name)

    def test_each_creating_spell_resolves_the_same_current_canonical_creature(self):
        for name, spell in CREATORS.items():
            with self.subTest(creature=name, spell=spell):
                target = self.monsters[name]
                links = self.spells[spell]['details']['summons']
                self.assertTrue(any(link['entryId'] == target['entryId'] and link['monster'] == name
                                    for link in links))

    def test_caster_dependent_fields_remain_available_to_existing_spell_consumers(self):
        expected = {
            'Lesser skeleton': {'hp': '1d8 + casting bonus'},
            'Necrofungus undead': {'hp': '6d10 + casting attribute bonus * 3',
                                  'skills': 'casting bonus to perception and investigation'},
            'Shadow apparition': {'hp': '6d10 + casting bonus'},
            'Dark spirit': {'hp': '3d8 + casting attribute bonus * 3',
                            'skills': 'casting bonus to stealth and intimidation'},
            'Bound wraith': {'hp': '5d12 + casting attribute total'},
            'Greater elemental': {'hp': '6d10 + casting attribute total'},
            'Siege golem': {'ac': 'casters AC - 5',
                           'block': '8 block; block bonus arcana bonus +1'},
        }
        for name, fields in expected.items():
            for field, value in fields.items():
                with self.subTest(creature=name, field=field):
                    self.assertEqual(self.monsters[name]['details'][field], value)

        # HP uses "casting attribute bonus" while damage/skills say "casting bonus".
        # Both standalone inputs must be stated without defining those source terms as equal.
        for name in ('Dark spirit', 'Necrofungus undead'):
            with self.subTest(reference_inputs=name):
                notes = self.monsters[name]['details']['notes']
                self.assertIn('casting bonus +3', notes)
                self.assertIn('casting attribute bonus +3', notes)


if __name__ == '__main__':
    unittest.main()
