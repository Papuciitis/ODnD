"""Integrity of the approved source batch, rather than a whole-catalog count."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT
import json
import re
import unittest

import yaml


class ElvenCreatureBatchTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest = json.loads((FIXTURE_ROOT / 'reference/monsters/source/elven-batch-2026-12-03.json').read_text(encoding='utf-8'))
        cls.roster = cls.manifest['creatures']
        cls.catalog = {}
        for path in (FIXTURE_ROOT / 'data/monsters').glob('*.yaml'):
            document = yaml.safe_load(path.read_text(encoding='utf-8-sig'))
            for collection in document if isinstance(document, list) else [document]:
                if isinstance(collection, dict) and collection.get('section') == 'monsters':
                    for entry in collection.get('entries', []):
                        cls.catalog.setdefault(entry['name'], []).append((path.stem, entry))
        archive = json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))
        cls.evidence = {record['reference']: record for record in archive['entries']}

    def profile(self, name):
        found = self.catalog.get(name, [])
        self.assertEqual(len(found), 1, f'{name}: expected one canonical profile')
        return found[0][1]

    def test_roster_covers_approved_sources_and_all_supporting_profiles(self):
        # 67 is the user's explicit batch requirement, not a frozen global inventory.
        self.assertEqual(len(self.roster), 67)
        self.assertEqual(len({row['name'] for row in self.roster}), 67)
        self.assertEqual(sum(row['supporting'] for row in self.roster), 3)
        keys = {key for row in self.roster for key in row['sources']}
        self.assertEqual(len({key for key in keys if key.startswith('T:')}), 25)
        self.assertEqual(len({key for key in keys if key.startswith('N:')}), 3)
        self.assertEqual({key.split(':')[1] for key in keys if key.startswith('image:') and key.split(':')[1].isdigit()}, {str(n) for n in range(1, 36)})
        self.assertIn('image:15-replacement', keys)
        for row in self.roster:
            entry = self.profile(row['name'])
            self.assertEqual(self.catalog[row['name']][0][0], row['family'])
            self.assertEqual(entry['reference'], row['reference'])
            self.assertIn(row['reference'], self.evidence)
            self.assertEqual(self.evidence[row['reference']]['source_completion']['batch'], self.manifest['batch'])

    def test_profiles_have_complete_playable_statistics_and_honest_evidence(self):
        for row in self.roster:
            with self.subTest(creature=row['name']):
                entry = self.profile(row['name'])
                for key in ['description', 'meta', 'size', 'type', 'alignment', 'cr', 'ac', 'hp', 'speed', 'block', 'proficiency_bonus', 'senses', 'languages', 'actions', 'block_rules']:
                    self.assertTrue(entry.get(key), key)
                self.assertEqual(set(entry['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
                self.assertTrue(all(re.fullmatch(r'\d+', str(score)) for score in entry['abilities'].values()))
                evidence = self.evidence[row['reference']]
                self.assertTrue(evidence.get('conversion_notes'))
                self.assertTrue(evidence.get('source_ability_scores'))
                self.assertTrue(evidence.get('source_ref'))
                self.assertIsInstance(evidence['source_ref'], str)

    def test_ordinary_elves_use_one_setting_trait_and_tracing(self):
        elves = [row for row in self.roster if row['kind'] == 'elf']
        self.assertEqual(len(elves), 46)
        for row in elves:
            with self.subTest(creature=row['name']):
                entry = self.profile(row['name'])
                self.assertIn('humanoid', entry['type'].lower())
                self.assertIn('fae', entry['type'].lower())
                selected = [trait for trait in entry.get('traits', []) if trait['name'].startswith('Elven trait:')]
                self.assertEqual([trait['name'] for trait in selected], ['Elven trait: ' + row['ancestry_trait']])
                self.assertIn('Tracing', str(entry['traits']))
                self.assertIn('long rest', str(entry['traits']))
                self.assertFalse(any(trait['name'].lower() in {'fey ancestry', 'trance', 'keen senses'} for trait in entry.get('traits', [])))
                if row['ancestry_trait'] == 'Heavy soul':
                    self.assertIn('1d6', selected[0]['description'])
                if row['ancestry_trait'] == 'Shadow-lineage':
                    self.assertIn('160', entry['senses'])

    def test_constructs_and_half_elves_do_not_inherit_full_elf_ancestry(self):
        for name in ['Scrapwork Elf', 'Bronze Elf Artisan', 'Half-Elf Vigilant Monk']:
            entry = self.profile(name)
            self.assertNotIn('fae', entry['type'].lower())
            self.assertFalse(any(trait['name'].startswith('Elven trait:') or 'Tracing' in trait['name'] for trait in entry.get('traits', [])))
        monk = self.profile('Half-Elf Vigilant Monk')
        text = str(monk['traits'])
        for die in ['d3', 'd4', 'd6']:
            self.assertIn(die, text)

    def test_blade_dancer_keeps_the_readable_source_and_severance(self):
        entry = self.profile('Elven Severed Blade Dancer')
        self.assertEqual([int(entry['abilities'][key]) for key in ['str', 'dex', 'con', 'int', 'wis', 'cha']], [12, 18, 12, 18, 16, 11])
        self.assertTrue(str(entry['hp']).startswith('71'))
        trait = next(trait for trait in entry['traits'] if trait['name'] == 'Weave Severance')
        self.assertIn('cannot cast spells', trait['description'].lower())
        self.assertIn('attun', trait['description'].lower())
        self.assertFalse(entry.get('spell_references'))

    def test_supplied_arrays_and_hp_survive_the_conversion(self):
        # Independent transcription of the user's images, rather than generated expectations.
        supplied = {
            'Shadow-Line Elf Infiltrator': ([8, 17, 14, 12, 14, 10], None),
            'Elven Evoker': ([8, 14, 14, 17, 12, 10], None),
            'Woodshaper Elf Militia': ([18, 15, 12, 10, 13, 10], None),
            'Scrapwork Elf': ([10, 18, 12, 11, 13, 12], 5),
            'Elven Spellblade Master': ([10, 16, 16, 20, 16, 12], 120),
            'Elven Arcane Archer': ([10, 17, 12, 14, 14, 12], 55),
            'Elven Chamberlain': ([10, 14, 10, 13, 16, 12], 45),
            'Aether-Warped Elf Elder': ([34, 6, 30, 18, 20, 30], 303),
            'Ember Elf Warden': ([13, 17, 10, 10, 9, 10], 8),
            'Woodland Elf Nurturer': ([14, 16, 16, 16, 15, 12], 97),
            'Stormcrowned Sky Titan': ([22, 30, 24, 16, 20, 26], 700),
            'Pale Elf Bloodfeeder': ([17, 13, 14, 12, 10, 8], 97),
            'Thornback Land Titan': ([25, 9, 22, 5, 16, 11], 247),
            'Elven Grove Sage': ([9, 14, 10, 13, 17, 12], 40),
            'Woodland Elf Thornfletcher': ([17, 19, 16, 13, 16, 12], 120),
            'Woodland Elf Owlbound': ([18, 19, 16, 13, 16, 12], 120),
            'Sun Elf Outrider': ([10, 16, 14, 14, 13, 15], 23),
            'Sun Elf Loremaster': ([12, 17, 16, 18, 14, 14], 169),
            'Orc Butcher': ([20, 10, 20, 7, 15, 10], 171),
            'Goblin Tyrant': ([17, 14, 15, 12, 9, 14], 78),
            'Graveyard Golem': ([23, 8, 18, 6, 11, 5], 167),
            'Storm Ginasi Druid': ([10, 18, 14, 12, 18, 11], 65),
            'Blue Elf Spellcatcher': ([10, 16, 18, 14, 12, 20], 120),
            'Storm Elemental': ([18, 21, 17, 9, 10, 13], 152),
            'Emberhorn Satyr': ([16, 15, 14, 12, 13, 15], 78),
            'Gloamknife Satyr': ([12, 17, 13, 11, 13, 14], 55),
            'Celestial Storm Dragon': ([20, 14, 22, 16, 18, 20], 287),
            'Elder Grove Shepherd': ([26, 6, 23, 15, 23, 14], 264),
            'Spellward Grove Sentinel': ([26, 10, 18, 2, 15, 11], 136),
            'Horror Hare': ([14, 18, 13, 4, 13, 6], 45),
        }
        for name, (scores, hp) in supplied.items():
            with self.subTest(creature=name):
                entry = self.profile(name)
                self.assertEqual([int(entry['abilities'][key]) for key in ['str', 'dex', 'con', 'int', 'wis', 'cha']], scores)
                if hp is not None:
                    # Fire, outrider and loremaster include the mandatory +4 Sun-blooded HP.
                    self.assertEqual(int(re.match(r'\d+', str(entry['hp']))[0]), hp)

    def test_support_creatures_are_referenced_and_no_source_condition_names_leak(self):
        links = {
            'Woodland Elf Nurturer': 'Thornbound Sapling',
            'Woodland Elf Owlbound': 'Giant Riding Owl',
            'Elven Grove Sage': 'Giant Riding Owl',
            'Elder Grove Shepherd': 'Awakened Grove Tree',
            'Sun Elf Loremaster': 'Sun Elf Outrider',
        }
        for owner, target in links.items():
            self.profile(target)
            self.assertIn(target, str(self.profile(owner)))
        for row in self.roster:
            entry = self.profile(row['name'])
            rules = ' '.join(str(entry.get(key, '')) for key in ['actions', 'bonus_actions', 'reactions', 'legendary_actions', 'damage_resistances', 'damage_immunities', 'condition_immunities'])
            self.assertNotRegex(rules.lower(), r'\b(thunder|frightened|restrained|exhaustion)\b', row['name'])


if __name__ == '__main__':
    unittest.main()
