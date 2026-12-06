"""One validated configuration must feed parsing, declarations and publication."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest

import yaml

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules
from tests.test_class_mechanics import document


class RulesConfigurationTests(unittest.TestCase):
    def defaults(self):
        from odnd.catalog.rules_configuration import load_configuration
        return load_configuration()

    def test_existing_defaults_are_preserved(self):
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
