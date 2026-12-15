"""Class option text and sheet effects can be edited in the same YAML entry."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT
from copy import deepcopy
import hashlib
import json
import unittest

from tests.test_source_local_annotations import compile_entries


def compile_feature(feature):
    entries, metadata = compile_entries('classes', [
        {'name': 'Fixture', 'group': 'Base class', 'sections': [feature]}])
    return entries[0], metadata


class ClassAbilitySourceTests(FixtureTestCase):
    def test_named_option_keeps_nested_rule_bullets_with_its_own_bonus(self):
        entry, result = compile_feature({'heading': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
            {'name': 'Whiteflame Secrets', 'rules': 'Gain a benefit.\n* Spark-Sigil - Spend 1 AP.',
             'bonuses': {'hpFlat': 2}},
            {'name': 'Stamina', 'rules': 'Gain 1 rest die.', 'bonuses': {'restDice': 1}}]})
        options = result['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([option['name'] for option in options], ['Whiteflame Secrets', 'Stamina'])
        self.assertIn('Spark-Sigil - Spend 1 AP.', options[0]['details'])
        self.assertEqual(result['automation']['sources'][options[0]['id']]['effects'], [{'add': {'hpFlat': 2}}])
        self.assertEqual(result['automation']['sources'][options[1]['id']]['effects'], [{'add': {'restDice': 1}}])
        self.assertIn('  * Spark-Sigil', entry['details']['sections'][0]['body'])

    def test_flat_options_preserve_printed_text_and_bonus_edits_change_sheet_effects(self):
        intro = 'At 1st level, choose one:\n\n'
        first = '* Stamina - Gain 1 rest die.\n'
        last = '* Tough - Gain 9 HP.'
        feature = {'heading': 'Traits', 'intro': intro, 'options': [
            {'rules': first, 'bonuses': {'restDice': 1}},
            {'rules': last, 'bonuses': {'hpFlat': 9}}]}
        entry, result = compile_feature(feature)
        self.assertEqual(entry['details']['sections'][0], {'heading': 'Traits', 'body': intro + first + last})
        options = result['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([o['name'] for o in options], ['Stamina', 'Tough'])
        self.assertNotIn('requires', options[1], 'A flat menu must not acquire tree prerequisites')
        self.assertEqual(result['automation']['sources'][options[1]['id']]['effects'], [{'add': {'hpFlat': 9}}])
        feature['options'][1]['bonuses']['hpFlat'] = 12
        _, changed = compile_feature(feature)
        self.assertEqual(changed['automation']['sources'][options[1]['id']]['effects'], [{'add': {'hpFlat': 12}}])

    def test_list_follow_up_stays_after_all_options_without_becoming_an_option(self):
        intro = 'At 1st level, choose one:\n\n'
        outro = 'Choose another upgrade at 5th level.'
        feature = {'heading': 'Traits', 'intro': intro, 'options': [
            {'name': 'Stamina', 'rules': 'Gain 1 rest die.', 'bonuses': {'restDice': 1}},
            {'name': 'Tough', 'rules': 'Gain 9 HP.'}], 'outro': outro}
        entry, result = compile_feature(feature)
        section = entry['details']['sections'][0]
        self.assertEqual(section, {'heading': 'Traits', 'body': intro +
            '* Stamina - Gain 1 rest die.\n* Tough - Gain 9 HP.\n\n' + outro})
        options = result['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([option['name'] for option in options], ['Stamina', 'Tough'])
        self.assertNotIn(outro, options[0]['details'])
        self.assertTrue(options[1]['details'].endswith(outro))

    def test_plain_bullets_circles_and_heading_options_keep_their_actual_names(self):
        examples = [('* gain 1 rest die.\n', '* learn something.', 'gain 1 rest die'),
                    ('* The Toad\n* Health - Gain 1 rest die.\n\n', '* The Fox\n* Speed - Walk.', 'The Toad'),
                    ('Specialist - Gain benefits:\n\n* A rest die.\n* More notes.\n\n',
                     'Generalist - Learn something.', 'Specialist')]
        for first, last, expected in examples:
            with self.subTest(expected=expected):
                feature = {'heading': 'Traits', 'intro': 'At 1st level, choose one:\n\n',
                           'options': [{'rules': first, 'bonuses': {'restDice': 1}}, {'rules': last}]}
                if expected == 'gain 1 rest die':
                    feature['choice_layout'] = {'groups': [{'label': 'Choose features', 'count': 1, 'bullets': True}]}
                entry, result = compile_feature(feature)
                self.assertEqual(entry['details']['sections'][0]['body'], feature['intro'] + first + last)
                options = result['classes'][0]['features'][0]['choices'][0]['options']
                option = next(o for o in options if o['name'] == expected)
                self.assertEqual(result['automation']['sources'][option['id']]['effects'], [{'add': {'restDice': 1}}])

    def test_conditional_bonuses_keep_level_upgrades_and_advanced_player_controls(self):
        entry, result = compile_feature({'heading': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
            {'rules': '* King - Gain AC in light or no armor.', 'bonuses': [
                {'when': 'light-or-no-armor', 'ac': 1, 'upgrades': [{'level': 5, 'effects': {'ac': 1}}]}],
             'automation': {'choices': [{'key': 'title', 'label': 'Title', 'type': 'text'}]}}]})
        option = result['classes'][0]['features'][0]['choices'][0]['options'][0]
        source = result['automation']['sources'][option['id']]
        self.assertEqual(source['effects'][0]['add']['equipmentRules'], [
            {'source': 'King', 'when': 'light-or-no-armor', 'effects': {'ac': 1},
             'upgrades': [{'level': 5, 'effects': {'ac': 1}}]}])
        self.assertEqual(source['choices'][0]['key'], 'title')

    def test_feature_and_existing_keyed_options_support_local_bonuses(self):
        entry = {'name': 'Fixture', 'group': 'Base class', 'lvl 1': {
            'Health': {'rules': 'Gain 2 HP.', 'bonuses': {'hpFlat': 2}},
            'Menu': {'desc': 'Choose one.', 'Voices': [{'Soft': {'rules': 'Gain 1 rest die.', 'bonuses': {'restDice': 1}}}]}}}
        records, result = compile_entries('classes', [entry])
        health, menu = result['classes'][0]['features']
        option = menu['choices'][0]['options'][0]
        self.assertEqual(result['automation']['sources'][health['id']]['effects'], [{'add': {'hpFlat': 2}}])
        self.assertEqual(result['automation']['sources'][option['id']]['effects'], [{'add': {'restDice': 1}}])
        self.assertEqual(records[0]['details']['lvl 1']['Health'], 'Gain 2 HP.')
        record, result = compile_feature({'heading': 'Health', 'level': 1, 'body': 'Gain 3 HP.', 'bonuses': {'hpFlat': 3}})
        health = result['classes'][0]['features'][0]
        self.assertEqual(result['automation']['sources'][health['id']]['effects'], [{'add': {'hpFlat': 3}}])
        self.assertNotIn('bonuses', record['details']['sections'][0])

    def test_source_options_cannot_disagree_with_another_body_or_hide_malformed_controls(self):
        good = {'heading': 'Traits', 'intro': 'At 1st level, choose one:\n',
                'options': [{'rules': '* Stamina - Gain 1 rest die.', 'bonuses': {'restDice': 1}}]}
        bad = [dict(good, body='A second body.'), dict(good, skills=[]), dict(good, options=[]),
               dict(good, option_automation={'Stamina': {}})]
        for changes in [{'bonuses': {}}, {'bonuses': {'restDice': 'many'}}, {'bonuses': [{'when': 'moonlight', 'ac': 1}]},
                        {'bonuses': [{'when': 'armor', 'ac': 1, 'upgrades': 'eventually'}]}, {'automaton': {}}]:
            value = deepcopy(good)
            value['options'][0].update(changes)
            bad.append(value)
        for feature in bad:
            with self.subTest(feature=feature), self.assertRaisesRegex(ValueError, r'local-rules.yaml.*(Traits|Stamina)'):
                compile_feature(feature)

    def test_extra_printed_options_cannot_steal_a_later_duplicate_names_bonus(self):
        for extra in ['* Twin - Extra bullet.', '* Other - Extra bullet.', '* Twin']:
            feature = {'heading': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
                {'rules': '* Twin - First.\n' + extra + '\n', 'bonuses': {'hpFlat': 1}},
                {'rules': '* Twin - Second.', 'bonuses': {'hpFlat': 9}}]}
            if extra == '* Twin':
                feature['choice_layout'] = {'groups': [{'label': 'Choose features', 'count': 1, 'bullets': True}]}
            with self.subTest(extra=extra), self.assertRaisesRegex(ValueError, r'Traits.*(separate|one printed option|unique option names)'):
                compile_feature(feature)

    def test_duplicate_options_in_their_own_entries_keep_their_own_bonuses(self):
        _, result = compile_feature({'heading': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
            {'rules': '* Twin - First.', 'bonuses': {'hpFlat': 1}},
            {'rules': '* Twin - Second.', 'bonuses': {'hpFlat': 9}}]})
        options = result['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([result['automation']['sources'][option['id']]['effects'] for option in options],
                         [[{'add': {'hpFlat': 1}}], [{'add': {'hpFlat': 9}}]])

    def test_heading_fragments_cannot_bind_their_bonuses_to_another_fragments_bullets(self):
        for bonus in [{}, {'bonuses': {'hpFlat': 9}}]:
            feature = {'heading': 'Traits', 'intro': 'At 1st level, choose one:\n', 'options': [
                {'rules': 'Specialist - First.\n\n* Tough - Extra bullet.\n'},
                {'rules': 'Tough - Second.', **bonus}]}
            with self.subTest(bonus=bonus), self.assertRaisesRegex(ValueError, r'Traits.*one printed option'):
                compile_feature(feature)

    def test_identical_intro_or_nested_tree_options_cannot_shift_local_bonuses(self):
        cases = [('At 1st level, choose one:\n* Twin - Same.\n', '* Twin - Same.\n'),
                 ('At 1st level, choose one from the tree:\n', '* Twin - Same.\n  * Twin - Same.\n')]
        for intro, first in cases:
            feature = {'heading': 'Traits', 'intro': intro, 'options': [
                {'rules': first, 'bonuses': {'hpFlat': 1}},
                {'rules': '* Twin - Same.', 'bonuses': {'hpFlat': 9}}]}
            with self.subTest(intro=intro), self.assertRaisesRegex(ValueError, r'Traits.*one printed option'):
                compile_feature(feature)

    def test_explicit_layout_literal_routes_can_follow_the_printed_options(self):
        _, result = compile_feature({'heading': 'Traits', 'intro': 'At 1st level, choose one:\n',
            'options': [{'rules': '* Tough - Gain 9 HP.', 'bonuses': {'hpFlat': 9}}],
            'choice_layout': {'groups': [{'label': 'Choose features', 'count': 1, 'options': [{'name': 'Another route'}]}]}})
        options = result['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual([o['name'] for o in options], ['Tough', 'Another route'])

    def test_all_old_class_sources_are_backed_up_with_verified_hashes_outside_published_data(self):
        backup = FIXTURE_ROOT / 'reference/classes/before-local-abilities-2026-12-05'
        manifest = json.loads((backup / 'manifest.json').read_text(encoding='utf-8'))
        self.assertNotIn(FIXTURE_ROOT / 'data', backup.parents)
        self.assertEqual(len(manifest['source_commit']), 40)
        self.assertEqual(len(manifest['files']), 90)
        self.assertEqual(set(manifest['files']), {p.relative_to(backup).as_posix() for p in backup.rglob('*.yaml')})
        for path, digest in manifest['files'].items():
            self.assertEqual(hashlib.sha256((backup / path).read_bytes()).hexdigest(), digest, path)


if __name__ == '__main__':
    unittest.main()
