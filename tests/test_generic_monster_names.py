"""Generic encounter names retain all creatures, source identities and mechanics."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import re
import unittest

import yaml

from tests.catalog_expectations import MONSTER_REFERENCE, authored_monster_inventory, compiled_monster_inventory
from odnd.catalog.compiler import RulesLoader

PROVENANCE = re.compile(r'^(?:original_|source_|conversion_|replacement_sources$|fallback_reference$|ability_score_sources$)')
ACTION_FIELDS = ('traits', 'actions', 'bonus_actions', 'reactions', 'legendary_actions', 'mythic_actions', 'lair_actions', 'regional_effects')


def numbers(value):
    if isinstance(value, dict):
        return {key: numbers(item) for key, item in value.items()}
    if isinstance(value, list):
        return [numbers(item) for item in value]
    return re.findall(r'[+-]?\d+(?:\.\d+)?', str(value))


class GenericMonsterNameTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = {section['key']: section for section in compile_data()}
        cls.monsters = {entry['name']: entry for entry in cls.catalog['monsters']['entries']}
        cls.records = json.loads((MONSTER_REFERENCE / 'source/generic-name-index.json').read_text(encoding='utf-8'))['records']

    def original(self, record):
        document = yaml.load((MONSTER_REFERENCE / 'collections' / record['source']).read_text(encoding='utf-8'),
                             Loader=RulesLoader)
        return next(entry for entry in document['entries'] if entry['name'] == record['from'])

    def test_reviewed_generic_titles_replace_records_without_removing_any_monster(self):
        entries = self.catalog['monsters']['entries']
        self.assertEqual(compiled_monster_inventory(entries), authored_monster_inventory(FIXTURE_ROOT / 'data'))
        self.assertEqual(len(self.monsters), len(entries), 'Public monster names must remain unique.')
        self.assertEqual(len({(r['source'], r['group'], r['from']) for r in self.records}), len(self.records))
        self.assertEqual(len({r['to'] for r in self.records}), len(self.records))
        self.assertFalse(any(re.search(r'\b(?:male|female)\b', name, re.I) for name in self.monsters))
        for record in self.records:
            self.assertIn(record['to'], self.monsters)
            self.assertNotIn(record['from'], self.monsters)
        self.assertIn('Gray Orc', self.monsters)
        self.assertIn('Gray Orc Raider', self.monsters)
        self.assertIn('Orc-Ogre Brute', self.monsters)
        self.assertIn('Orc-Ogre Club Brute', self.monsters)

    def test_derived_identities_original_names_and_themes_survive_canonicalization(self):
        for record in self.records:
            entry = self.monsters[record['to']]
            self.assertNotEqual(entry['source'], record['source'])
            self.assertTrue(entry['source'].startswith('monsters/'))
            self.assertEqual(entry['group'], record['group'])
            self.assertRegex(entry['details']['id'], r'^mon-[a-f0-9]{20}$')
            self.assertTrue(entry['monsterSource']['reference'])
            self.assertNotIn('monster_target', entry)
            self.assertEqual(entry['details']['source_naming']['original_name'], record['from'])
            self.assertTrue(entry['details']['encounter_theme'])

    def test_combat_values_equipment_and_current_spell_links_are_exactly_preserved(self):
        for record in self.records:
            source = self.original(record)
            details = self.monsters[record['to']]['details']
            with self.subTest(monster=record['to']):
                for key in ('ac', 'hp', 'speed', 'block', 'abilities', 'size', 'type', 'alignment', 'cr', 'xp',
                            'saving_throws', 'skills', 'senses', 'languages', 'proficiency_bonus', 'equipment',
                            'damage_resistances', 'damage_immunities', 'damage_vulnerabilities', 'condition_immunities',
                            'spell_references', 'spell_slots', 'spell_attack', 'spell_save_dc', 'casting_ability'):
                    self.assertEqual(details.get(key), source.get(key), key)
                for key in ACTION_FIELDS:
                    self.assertEqual(numbers(details.get(key, [])), numbers(source.get(key, [])), key)
                for key in source:
                    if PROVENANCE.match(key):
                        if key == 'conversion_notes':
                            self.assertEqual(details[key][:-1], source[key])
                        elif key == 'replacement_sources' and record['to'] == 'Camelfolk Pyromancer':
                            self.assertEqual(details[key], [
                                'data/classes/sorcerer/base.yaml / Metamagic' if donor == 'data/draft-classes/sorcerer.yaml / Metamagic' else donor
                                for donor in source[key]])
                        else:
                            self.assertEqual(details[key], source[key], key)

    def test_personal_names_and_gendered_pronouns_are_absent_from_playable_rules(self):
        banned = re.compile(r'\b(?:Dragazhar|Miratrin|Strongwalker|Papaya|Drion|Goldenseeker|Chandruuv|Raguch|Aurumathar|male|female|she|he|her|hers|him|his|herself|himself)\b', re.I)
        for record in self.records:
            details = self.monsters[record['to']]['details']
            active = {key: value for key, value in details.items() if key != 'id' and not PROVENANCE.match(key)}
            self.assertIsNone(banned.search(json.dumps(active)), record['to'])
        priest = self.monsters['Elephantfolk Warhammer Priest']['details']
        self.assertTrue(any(trait['name'] == 'Channel Divinity: Battle Blessing (1x)' for trait in priest['traits']))
        dragon = self.monsters['Aetherium Alloy Dragon Sovereign']['details']
        self.assertEqual(dragon['size'], 'Colossal')
        self.assertEqual(dragon['cr'], '33')


if __name__ == '__main__':
    unittest.main()
