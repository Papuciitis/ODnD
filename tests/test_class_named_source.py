"""Name-first authoring restores the same published rules, choices and effects."""

from tests.fixture_data import FixtureTestCase
from copy import deepcopy
import unittest

from tests.test_source_local_annotations import compile_entries


def compile_class(**details):
    entries, metadata = compile_entries('classes', [{'name': 'Fixture', 'group': 'Base class', **details}])
    return entries[0], metadata


class ClassNamedSourceTests(FixtureTestCase):
    def test_named_flat_options_and_sections_preserve_rules_ids_and_bonus_edits(self):
        legacy = {'heading': 'Traits', 'intro': 'At 1st level, choose one:\n\n', 'options': [
            {'rules': '* Tough - Gain 9 HP.\n', 'bonuses': {'hpFlat': 9}}, {'rules': '* Swift - Walk faster.'}]}
        named = {'name': 'Traits', 'intro': legacy['intro'], 'options': [
            {'name': 'Tough', 'rules': 'Gain 9 HP.\n', 'bonuses': {'hpFlat': 9}},
            {'name': 'Swift', 'rules': 'Walk faster.'}]}
        self.assertEqual(compile_class(sections=[legacy]), compile_class(sections=[named]))
        named['options'][0]['bonuses']['hpFlat'] = 12
        _, metadata = compile_class(sections=[named])
        option = metadata['classes'][0]['features'][0]['choices'][0]['options'][0]
        self.assertEqual(metadata['automation']['sources'][option['id']]['effects'], [{'add': {'hpFlat': 12}}])

    def test_heading_group_and_sentence_options_retain_exact_printed_shape(self):
        cases = [('heading', 'Specialist', 'Gain benefits:\n* A rest die.\n\n', 'Specialist - Gain benefits:\n* A rest die.\n\n'),
                 ('group', 'The Toad', '* Health - Gain 1 rest die.\n\n', '* The Toad\n* Health - Gain 1 rest die.\n\n'),
                 ('text', 'gain 1 rest die', 'gain 1 rest die.\n', '* gain 1 rest die.\n')]
        for style, name, rule, original in cases:
            with self.subTest(style=style):
                feature = {'name': 'Traits', 'intro': 'At 1st level, choose one:\n\n', 'options': [
                    {'name': name, 'rules': rule, 'format': style, 'bonuses': {'restDice': 1}}]}
                if style == 'text':
                    feature['choice_layout'] = {'groups': [{'label': 'Choose features', 'count': 1, 'bullets': True}]}
                legacy = deepcopy(feature)
                legacy['heading'] = legacy.pop('name')
                legacy['options'] = [{'rules': original, 'bonuses': {'restDice': 1}}]
                self.assertEqual(compile_class(sections=[feature]), compile_class(sections=[legacy]))

    def test_named_level_features_and_group_entries_restore_mapping_and_list_shapes(self):
        old = {'lvl 1': {'Voices': {'desc': 'Choose one.', 'Named': [
            {'Soft': {'rules': ['First line.', 'Second line.'], 'bonuses': {'restDice': 1}}}],
            'Other': {'Loud': {'rules': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}}}, 'Sentences': ['Learn something.']}}}
        new = {'lvl 1': [{'name': 'Voices', 'rules': {'desc': 'Choose one.',
            'Named': [{'name': 'Soft', 'rules': ['First line.', 'Second line.'], 'bonuses': {'restDice': 1}}],
            'Other': {'entries': [{'name': 'Loud', 'rules': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}}]},
            'Sentences': [{'name': 'Learn something.', 'rules': 'Learn something.', 'format': 'text'}]}}]}
        self.assertEqual(compile_class(**old), compile_class(**new))

    def test_named_sections_with_direct_bonuses_and_tables_restore_existing_fields(self):
        old = [{'heading': 'Health', 'level': 1, 'body': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}},
               {'heading': 'Progression', 'body': {'columns': ['Level', 'Features'], 'rows': [['1', 'Health']]}}]
        new = [{'name': row['heading'], 'rules': row['body'], **{k: v for k, v in row.items() if k not in {'heading', 'body'}}} for row in old]
        self.assertEqual(compile_class(sections=old), compile_class(sections=new))

    def test_nested_skills_without_a_reader_view_keep_the_native_builder_tree(self):
        before = compile_class(sections=[{'heading': 'Tree', 'body': 'At 1st level, choose one from the tree.\n\n* Armor - Protect.\n  * Heavy - Improve.'}])
        after = compile_class(sections=[{'name': 'Tree', 'intro': 'At 1st level, choose one from the tree.', 'skills': [
            {'name': 'Armor', 'rules': 'Protect.', 'children': [{'name': 'Heavy', 'rules': 'Improve.'}]}]}])
        self.assertEqual(after, before)
        self.assertNotIn('reader_tree', after[0]['details']['sections'][0])

    def test_heading_tree_roots_and_general_outro_keep_feature_level_notes(self):
        intro = 'At 5th level, choose one from the tree:'
        outro = 'Also, At 6th level choose three more upgrades.'
        before = compile_class(sections=[{'heading': 'Tree', 'body': intro + '\n\nHunting - Focus.\n  * Guidance - Lead.\n\n' + outro}])
        after = compile_class(sections=[{'name': 'Tree', 'intro': intro, 'root_format': 'heading', 'outro': outro,
            'skills': [{'name': 'Hunting', 'rules': 'Focus.', 'children': [{'name': 'Guidance', 'rules': 'Lead.'}]}]}])
        self.assertEqual(after, before)
        self.assertIn({'levels': [6], 'text': outro}, after[1]['classes'][0]['features'][0]['levelNotes'])

    def test_ambiguous_names_formats_and_duplicate_containers_fail_locally(self):
        cases = [dict(sections=[{'name': 'Traits', 'heading': 'Other', 'rules': 'Text.'}]),
                 dict(sections=[{'name': 'Traits', 'rules': 'Text.', 'body': 'Other.'}]),
                 {'lvl 1': [{'name': 'Traits', 'rules': 'One.'}, {'name': 'Traits', 'rules': 'Two.'}]},
                 {'lvl 1': [{'name': 'Traits', 'rules': {'desc': 'Choose one.', 'Options': {'entries': [
                     {'name': 'Same', 'rules': 'One.'}, {'name': 'Same', 'rules': 'Two.'}]}}}]},
                 {'lvl 1': [{'name': 'Traits', 'rules': {'desc': 'Choose one.', 'Options': [{'name': 'Missing'}]}}]},
                 {'lvl 1': [{'name': 'Traits', 'rules': {'desc': 'Choose one.', 'Options': {'entries': [{'name': 'Missing'}]}}}]},
                 dict(sections=[{'name': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
                     {'name': 'Wrong', 'rules': 'Actual.', 'format': 'text', 'bonuses': {'hpFlat': 1}}]}]),
                 dict(sections=[{'name': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
                     {'name': 'Name', 'rules': 'Rule.', 'format': 'unknown'}]}])]
        for details in cases:
            with self.subTest(details=details), self.assertRaisesRegex(ValueError, 'local-rules.yaml.*Fixture'):
                compile_class(**details)


if __name__ == '__main__':
    unittest.main()
