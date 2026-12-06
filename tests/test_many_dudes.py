"""The dwarf builder's editable definition must publish with valid catalog links."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

import unittest

import yaml
from odnd.catalog.compiler import RulesLoader


SOURCE = 'creature-builders/dwarves.yaml'
ABILITY_CODES = {'str', 'dex', 'con', 'int', 'wis', 'cha'}


class ManyDudesDefinitionTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = {section['key']: section for section in compile_data()}

    def definition(self):
        entries = [entry for entry in self.sections['rules']['entries'] if entry['source'] == SOURCE]
        self.assertEqual(len(entries), 1, 'The dwarf builder needs one owning rules entry in ' + SOURCE)
        return entries[0]['details']['builder']

    @staticmethod
    def baseline(role, tier_id):
        return role.get('baselines', {}).get(tier_id) or role.get('baseline')

    def whole_number(self, value, label):
        # RulesLoader preserves authored scalars as text, including booleans and decimals.
        self.assertIsInstance(value, str, label + ' must be a whole-number scalar.')
        self.assertRegex(value, r'\A[+-]?[0-9]+\Z', label + ' must be a whole-number scalar.')
        return int(value)

    def assert_ability_adjustments(self, definition, role, tier, selection):
        self.assertNotIn('abilityBoosts', selection)
        adjustments = selection.get('abilityAdjustments', {})
        self.assertIsInstance(adjustments, dict, 'Ability adjustments must be a signed mapping.')
        self.assertTrue(set(adjustments) <= ABILITY_CODES)
        values = {code: self.whole_number(value, code + ' adjustment')
                  for code, value in adjustments.items()}
        self.assertLessEqual(sum(values.values()), int(tier['abilityPoints']),
                             'Lowering a score refunds one point per point; only the net cost uses the tier budget.')
        baseline = self.baseline(role, tier['id'])
        if baseline.get('scoresIncludeAncestry') in (True, 'true'):
            # Printed dwarf totals already include ancestry, so these bounds need no race derivation.
            limits = definition['ability_adjustments']
            for code, base in baseline['abilities'].items():
                final = int(base) + values.get(code, 0)
                self.assertGreaterEqual(final, int(limits['minimum']), code + ' falls below the floor.')
                self.assertLessEqual(final, int(limits['maximum']), code + ' exceeds the cap.')

    def assert_magic_selection(self, definition, role, tier_id, selected):
        magic = {option['id']: option for option in definition['magic']}
        self.assertEqual(len(selected), len(set(selected)), 'Magic choices must be distinct.')
        self.assertLessEqual(len(selected), int(role.get('magicLimit', {}).get(tier_id, 0)))
        self.assertTrue(set(selected) <= magic.keys())
        slots = self.baseline(role, tier_id).get('spellSlots', {})
        for magic_id in selected:
            option = magic[magic_id]
            with self.subTest(magic=magic_id):
                self.assertIn(role['id'], option['roles'])
                self.assertIn(tier_id, option['tiers'])
                level = int(option['level'])
                if level:
                    self.assertEqual(role['kind'], 'caster')
                    self.assertGreater(int(slots.get(str(level), slots.get(level, 0))), 0,
                                       'A leveled choice must use an existing shared slot pool.')

    def test_editable_builder_publishes_as_one_rules_entry(self):
        definition = self.definition()
        source = yaml.load((FIXTURE_ROOT / 'data' / SOURCE).read_text(encoding='utf-8'), Loader=RulesLoader)
        self.assertEqual(source['section'], 'rules')
        self.assertEqual(len(source['entries']), 1)
        owner = source['entries'][0]
        self.assertEqual(definition, owner.get('details', owner)['builder'])
        self.assertEqual(definition['race'], 'Dwarf')
        self.assertNotIn('ability_boosts', definition)
        self.assertEqual(self.whole_number(definition['ability_adjustments']['minimum'], 'Ability minimum'), 8)
        self.assertEqual(self.whole_number(definition['ability_adjustments']['maximum'], 'Ability maximum'), 20)
        self.assertEqual({tier['id']: self.whole_number(tier['abilityPoints'], 'Tier ability points')
                          for tier in definition['tiers']}, {'recruit': 2, 'trained': 4, 'veteran': 8})
        for field in ('tiers', 'roles', 'ancestry', 'magic', 'features', 'examples'):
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
        referenced_spells = [option['spell'] for option in definition['magic'] if option.get('spell')]
        referenced_spells.extend(option['spell'] for option in definition['features'] if option.get('spell'))
        for name in referenced_spells:
            with self.subTest(spell=name):
                self.assertIn(name, spells)
        monsters = {entry['name'] for entry in self.sections['monsters']['entries']}
        for premade in definition['premades']:
            with self.subTest(premade=premade['name']):
                self.assertIn(premade['name'], monsters)
        profiles = {entry['name']: entry for entry in self.sections['monsters']['entries']}
        for option in definition['magic'] + definition['features']:
            with self.subTest(power=option['name']):
                if option.get('sourceCreature'):
                    self.assertIn(option['sourceCreature'], profiles)
                    donor = profiles[option['sourceCreature']]['details']
                    self.assertIn(option['sourceTrait'], {trait['name'] for trait in donor['traits']})
                elif not option.get('spell'):
                    self.assertTrue(option['source'], 'A source power needs its published citation.')
                    self.assertTrue(option['url'].startswith('https://'))

    def test_siegebreaker_example_preserves_its_eight_point_adjustments(self):
        definition = self.definition()
        example = next(option for option in definition['examples'] if option['name'] == 'Dwarf Siegebreaker build')
        adjustments = example['selection']['abilityAdjustments']
        self.assertEqual({code: self.whole_number(value, code + ' adjustment')
                          for code, value in adjustments.items()}, {'str': 2, 'con': 4, 'dex': 2})

    def test_baselines_cover_only_supported_job_tiers_with_source_evidence(self):
        definition = self.definition()
        tiers = {option['id'] for option in definition['tiers']}
        for role in definition['roles']:
            supported = set(role.get('tiers', tiers))
            with self.subTest(role=role['name']):
                self.assertTrue(supported)
                self.assertTrue(supported <= tiers)
                self.assertIn(role['kind'], {'martial', 'caster', 'innate'})
                self.assertIn(role['ancestryBonus'], ('str', 'int', 'wis'))
                self.assertNotEqual('baseline' in role, 'baselines' in role,
                                    'Use either one shared baseline or explicit per-tier baselines.')
                if 'baselines' in role:
                    self.assertEqual(set(role['baselines']), supported)
            for tier_id in supported:
                baseline = self.baseline(role, tier_id)
                with self.subTest(role=role['name'], tier=tier_id):
                    self.assertIsInstance(baseline, dict)
                    self.assertEqual(set(baseline['abilities']), ABILITY_CODES)
                    self.assertIn(role['primary'], baseline['abilities'])
                    for score in baseline['abilities'].values():
                        self.assertGreaterEqual(int(score), 1)
                        self.assertLessEqual(int(score), 30)
                    self.assertTrue(baseline['name'] and baseline['source'] and baseline['hp'])
                    self.assertTrue(baseline['url'].startswith('https://'))
                    self.assertIn('cr', baseline)
                    for field in ('hitDice', 'hitDie', 'proficiency'):
                        self.assertGreater(int(baseline[field]), 0)
                    for training in baseline.get('skills', {}).values():
                        self.assertIn(int(training), (1, 2))
                    self.assertTrue(set(baseline.get('saves', [])) <= ABILITY_CODES)
                    if role['kind'] == 'caster':
                        self.assertGreater(int(baseline['casterLevel']), 0)
                        self.assertTrue(baseline['spellSlots'])
                        for level, count in baseline['spellSlots'].items():
                            self.assertIn(int(level), range(1, 10))
                            self.assertGreater(int(count), 0)
                    else:
                        self.assertGreater(int(baseline['attacks']), 0)
                        self.assertNotIn('spellSlots', baseline,
                                         'Martial and innate powers do not grant caster spell slots.')

    def test_casters_retain_their_actual_shared_source_slot_pools(self):
        roles = {option['id']: option for option in self.definition()['roles']}
        expected = {
            'caster': {'recruit': {1: 2}, 'trained': {1: 4, 2: 3}, 'veteran': {1: 4, 2: 3, 3: 3}},
            'priest': {'recruit': {1: 3}, 'trained': {1: 4, 2: 3, 3: 2},
                       'veteran': {1: 4, 2: 3, 3: 3, 4: 2}},
        }
        self.assertEqual({role_id for role_id, role in roles.items() if role['kind'] == 'caster'},
                         set(expected))
        for role_id, tiers in expected.items():
            for tier_id, slots in tiers.items():
                with self.subTest(role=role_id, tier=tier_id):
                    baseline = self.baseline(roles[role_id], tier_id)
                    self.assertEqual({int(level): int(count) for level, count in baseline['spellSlots'].items()},
                                     slots)

    def test_magic_choices_have_eligible_jobs_tiers_and_existing_shared_slots(self):
        definition = self.definition()
        tiers = {option['id'] for option in definition['tiers']}
        roles = {option['id']: option for option in definition['roles']}
        self.assertNotIn('spells', definition)
        self.assertNotIn('burst', definition)
        self.assertEqual(len({option['id'] for option in definition['magic']}), len(definition['magic']))
        for option in definition['magic']:
            with self.subTest(magic=option['name']):
                self.assertTrue(option['roles'])
                self.assertTrue(set(option['roles']) <= roles.keys())
                self.assertTrue(option['tiers'])
                self.assertTrue(set(option['tiers']) <= tiers)
                self.assertIn(int(option['level']), range(10))
                self.assertIn(option['action'], {'action', 'bonus', 'reaction', 'full-round'})
                self.assertTrue(option['description'])
                self.assertFalse({'spellSlots', 'slots', 'burstCasts'} & option.keys(),
                                 'Cards spend the baseline pool rather than declaring independent slots.')
                eligible = []
                for role_id in option['roles']:
                    role = roles[role_id]
                    for tier_id in set(option['tiers']) & set(role.get('tiers', tiers)):
                        eligible.append((role_id, tier_id))
                        self.assert_magic_selection(definition, role, tier_id, [option['id']])
                self.assertTrue(eligible, 'Every card needs a usable job and tier.')
        for role in roles.values():
            supported = set(role.get('tiers', tiers))
            with self.subTest(role=role['name']):
                self.assertTrue(set(role.get('magicLimit', {})) <= supported)
                self.assertTrue(set(role.get('defaultMagic', {})) <= supported)
            for tier_id in supported:
                with self.subTest(role=role['name'], tier=tier_id):
                    self.assertGreaterEqual(int(role.get('magicLimit', {}).get(tier_id, 0)), 0)
                    self.assert_magic_selection(definition, role, tier_id,
                                                role.get('defaultMagic', {}).get(tier_id, []))

    def test_equipment_restrictions_and_example_recipes_are_consistent(self):
        definition = self.definition()
        tiers = {option['id']: option for option in definition['tiers']}
        roles = {option['id']: option for option in definition['roles']}
        ancestry = {option['id'] for option in definition['ancestry']}
        features = {option['id']: option for option in definition['features']}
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
                self.assertNotIn('boostSlots', tier)
                for field in ('featureLimit', 'abilityPoints'):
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
                for key in ('weapon', 'armor', 'shield'):
                    self.assertIn(role['defaults'][key], gear[key])
                    self.assertIn(role_id, gear[key][role['defaults'][key]]['roles'])
                    self.assertTrue(set(role.get('tiers', tiers)) <=
                                    set(gear[key][role['defaults'][key]]['tiers']))
        for feature in features.values():
            with self.subTest(feature=feature['name']):
                self.assertTrue(set(feature.get('tiers', tiers)) <= tiers.keys())
                self.assertTrue(set(feature.get('roles', roles)) <= roles.keys())
                if feature.get('weapons'):
                    self.assertTrue(set(feature['weapons']) <= gear['weapon'].keys())
                    for role_id in feature.get('roles', roles):
                        role = roles[role_id]
                        for tier_id in set(feature.get('tiers', tiers)) & set(role.get('tiers', tiers)):
                            self.assertTrue(any(role_id in gear['weapon'][name]['roles'] and
                                                tier_id in gear['weapon'][name]['tiers']
                                                for name in feature['weapons']),
                                            'A gear prerequisite must be available to its job and tier.')
        self.assertEqual(len({example['name'] for example in definition['examples']}), len(definition['examples']))
        for example in definition['examples']:
            selection = example['selection']
            with self.subTest(example=example['name']):
                self.assertIn(selection['tier'], tiers)
                self.assertIn(selection['role'], roles)
                role = roles[selection['role']]
                self.assertIn(selection['tier'], role.get('tiers', tiers))
                self.assertEqual(len(selection['ancestry']), 2)
                self.assertEqual(len(set(selection['ancestry'])), 2)
                self.assertTrue(set(selection['ancestry']) <= ancestry)
                self.assertTrue(set(selection['features']) <= features.keys())
                self.assertEqual(len(selection['features']), len(set(selection['features'])))
                self.assertLessEqual(len(selection['features']), int(tiers[selection['tier']]['featureLimit']))
                self.assert_ability_adjustments(definition, role, tiers[selection['tier']], selection)
                self.assertIn(selection['rested'], ('true', 'false'))
                self.assertNotIn('spell', selection)
                self.assert_magic_selection(definition, role, selection['tier'], selection.get('magic', []))
                for key in ('weapon', 'armor', 'shield'):
                    self.assertIn(selection[key], gear[key])
                    option = gear[key][selection[key]]
                    self.assertIn(selection['tier'], option['tiers'])
                    self.assertIn(selection['role'], option['roles'])
                if int(gear['weapon'][selection['weapon']].get('hands', 1)) >= 2:
                    self.assertEqual(selection['shield'], 'None')
                for feature_id in selection['features']:
                    feature = features[feature_id]
                    if feature.get('tiers'):
                        self.assertIn(selection['tier'], feature['tiers'])
                    if feature.get('roles'):
                        self.assertIn(selection['role'], feature['roles'])
                    if feature.get('weapons'):
                        self.assertIn(selection['weapon'], feature['weapons'])

    def test_stronger_tiers_retain_legal_loadouts_and_expand_recruit_choices(self):
        definition = self.definition()
        tiers = definition['tiers']
        for role in definition['roles']:
            menus = []
            for tier in tiers:
                if tier['id'] not in role.get('tiers', {option['id'] for option in tiers}):
                    continue
                menu = {(category, option['name'])
                        for category, choices in definition['equipment'].items()
                        for option in choices
                        if tier['id'] in option['tiers'] and role['id'] in option['roles']}
                menus.append(menu)
            with self.subTest(role=role['name']):
                for lower, higher in zip(menus, menus[1:]):
                    self.assertTrue(lower <= higher, 'Upgrading a tier must retain its legal equipment choices.')
                if tiers[0]['id'] in role.get('tiers', {option['id'] for option in tiers}):
                    self.assertLess(len(menus[0]), len(menus[-1]), 'Recruits need a smaller loadout list.')

    def test_source_cr_is_baseline_evidence_not_a_builder_output_default(self):
        definition = self.definition()
        entry = next(entry for entry in self.sections['rules']['entries'] if entry['source'] == SOURCE)
        self.assertNotIn('cr', entry['details'])
        self.assertNotIn('cr', definition)
        for option in definition['tiers'] + definition['roles'] + definition['magic'] + definition['features']:
            with self.subTest(option=option['name']):
                self.assertNotIn('cr', option, 'Only the cited baseline stores a source CR.')
        for example in definition['examples']:
            with self.subTest(example=example['name']):
                self.assertNotIn('cr', example)
                self.assertNotIn('cr', example['selection'], 'Recipes must receive a fresh estimate.')

    def test_builder_recipes_do_not_publish_duplicate_monster_statblocks(self):
        self.definition()
        self.assertFalse(any(entry['source'] == SOURCE for entry in self.sections['monsters']['entries']))
        siegebreakers = [entry for entry in self.sections['monsters']['entries']
                        if entry['name'] == 'Dwarf Axe Siegebreaker']
        self.assertEqual(len(siegebreakers), 1)
        self.assertTrue(siegebreakers[0]['source'].startswith('monsters/'))
        owner = yaml.load((FIXTURE_ROOT / 'data' / siegebreakers[0]['source']).read_text(encoding='utf-8'), Loader=RulesLoader)
        authored = next(entry for entry in owner['entries'] if entry['name'] == 'Dwarf Axe Siegebreaker')
        for field in ('ac', 'hp', 'speed', 'block', 'abilities', 'traits', 'actions', 'equipment'):
            with self.subTest(field=field):
                self.assertEqual(siegebreakers[0]['details'][field], authored[field])


if __name__ == '__main__':
    unittest.main()
