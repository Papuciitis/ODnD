"""Current feat data compiles directly into shared character mechanics."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from pathlib import Path
import tempfile
import unittest

import yaml


class FeatSourceTests(FixtureTestCase):
    def compile(self, *entries):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'feats.yaml').write_text(yaml.safe_dump({'section': 'feats', 'entries': list(entries)},
                                                          sort_keys=False), encoding='utf-8')
            return next(s['entries'] for s in compile_data(path) if s['key'] == 'feats')

    def test_root_bonuses_and_current_defaults_supply_one_definition(self):
        entry, = self.compile({'name': 'Endurance', 'requirements': [], 'description': 'Gain 2 maximum HP.',
                               'bonuses': {'hpFlat': 2}})
        self.assertNotIn('bonuses', entry['details'])
        self.assertEqual(entry['details']['description'], 'Gain 2 maximum HP.')
        self.assertEqual(entry.get('automation', {}).get('effects'), [{'add': {'hpFlat': 2}}])
        self.assertEqual(entry['automation']['repeatLimit'], 1)
        self.assertIs(entry['automation']['abilityIncrease'], False)

    def test_every_printed_only_feat_has_current_defaults_without_prose_inference(self):
        entry, = self.compile({'name': 'Printed rule', 'description': 'Gain +1 Strength. Can be taken multiple times.'})
        self.assertEqual(entry.get('automation', {}).get('repeatLimit'), 1)
        self.assertIs(entry['automation']['abilityIncrease'], False)
        self.assertEqual(entry['automation']['choices'], [])
        self.assertEqual(entry['automation']['effects'], [])

    def test_repeat_tiers_and_explicit_ability_classification_are_current_fields(self):
        one, two = self.compile(
            {'name': 'Repeat training', 'description': 'Use the printed training tiers.', 'repeat': 3,
             'repeat_requirements': ['Dexterity 13', 'Dexterity 15', 'Dexterity 17'],
             'bonuses': {'abilities': {'dex': 1}}, 'ability_increase': False},
            {'name': 'Conditional wisdom', 'description': 'Gain Wisdom only at the printed tier.',
             'repeat': 'unlimited', 'ability_increase': True})
        self.assertEqual(one['automation']['repeatLimit'], 3)
        self.assertEqual(one['automation']['repeatRequirements'], ['Dexterity 13', 'Dexterity 15', 'Dexterity 17'])
        self.assertIs(one['automation']['abilityIncrease'], False)
        self.assertEqual(two['automation']['repeatLimit'], 100)
        self.assertIs(two['automation']['abilityIncrease'], True)

    def test_options_keep_their_rules_and_bonuses_together_without_duplicate_authored_ids(self):
        entry, = self.compile({'name': 'Training choice', 'description': 'Choose an upgrade.', 'choices': [
            {'key': 'upgrade', 'label': 'Upgrade', 'options': [
                {'name': 'Endurance', 'rules': 'Gain 2 maximum HP.', 'bonuses': {'hpFlat': 2}},
                {'name': 'Quickness', 'rules': 'Gain 5 feet of speed.', 'bonuses': {'speed': 5}}]}]})
        options = entry['automation']['choices'][0]['options']
        self.assertEqual([o['id'] for o in options], ['Endurance', 'Quickness'])
        self.assertEqual(options[0]['details'], 'Gain 2 maximum HP.')
        self.assertEqual(options[0]['effects'], {'hpFlat': 2})
        self.assertEqual(entry['details']['description'],
                         'Choose an upgrade.\n\n* Endurance: Gain 2 maximum HP.\n* Quickness: Gain 5 feet of speed.')

    def test_numeric_ranges_generate_exact_values_and_per_value_bonuses(self):
        entry, = self.compile({'name': 'Battle record', 'description': 'Record up to twenty qualifying battles.',
            'choices': [{'key': 'battles', 'label': 'Battles', 'value_range': [0, 20],
                         'bonuses_per_value': {'hpFlat': 1}}]})
        options = entry['automation']['choices'][0]['options']
        self.assertEqual([o['id'] for o in options], [str(i) for i in range(21)])
        self.assertEqual([o['effects'] for o in options], [{'hpFlat': i} for i in range(21)])

    def test_plain_and_dynamic_ability_defaults_preserve_the_allowed_scores_and_order(self):
        entry, = self.compile({'name': 'Ability picks', 'description': 'Use the printed ability restrictions.',
            'choices': [{'key': 'plain', 'label': 'Any ability', 'type': 'ability'},
                        {'key': 'casting', 'label': 'Casting ability', 'type': 'ability', 'includeCastingAbilities': True},
                        {'key': 'physical', 'label': 'Physical ability', 'type': 'ability', 'abilities': ['dex', 'str']}],
            'effects': [{'target': 'abilities', 'choice': 'plain', 'amount': 1}]})
        choices = entry['automation']['choices']
        self.assertEqual(choices[0]['abilities'], ['str', 'dex', 'con', 'int', 'wis', 'cha'])
        self.assertEqual(choices[1]['abilities'], [])
        self.assertEqual(choices[2]['abilities'], ['dex', 'str'])
        self.assertIs(entry['automation']['abilityIncrease'], True)

    def test_option_ability_bonuses_classify_potential_ability_increases(self):
        entry, = self.compile({'name': 'Mutation', 'description': 'Choose a mutation.', 'choices': [
            {'key': 'mutation', 'label': 'Mutation', 'options': [{'name': 'Insight', 'bonuses': {'abilities': {'int': 3}}}]}]})
        self.assertIs(entry['automation']['abilityIncrease'], True)

    def test_retired_feat_source_fields_do_not_create_a_compatibility_path(self):
        for field in ('automation', 'automation_rules', 'requires', 'repeatLimit', 'prerequisites'):
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, 'feats.yaml.*Current feat.*' + field):
                self.compile({'name': 'Current feat', 'description': 'A current rule.', field: {}})

    def test_numeric_ranges_reject_ambiguous_or_invalid_declarations(self):
        invalid = [
            {'value_range': [20, 0]}, {'value_range': [0, 101]}, {'value_range': [0]},
            {'value_range': [0, 2], 'options': [{'name': 'Other value'}]},
            {'value_range': [0, 2], 'type': 'ability'}, {'bonuses_per_value': {'hpFlat': 1}},
            {'value_range': [0, 2], 'bonuses_per_value': {'abilities': {'con': 1}}},
        ]
        for fields in invalid:
            with self.subTest(fields=fields), self.assertRaisesRegex(ValueError, 'feats.yaml.*Broken range'):
                self.compile({'name': 'Broken range', 'description': 'A declared numeric range.',
                              'choices': [{'key': 'count', 'label': 'Count', **fields}]})
