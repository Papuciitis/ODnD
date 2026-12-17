"""One validated configuration must feed parsing, declarations and publication."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, fixture_configuration
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules
from tests.test_class_mechanics import document


class RulesConfigurationTests(FixtureTestCase):
    def defaults(self):
        return fixture_configuration()

    def generation(self):
        return {'pointBuy': {'budget': 27, 'costs': {8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9}},
                'standardArray': [15, 14, 13, 12, 10, 8], 'roll': {'dice': 4, 'sides': 6, 'dropLowest': 1}}

    def death_saves(self):
        return {'successThreshold': 13, 'successesOnSuccess': 2, 'failuresOnFailure': 3,
                'naturalOneFailures': 4, 'naturalTwentyHealing': 2}

    def test_optional_death_saves_remain_absent_from_frozen_configuration(self):
        from odnd.catalog.rules_configuration import validate
        config = self.defaults()
        self.assertNotIn('deathSaves', config)
        self.assertEqual(validate(config), config)

    def test_death_save_configuration_preserves_explicit_values_without_sharing_inputs(self):
        from odnd.catalog.rules_configuration import validate
        config = self.defaults(); config['deathSaves'] = self.death_saves()
        before = deepcopy(config); result = validate(config)
        self.assertEqual(result['deathSaves'], self.death_saves())
        result['deathSaves']['successThreshold'] = 1
        self.assertEqual(config, before)

    def test_death_save_configuration_rejects_unknown_shapes_and_invalid_numbers(self):
        from odnd.catalog.rules_configuration import validate
        invalid = [None, {}, [], {**self.death_saves(), 'execute': 'anything'}]
        for field in self.death_saves():
            missing = self.death_saves(); missing.pop(field); invalid.append(missing)
            for value in (True, '1', 1.5, -1, 1000001):
                invalid.append({**self.death_saves(), field: value})
        for field in ('successesOnSuccess', 'failuresOnFailure', 'naturalOneFailures'):
            invalid.append({**self.death_saves(), field: 0})
        for settings in invalid:
            with self.subTest(settings=settings), self.assertRaises(ValueError):
                validate({**self.defaults(), 'deathSaves': settings})

    def test_death_save_configuration_allows_zero_threshold_and_zero_healing(self):
        from odnd.catalog.rules_configuration import validate
        settings = {**self.death_saves(), 'successThreshold': 0, 'naturalTwentyHealing': 0}
        self.assertEqual(validate({**self.defaults(), 'deathSaves': settings})['deathSaves'], settings)

    def test_optional_ability_generation_remains_absent_from_frozen_configuration(self):
        from odnd.catalog.rules_configuration import validate
        config = self.defaults()
        self.assertNotIn('abilityScoreGeneration', config)
        self.assertEqual(validate(config), config)

    def test_ability_generation_normalizes_score_keys_without_changing_authored_values(self):
        from odnd.catalog.rules_configuration import validate
        config = self.defaults(); config['abilityScoreGeneration'] = self.generation()
        before = deepcopy(config); result = validate(config)
        expected = deepcopy(before['abilityScoreGeneration'])
        expected['pointBuy']['costs'] = {str(score): cost for score, cost in expected['pointBuy']['costs'].items()}
        self.assertEqual(result['abilityScoreGeneration'], expected)
        self.assertEqual(config, before)
        result['abilityScoreGeneration']['standardArray'][0] = 100
        self.assertEqual(config, before, 'Validated results must not share mutable author inputs')

    def test_ability_generation_accepts_configured_values_and_repeated_array_scores(self):
        from odnd.catalog.rules_configuration import validate
        config = self.defaults()
        config['abilityScoreGeneration'] = {
            'pointBuy': {'budget': 12, 'costs': {'0': 0, '2': 3, '5': 2}},
            'standardArray': [2, 2, 2, 2, 2, 2], 'roll': {'dice': 2, 'sides': 10, 'dropLowest': 0}}
        self.assertEqual(validate(config)['abilityScoreGeneration'], config['abilityScoreGeneration'])

    def test_ability_generation_rejects_malformed_shapes_and_numbers(self):
        from odnd.catalog.rules_configuration import validate
        invalid = [None, {}, {**self.generation(), 'execute': 'anything'}]
        for field in ('pointBuy', 'standardArray', 'roll'):
            value = self.generation(); value.pop(field); invalid.append(value)
        for point_buy in (None, {}, {'budget': 27}, {'costs': {8: 0}}, {'budget': 27, 'costs': {8: 0}, 'minimum': 8}):
            item = self.generation(); item['pointBuy'] = point_buy; invalid.append(item)
        for value in (True, 1.5, -1, 1000001, '27'):
            item = self.generation(); item['pointBuy']['budget'] = value; invalid.append(item)
        for costs in ({}, [], {'08': 0}, {'8.0': 0}, {-1: 0}, {1000001: 0}, {True: 0}, {8.0: 0},
                      {8: 0, '8': 1}, {8: True}, {8: -1}, {8: 1.5}, {8: 1000001}):
            item = self.generation(); item['pointBuy']['costs'] = costs; invalid.append(item)
        for values in ([10] * 5, [10] * 7, [10] * 5 + [True], [10] * 5 + [-1],
                       [10] * 5 + [1.5], [10] * 5 + [1000001], [10] * 5 + ['15']):
            item = self.generation(); item['standardArray'] = values; invalid.append(item)
        for roll in ({'dice': 0, 'sides': 6, 'dropLowest': 0}, {'dice': 101, 'sides': 6, 'dropLowest': 1},
                     {'dice': 4, 'sides': 1, 'dropLowest': 1}, {'dice': 4, 'sides': 6, 'dropLowest': 4},
                     {'dice': 4, 'sides': 6, 'dropLowest': -1}, {'dice': True, 'sides': 6, 'dropLowest': 0},
                     {'dice': 4, 'sides': 6.5, 'dropLowest': 1}, {'dice': 4, 'sides': 6, 'dropLowest': False},
                     {'dice': 2, 'sides': 1000000, 'dropLowest': 0},
                     {'dice': 4, 'sides': 6, 'dropLowest': 1, 'keepBest': True}):
            item = self.generation(); item['roll'] = roll; invalid.append(item)
        for generation in invalid:
            with self.subTest(generation=generation), self.assertRaises(ValueError):
                validate({**self.defaults(), 'abilityScoreGeneration': generation})

    def test_ability_generation_rejects_duplicate_nested_yaml_fields(self):
        from odnd.catalog.rules_configuration import load_configuration
        config = self.defaults(); config['abilityScoreGeneration'] = self.generation()
        source = yaml.safe_dump(config, sort_keys=False).replace('    budget: 27', '    budget: 27\n    budget: 28')
        self.assertIn('budget: 28', source)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'rules-config.yaml'; path.write_text(source, encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'duplicate'):
                load_configuration(path)

    def test_fixture_default_parameters_are_preserved(self):
        config = self.defaults()
        self.assertEqual(config['skills']['Instinct'], 'con')
        self.assertEqual(config['skills']['Nature'], 'int')
        self.assertEqual(config['proficiency'], {'base': 2, 'levelsPerIncrease': 3})
        self.assertEqual(config['levels']['defaultMaximum'], 12)
        self.assertEqual(config['magicSortOrder'], ['arcane', 'oath', 'occult', 'mystic'])

    def test_changed_configuration_reaches_class_parsing_and_declaration_validation(self):
        config = self.defaults()
        config['skills']['Astronomy'] = 'int'
        config['magicTraditions'].append({'id': 'astral', 'name': 'Astral'})
        config['magicSortOrder'].append('astral')
        config['abilityScoreGeneration'] = self.generation()
        config['deathSaves'] = self.death_saves()
        data = document()
        data['entries'][0]['class_mechanics']['casting']['tradition'] = 'astral'
        data['entries'][0]['sections'].append({'heading': 'Starting proficiencies', 'body': 'Skills: Choose 1 from Astronomy, Nature'})
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'rules-config.yaml').write_text(yaml.safe_dump(config, sort_keys=False), encoding='utf-8')
            (path / 'classes.yaml').write_text(yaml.safe_dump(data, sort_keys=False), encoding='utf-8')
            sections = compile_data(path)
            cls = compile_character_rules(sections)['classes'][0]
            self.assertEqual(cls['casting']['tradition'], 'astral')
            self.assertIn('Astronomy', cls['skillChoice']['options'])
            self.assertEqual(sections.configuration['skills']['Astronomy'], 'int')
            self.assertEqual(json.loads(json.dumps(sections.configuration))['abilityScoreGeneration'],
                             json.loads(json.dumps(config))['abilityScoreGeneration'])
            self.assertEqual(sections.configuration['deathSaves'], config['deathSaves'])
            self.assertIsInstance(json.loads(json.dumps(sections)), list)
        from odnd.reviews.geomancy_review import validate_conversion
        from odnd.catalog.rules_configuration import configuration, using
        conversion = dict(name='New draft', magic_class='Astral', level='1', casting='Action',
                          components='V', range='Touch', duration='Instant', effect='Test fixture')
        with using(config):
            validate_conversion(conversion, 'test source')
        with self.assertRaisesRegex(ValueError, 'magic class'):
            validate_conversion(conversion, 'test source')
        self.assertNotIn('Astronomy', configuration()['skills'], 'configuration scopes must not leak into later builds')
        self.assertNotIn('abilityScoreGeneration', configuration(), 'optional generation settings must remain catalog-scoped')
        self.assertNotIn('deathSaves', configuration(), 'optional death-save settings must remain catalog-scoped')

    def test_unsupported_fields_and_invalid_parameters_fail_early(self):
        from odnd.catalog.rules_configuration import validate
        cases = []
        config = self.defaults(); config['execute'] = 'anything'; cases.append(config)
        config = self.defaults(); config['proficiency']['levelsPerIncrease'] = 0; cases.append(config)
        config = self.defaults(); config['levels']['defaultMaximum'] = 0; cases.append(config)
        config = self.defaults(); config['skills']['Nature'] = 'luck'; cases.append(config)
        config = self.defaults(); config['skills']['__proto__'] = 'int'; cases.append(config)
        config = self.defaults(); config['skills']['Bad.skill'] = 'int'; cases.append(config)
        config = self.defaults(); config['abilities'].pop('str'); cases.append(config)
        config = self.defaults(); config['magicTraditions'].append(deepcopy(config['magicTraditions'][0])); cases.append(config)
        config = self.defaults(); config['magicSortOrder'].pop(); cases.append(config)
        config = self.defaults(); config['conditions']['healing'][0]['divisor'] = 0; cases.append(config)
        config = self.defaults(); config['conditions']['fatigue']['penalties']['2'] = {'die': 0}; cases.append(config)
        config = self.defaults(); config['equipment']['armor']['slowFeetPerPoint'] = -1; cases.append(config)
        config = self.defaults(); config['equipment']['weapons']['agileName'] = '.*'; cases.append(config)
        for config in cases:
            with self.subTest(config=config), self.assertRaises(ValueError):
                validate(config)

    def test_duplicate_yaml_fields_are_rejected(self):
        from odnd.catalog.rules_configuration import load_configuration
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'rules-config.yaml'
            path.write_text('version: 1\nversion: 1\n', encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'duplicate'):
                load_configuration(path)

    def test_equipment_conditions_are_validated_declarations(self):
        from odnd.character.character_automation import effects
        rule = {'equipmentRules': [{'when': 'armor', 'effects': {'ac': 3}, 'upgrades': [{'level': 5, 'effects': {'ac': 1}}]}]}
        self.assertEqual(effects(rule, 'test')['equipmentRules'][0]['effects']['ac'], 3)
        for invalid in [
            {'equipmentRules': [{'when': 'invented', 'effects': {'ac': 1}}]},
            {'equipmentRules': [{'when': 'armor', 'effects': {'unsupported': 1}}]},
            {'equipmentRules': [{'when': 'armor', 'effects': {'ac': 1}, 'execute': 'anything'}]},
        ]:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                effects(invalid, 'test')


if __name__ == '__main__':
    unittest.main()
