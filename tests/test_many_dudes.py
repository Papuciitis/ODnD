"""The dwarf builder's editable definition must publish with valid catalog links."""

from pathlib import Path
import unittest

import yaml

from compiler import RulesLoader, compile_data


ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'creature-builders/dwarves.yaml'


class ManyDudesDefinitionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = {section['key']: section for section in compile_data(ROOT / 'data')}

    def definition(self):
        entries = [entry for entry in self.sections['rules']['entries'] if entry['source'] == SOURCE]
        self.assertEqual(len(entries), 1, 'The dwarf builder needs one owning rules entry in ' + SOURCE)
        return entries[0]['details']['builder']

    def test_editable_builder_publishes_as_one_rules_entry(self):
        definition = self.definition()
        source = yaml.load((ROOT / 'data' / SOURCE).read_text(encoding='utf-8'), Loader=RulesLoader)
        self.assertEqual(source['section'], 'rules')
        self.assertEqual(len(source['entries']), 1)
        owner = source['entries'][0]
        self.assertEqual(definition, owner.get('details', owner)['builder'])
        self.assertEqual(definition['race'], 'Dwarf')
        self.assertEqual(int(definition['ability_boosts']['amount']), 2)
        self.assertEqual(int(definition['ability_boosts']['maximum']), 20)
        for field in ('tiers', 'roles', 'ancestry', 'features', 'examples'):
            with self.subTest(field=field):
                self.assertIsInstance(definition[field], list)
                self.assertTrue(definition[field])
                self.assertTrue(all(isinstance(option, dict) for option in definition[field]),
                                'Builder choices must remain editable YAML records, not encoded JSON.')
        self.assertIsInstance(definition['equipment'], dict)

    def test_named_catalog_references_resolve_to_current_rules(self):
        definition = self.definition()
        items = {entry['name'] for entry in self.sections['items']['entries']}
        spells = {entry['name'] for entry in self.sections['spells']['entries']}
        races = {entry['name']: entry for entry in self.sections['races']['entries']}
        self.assertIn(definition['race'], races)
        dwarf = races[definition['race']]['details']
        ancestry = {name for trait in dwarf['traits'] for option in trait.get('minitrait_list', [])
                    for name in option}
        for option in definition['ancestry']:
            with self.subTest(ancestry=option['name']):
                self.assertIn(option['name'], ancestry)
        for category, virtual in (('weapons', {'None'}), ('armors', {'Unarmored'}), ('shields', {'None'})):
            for option in definition['equipment'][category]:
                with self.subTest(category=category, item=option['name']):
                    self.assertIn(option['name'], items | virtual)
        referenced_spells = [option['name'] for option in definition['spells']]
        referenced_spells.append(definition['burst']['spell'])
        referenced_spells.extend(option['spell'] for option in definition['features'] if option.get('spell'))
        for name in referenced_spells:
            with self.subTest(spell=name):
                self.assertIn(name, spells)
        monsters = {entry['name'] for entry in self.sections['monsters']['entries']}
        for premade in definition['premades']:
            with self.subTest(premade=premade['name']):
                self.assertIn(premade['name'], monsters)
        profiles = {entry['name']: entry for entry in self.sections['monsters']['entries']}
        for feature in definition['features']:
            if feature.get('kind') == 'trait':
                self.assertIn(feature['sourceCreature'], profiles)
                donor = profiles[feature['sourceCreature']]['details']
                self.assertIn(feature['sourceTrait'], {trait['name'] for trait in donor['traits']})

    def test_equipment_restrictions_and_example_recipes_are_consistent(self):
        definition = self.definition()
        tiers = {option['id']: option for option in definition['tiers']}
        roles = {option['id']: option for option in definition['roles']}
        ancestry = {option['id'] for option in definition['ancestry']}
        features = {option['id']: option for option in definition['features']}
        spells = {option['name'] for option in definition['spells']}
        self.assertEqual(int(definition['ancestry_count']), 2)
        self.assertEqual(len(definition['default_ancestry']), 2)
        self.assertEqual(len(set(definition['default_ancestry'])), 2)
        self.assertTrue(set(definition['default_ancestry']) <= ancestry)
        for category, choices in (('tiers', definition['tiers']), ('roles', definition['roles']),
                                  ('ancestry', definition['ancestry']), ('features', definition['features'])):
            with self.subTest(category=category):
                self.assertEqual(len({option['id'] for option in choices}), len(choices), 'Duplicate option IDs')
        for tier in tiers.values():
            with self.subTest(tier=tier['name']):
                self.assertNotIn('abilityIncrease', tier)
                self.assertNotIn('hitDice', tier)
                for field in ('featureLimit', 'boostSlots'):
                    self.assertGreaterEqual(int(tier[field]), 0)
        gear = {}
        for category, key in (('weapons', 'weapon'), ('armors', 'armor'), ('shields', 'shield')):
            gear[key] = {option['name']: option for option in definition['equipment'][category]}
            self.assertEqual(len(gear[key]), len(definition['equipment'][category]), 'Duplicate equipment names')
            for option in gear[key].values():
                with self.subTest(category=category, item=option['name']):
                    self.assertTrue(option['tiers'])
                    self.assertTrue(set(option['tiers']) <= tiers.keys())
                    self.assertTrue(option['roles'])
                    self.assertTrue(set(option['roles']) <= roles.keys())
        for role_id, role in roles.items():
            with self.subTest(role=role['name']):
                self.assertEqual(set(role['baselines']), set(tiers))
                for baseline in role['baselines'].values():
                    self.assertEqual(set(baseline['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
                    self.assertIn(role['primary'], baseline['abilities'])
                    self.assertTrue(baseline['name'] and baseline['source'] and baseline['hp'])
                    self.assertTrue(baseline['url'].startswith('https://'))
                    self.assertIn('cr', baseline)
                    for field in ('hitDice', 'hitDie', 'proficiency'):
                        self.assertGreater(int(baseline[field]), 0)
                    if role_id == 'caster':
                        self.assertGreater(int(baseline['casterLevel']), 0)
                        self.assertGreater(int(baseline['burstCasts']), 0)
                    else:
                        self.assertGreater(int(baseline['attacks']), 0)
                self.assertIn(role['ancestryBonus'], ('str', 'int', 'wis'))
                for key in ('weapon', 'armor', 'shield'):
                    self.assertIn(role['defaults'][key], gear[key])
                    self.assertIn(role_id, gear[key][role['defaults'][key]]['roles'])
        for feature in features.values():
            with self.subTest(feature=feature['name']):
                self.assertTrue(set(feature.get('tiers', tiers)) <= tiers.keys())
                self.assertTrue(set(feature.get('roles', roles)) <= roles.keys())
        self.assertEqual(len({example['name'] for example in definition['examples']}), len(definition['examples']))
        for example in definition['examples']:
            selection = example['selection']
            with self.subTest(example=example['name']):
                self.assertIn(selection['tier'], tiers)
                self.assertIn(selection['role'], roles)
                self.assertEqual(len(selection['ancestry']), 2)
                self.assertEqual(len(set(selection['ancestry'])), 2)
                self.assertTrue(set(selection['ancestry']) <= ancestry)
                self.assertTrue(set(selection['features']) <= features.keys())
                self.assertEqual(len(selection['features']), len(set(selection['features'])))
                self.assertLessEqual(len(selection['features']), int(tiers[selection['tier']]['featureLimit']))
                boosts = selection.get('abilityBoosts', [])
                self.assertLessEqual(len(boosts), int(tiers[selection['tier']]['boostSlots']))
                self.assertTrue(all(code in roles[selection['role']]['baselines'][selection['tier']]['abilities'] for code in boosts))
                self.assertIn(selection['rested'], ('true', 'false'))
                if selection.get('spell'):
                    self.assertIn(selection['spell'], spells)
                for key in ('weapon', 'armor', 'shield'):
                    self.assertIn(selection[key], gear[key])
                    option = gear[key][selection[key]]
                    self.assertIn(selection['tier'], option['tiers'])
                    self.assertIn(selection['role'], option['roles'])
                for feature_id in selection['features']:
                    feature = features[feature_id]
                    if feature.get('tiers'):
                        self.assertIn(selection['tier'], feature['tiers'])
                    if feature.get('roles'):
                        self.assertIn(selection['role'], feature['roles'])

    def test_stronger_tiers_retain_legal_loadouts_and_expand_recruit_choices(self):
        definition = self.definition()
        tiers = definition['tiers']
        for role in definition['roles']:
            menus = []
            for tier in tiers:
                menu = {(category, option['name'])
                        for category, choices in definition['equipment'].items()
                        for option in choices
                        if tier['id'] in option['tiers'] and role['id'] in option['roles']}
                menus.append(menu)
            with self.subTest(role=role['name']):
                for lower, higher in zip(menus, menus[1:]):
                    self.assertTrue(lower <= higher, 'Upgrading a tier must retain its legal equipment choices.')
                self.assertLess(len(menus[0]), len(menus[-1]), 'Recruits need a smaller loadout list.')

    def test_builder_recipes_do_not_publish_duplicate_monster_statblocks(self):
        self.definition()
        self.assertFalse(any(entry['source'] == SOURCE for entry in self.sections['monsters']['entries']))
        siegebreakers = [entry for entry in self.sections['monsters']['entries']
                        if entry['name'] == 'Dwarf Axe Siegebreaker']
        self.assertEqual(len(siegebreakers), 1)
        self.assertTrue(siegebreakers[0]['source'].startswith('monsters/'))
        owner = yaml.load((ROOT / 'data' / siegebreakers[0]['source']).read_text(encoding='utf-8'), Loader=RulesLoader)
        authored = next(entry for entry in owner['entries'] if entry['name'] == 'Dwarf Axe Siegebreaker')
        for field in ('ac', 'hp', 'speed', 'block', 'abilities', 'traits', 'actions', 'equipment'):
            with self.subTest(field=field):
                self.assertEqual(siegebreakers[0]['details'][field], authored[field])


if __name__ == '__main__':
    unittest.main()
