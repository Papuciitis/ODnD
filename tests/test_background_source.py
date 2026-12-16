"""Human-edited background abilities retain their original rules and sheet source."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT
from copy import deepcopy
import hashlib
import json
import unittest

from tests.test_source_local_annotations import compile_entries


def compile_background(**fields):
    entries, metadata = compile_entries('backgrounds', [
        {'name': 'Fixture', 'group': 'Backgrounds', 'proficiencies': 'One skill.', **fields}])
    return entries[0], metadata


class BackgroundSourceTests(FixtureTestCase):
    def test_local_bonus_preserves_printed_shape_and_edits_change_the_generated_number(self):
        entry, result = compile_background(Reserve={'rules': 'Gain 1 rest die.', 'bonuses': {'restDice': 1}})
        self.assertEqual(entry['details'], {'proficiencies': 'One skill.', 'Reserve': 'Gain 1 rest die.'})
        self.assertEqual(result['automation']['sources'][entry['entryId']]['effects'], [{'add': {'restDice': 1}}])
        _, changed = compile_background(Reserve={'rules': 'Gain 2 rest dice.', 'bonuses': {'restDice': 2}})
        self.assertEqual(changed['automation']['sources'][entry['entryId']]['effects'], [{'add': {'restDice': 2}}])

    def test_multiple_abilities_retain_one_source_and_combine_only_disjoint_fixed_fields(self):
        original = {'effects': [{'add': {'hpFlat': -1, 'abilities': {'con': -1}, 'resistances': ['poison']}}],
                    'contextRules': [{'label': 'Disease', 'match': {'field': 'roll.tags', 'in': ['disease']},
                                      'effects': {'advantage': True}}]}
        old, before = compile_background(Frail='Lose health and Constitution.', Home='Resist poison and disease.', automation=original)
        new, after = compile_background(
            Frail={'rules': 'Lose health and Constitution.', 'bonuses': {'hpFlat': -1, 'abilities': {'con': -1}}},
            Home={'rules': 'Resist poison and disease.', 'bonuses': {'resistances': ['poison']},
                  'automation': {'contextRules': deepcopy(original['contextRules'])}})
        self.assertEqual(new, old)
        self.assertEqual(after, before)
        self.assertEqual(list(after['automation']['sources']), [new['entryId']])

    def test_cross_ability_resource_and_choice_references_are_validated_together(self):
        pool = {'key': 'reserve', 'label': 'Reserve', 'maximum': 1, 'restoreOn': ['long']}
        action = {'key': 'use', 'label': 'Use reserve', 'costs': [{'resource': {'kind': 'declared', 'key': 'reserve'}, 'amount': 1}],
                  'roll': {'match': {'field': 'roll.kind', 'equals': 'skill'}, 'effects': {'advantage': True}}}
        entry, result = compile_background(
            Pool={'rules': 'One use.', 'automation': {'resources': [pool]}},
            Power={'rules': 'Use it.', 'automation': {'actions': [action]}},
            Language={'rules': 'Choose a language.', 'automation': {'choices': [{'key': 'language', 'label': 'Language', 'type': 'text'}]}},
            Knowledge={'rules': 'Learn that language.', 'automation': {'effects': [{'choice': 'language', 'target': 'proficiencies.languages'}]}})
        definition = result['automation']['sources'][entry['entryId']]
        self.assertEqual(definition['actions'][0]['costs'][0]['resource'], {'kind': 'declared', 'key': 'reserve'})
        self.assertEqual(definition['effects'][0]['choice'], 'language')

    def test_overlapping_fixed_fields_and_conditional_effects_are_not_overwritten(self):
        entry, result = compile_background(
            First={'rules': 'Gain 1 HP.', 'bonuses': {'hpFlat': 1}},
            Second={'rules': 'Gain another 2 HP at level 3.', 'automation': {'effects': [{'add': {'hpFlat': 2}, 'when': {'level': 3}}]}},
            Third={'rules': 'Gain 3 HP.', 'bonuses': {'hpFlat': 3}})
        self.assertEqual(result['automation']['sources'][entry['entryId']]['effects'], [
            {'add': {'hpFlat': 1}}, {'add': {'hpFlat': 2}, 'when': {'level': 3, 'basis': 'source'}}, {'add': {'hpFlat': 3}}])
        entry, result = compile_background(First={'rules': 'One.', 'bonuses': {'hpFlat': 1}},
                                           Second={'rules': 'Two.', 'bonuses': {'hpFlat': 2}})
        self.assertEqual(result['automation']['sources'][entry['entryId']]['effects'], [{'add': {'hpFlat': 1}}, {'add': {'hpFlat': 2}}])

    def test_malformed_local_declarations_and_mixed_root_controls_fail_with_the_ability_name(self):
        cases = [{'bonuses': {'hpFlat': 1}}, {'rules': ''}, {'rules': 'Text.', 'bonus': {'hpFlat': 1}},
                 {'rules': 'Text.', 'bonuses': {'hpFlat': 'many'}}, {'rules': 'Text.', 'automation': {'execute': 'No'}}]
        for value in cases:
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'local-rules.yaml.*Fixture.*Gift'):
                compile_background(Gift=value)
        with self.assertRaisesRegex(ValueError, 'Fixture.*(root|mixed|beside)'):
            compile_background(Gift={'rules': 'Gain 1 HP.', 'bonuses': {'hpFlat': 1}}, automation={'effects': [{'add': {'hpFlat': 1}}]})

    def test_duplicate_controls_cannot_silently_replace_a_previous_ability(self):
        choice = {'key': 'same', 'label': 'Same', 'type': 'text'}
        with self.assertRaisesRegex(ValueError, 'Fixture.*duplicate choice'):
            compile_background(First={'rules': 'One.', 'automation': {'choices': [choice]}},
                               Second={'rules': 'Two.', 'automation': {'choices': [choice]}})
        with self.assertRaisesRegex(ValueError, 'Fixture.*Second.*repeatLimit'):
            compile_background(First={'rules': 'One.', 'automation': {'repeatLimit': 1}},
                               Second={'rules': 'Two.', 'automation': {'repeatLimit': 2}})

    def test_manual_wrappers_do_not_add_automatic_effects(self):
        entry, result = compile_background(Gift={'rules': 'Follow the table rule.'})
        self.assertEqual(entry['details']['Gift'], 'Follow the table rule.')
        self.assertNotIn(entry['entryId'], result['automation']['sources'])

    def test_existing_text_only_backgrounds_remain_valid(self):
        records, result = compile_entries('backgrounds', [{'name': 'Text-only background', 'details': 'A printed background rule.'}])
        self.assertEqual(records[0]['details'], 'A printed background rule.')
        self.assertNotIn(records[0]['entryId'], result['automation']['sources'])

    def test_additions_with_operational_fields_keep_their_original_boundaries(self):
        entry, result = compile_background(
            First={'rules': 'Learn a spell.', 'bonuses': {'knownSpells': 1}},
            Second={'rules': 'An occult interaction.', 'bonuses': {'castingTradition': 'occult'}})
        self.assertEqual(result['automation']['sources'][entry['entryId']]['effects'], [
            {'add': {'knownSpells': 1}}, {'add': {'castingTradition': 'occult'}}])

    def test_original_character_option_files_are_preserved_outside_published_data(self):
        folder = FIXTURE_ROOT / 'reference/character-options/before-local-effects-2026-12-05'
        manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))
        self.assertEqual(len(manifest['files']), 5)
        self.assertNotIn(FIXTURE_ROOT / 'data', folder.parents)
        for relative, digest in manifest['files'].items():
            self.assertEqual(hashlib.sha256((folder / relative).read_bytes()).hexdigest(), digest, relative)


if __name__ == '__main__':
    unittest.main()
