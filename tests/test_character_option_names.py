"""Name-first options retain their existing reader and character definitions."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT
from copy import deepcopy
import hashlib
import json
import unittest

from tests.test_source_local_annotations import compile_entries


class CharacterOptionNameTests(FixtureTestCase):
    def test_race_and_trait_rules_restore_exact_descriptions_and_option_shapes(self):
        old = {'name': 'Fixture', 'description': 'An ancestry.', 'speed': '30 feet', 'traits': [
            {'name': 'Gift', 'description': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}},
            {'name': 'Paths', 'description': 'Choose one.', 'minitrait_list': [
                {'Swift': {'rules': 'Gain 5 speed.', 'bonuses': {'speed': 5}}}]},
            {'name': 'Origins', 'description': 'Choose one.', 'minitrait_list': {
                'Strong': {'rules': 'Gain Strength.', 'bonuses': {'abilities': {'str': 1}}}}}]}
        named = {'name': 'Fixture', 'rules': 'An ancestry.', 'speed': '30 feet', 'traits': [
            {'name': 'Gift', 'rules': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}},
            {'name': 'Paths', 'rules': 'Choose one.', 'minitrait_list': [
                {'name': 'Swift', 'rules': 'Gain 5 speed.', 'bonuses': {'speed': 5}}]},
            {'name': 'Origins', 'rules': 'Choose one.', 'minitrait_list': {'entries': [
                {'name': 'Strong', 'rules': 'Gain Strength.', 'bonuses': {'abilities': {'str': 1}}}]}}]}
        self.assertEqual(compile_entries('races', [old]), compile_entries('races', [named]))
        named['traits'][0]['bonuses']['hpFlat'] = 4
        _, metadata = compile_entries('races', [named])
        trait = metadata['races'][0]['traits'][0]
        self.assertEqual(metadata['automation']['sources'][trait['id']]['effects'], [{'add': {'hpFlat': 4}}])

    def test_named_background_abilities_preserve_rules_source_ownership_and_manual_fields(self):
        resource = {'key': 'hardy', 'label': 'Hardy', 'maximum': 1, 'restoreOn': ['long']}
        action = {'key': 'hardy', 'label': 'Hardy', 'costs': [{'resource': {'kind': 'declared', 'key': 'hardy'}, 'amount': 1}],
                  'roll': {'match': {'field': 'roll.ability', 'equals': 'str'}, 'effects': {'advantage': True}}}
        abilities = {'Strong': {'rules': 'Gain 1 Strength.', 'bonuses': {'abilities': {'str': 1}}},
                     'Hardy': {'rules': 'Use a reserve.', 'automation': {'resources': [resource], 'actions': [action]}},
                     'Story': 'Follow the table rule.'}
        old = {'name': 'Fixture', 'proficiencies': 'Athletics.', **abilities}
        named = {'name': 'Fixture', 'proficiencies': 'Athletics.', 'abilities': [
            {'name': name, **(value if isinstance(value, dict) else {'rules': value})} for name, value in abilities.items()]}
        self.assertEqual(compile_entries('backgrounds', [old]), compile_entries('backgrounds', [named]))

    def test_race_choice_prompts_keep_their_position_before_the_option_list(self):
        records, _ = compile_entries('races', [{'name': 'Fixture', 'rules': 'An ancestry.', 'types': ['humanoid'], 'traits': [
            {'name': 'Paths', 'rules': 'Choose one.', 'minitrait_list': [{'name': 'Swift', 'rules': 'Walk faster.'}]}]}])
        details = records[0]['details']
        self.assertEqual(list(details)[:2], ['description', 'types'])
        self.assertEqual(list(details['traits'][0]), ['name', 'description', 'minitrait_list'])

    def test_feat_rule_text_keeps_its_position_before_requirements(self):
        records, _ = compile_entries('feats', [{'name': 'Fixture', 'rules': 'A printed rule.', 'requirements': []}])
        self.assertEqual(list(records[0]['details']), ['description', 'requirements'])

    def test_feat_rules_choice_names_and_option_keys_preserve_repeats_and_conditional_effects(self):
        old = {'name': 'Fixture', 'description': 'Choose an upgrade.', 'requirements': ['13 Strength'], 'repeat': 3,
               'choices': [{'key': 'upgrade', 'label': 'Upgrade', 'options': [
                   {'id': 'hp', 'name': 'Endurance', 'rules': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}},
                   {'id': 'speed', 'name': 'Swift'}]}],
               'effects': [{'add': {'speed': 5}, 'when': {'choice': 'upgrade', 'includes': 'speed'}}]}
        named = deepcopy(old)
        named['rules'] = named.pop('description')
        named['choices'][0]['name'] = named['choices'][0].pop('label')
        self.assertEqual(compile_entries('feats', [old]), compile_entries('feats', [named]))
        named['choices'][0]['options'][0]['bonuses']['hpFlat'] = 4
        records, _ = compile_entries('feats', [named])
        self.assertEqual(records[0]['automation']['choices'][0]['options'][0]['effects'], {'hpFlat': 4})

    def test_ambiguous_description_rule_and_choice_name_pairs_fail_with_the_source(self):
        examples = [('races', {'name': 'Fixture', 'description': 'Old.', 'rules': 'New.'}),
                    ('races', {'name': 'Fixture', 'traits': [{'name': 'Gift', 'description': 'Old.', 'rules': 'New.'}]}),
                    ('feats', {'name': 'Fixture', 'description': 'Old.', 'rules': 'New.'}),
                    ('feats', {'name': 'Fixture', 'rules': 'Choose one.', 'choices': [
                        {'name': 'New', 'label': 'Old', 'key': 'choice', 'type': 'text'}]})]
        for section, entry in examples:
            with self.subTest(section=section, entry=entry), self.assertRaisesRegex(ValueError, 'local-rules.yaml.*Fixture'):
                compile_entries(section, [entry])

    def test_missing_duplicate_or_colliding_background_abilities_are_rejected(self):
        values = [[{'name': 'Missing'}], [{'rules': 'Missing name.'}],
                  [{'name': 'Same', 'rules': 'One.'}, {'name': 'Same', 'rules': 'Two.'}],
                  [{'name': 'proficiencies', 'rules': 'Overwrite a field.'}],
                  [{'name': 'id', 'rules': 'Do not replace an identity.'}],
                  [{'name': 'Gift', 'rules': 'Text.', 'bonus': {'hpFlat': 1}}]]
        for abilities in values:
            with self.subTest(abilities=abilities), self.assertRaisesRegex(ValueError, 'local-rules.yaml.*Fixture'):
                compile_entries('backgrounds', [{'name': 'Fixture', 'proficiencies': 'Athletics.', 'abilities': abilities}])

    def test_original_options_and_both_launchers_are_backed_up_outside_site_sources(self):
        folder = FIXTURE_ROOT / 'reference/character-options/before-name-first-2026-12-05'
        manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))
        self.assertEqual(len(manifest['files']), 7)
        self.assertNotIn(FIXTURE_ROOT / 'data', folder.parents)
        for path, digest in manifest['files'].items():
            self.assertEqual(hashlib.sha256((folder / path).read_bytes()).hexdigest(), digest, path)


if __name__ == '__main__':
    unittest.main()
