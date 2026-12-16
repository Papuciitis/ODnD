"""Local rule annotations keep authored choices and their mechanics together."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules


def compile_entries(section, entries):
    with TemporaryDirectory() as directory:
        path = Path(directory) / 'local-rules.yaml'
        path.write_text(yaml.safe_dump({'section': section, 'entries': entries}, sort_keys=False), encoding='utf-8')
        catalog = compile_data(Path(directory))
        return next(row for row in catalog if row['key'] == section)['entries'], compile_character_rules(catalog)


class SourceLocalAnnotationTests(FixtureTestCase):
    def test_feature_layout_and_literal_option_mechanics_use_the_local_context(self):
        original = 'At 2nd level, choose an extra voice.'
        entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
            {'heading': 'Earlier voices', 'body': 'Choose one:\n* Ring - A chime.\n* Hiss - A whisper.', 'level': 1},
            {'heading': 'Later voice', 'level': 2, 'body': original, 'choice_layout': {'groups': [
                {'label': 'Routes', 'count': 1, 'options': [{'name': 'Another voice', 'automation': {
                    'baseGrants': [{'target': {'feature': 'Earlier voices', 'group': 'Choose features'}, 'count': 1}]}}]}]}}]}
        records, result = compile_entries('classes', [entry])
        earlier, later = result['classes'][0]['features']
        self.assertEqual(len(later['choices']), 1, 'the local layout creates its menu')
        option, = later['choices'][0]['options']
        self.assertEqual(option['choiceGrants'], [{'groupId': earlier['choices'][0]['id'], 'count': 1}])
        self.assertEqual(records[0]['details']['sections'][1], {'heading': 'Later voice', 'level': '2', 'body': original})

    def test_scalar_list_and_mapping_option_rules_retain_their_exact_printed_shape(self):
        bodies = ['A short rule.', ['First paragraph.', 'Second paragraph.'], {'desc': 'An introduction.', 'Rider': 'Original rider.'}]
        original = {'desc': 'Choose one.', 'Voices': [{'Voice '+str(i): body} for i, body in enumerate(bodies)]}
        local = deepcopy(original)
        for i, body in enumerate(bodies):
            local['Voices'][i]['Voice '+str(i)] = {'rules': body, 'automation': {'effects': [{'add': {'restDice': i+1}}]}}
        records, result = compile_entries('classes', [{'name': 'Renamed bell keeper', 'group': 'Base class', 'lvl 1': {'Voices': local}}])
        self.assertEqual(records[0]['details']['lvl 1']['Voices'], original)
        options = result['classes'][0]['features'][0]['choices'][0]['options']
        for i, option in enumerate(options):
            self.assertEqual(option['details'], bodies[i])
            self.assertEqual(result['automation']['sources'][option['id']]['effects'], [{'add': {'restDice': i+1}}])

    def test_plain_sentence_options_and_direct_race_traits_keep_their_own_mechanics(self):
        entry = {'name': 'Renamed ancestry', 'traits': [
            {'name': 'First gift', 'description': 'Gain a little health.', 'automation': {'effects': [{'add': {'hpFlat': 2}}]}},
            {'name': 'Voices', 'description': 'Choose one.', 'minitrait_list': [
                {'rules': '-5 ft movement speed', 'automation': {'effects': [{'add': {'speed': -5}}]}},
                {'Soft': {'rules': 'Original soft sound.', 'automation': {'effects': [{'add': {'restDice': 1}}]}}}]}]}
        records, result = compile_entries('races', [entry])
        first, choices = result['races'][0]['traits']
        self.assertIn(first['id'], result['automation']['sources'], 'local trait mechanics are attached')
        self.assertEqual(result['automation']['sources'][first['id']]['effects'], [{'add': {'hpFlat': 2}}])
        options = choices['choices'][0]['options']
        self.assertEqual([o['name'] for o in options], ['-5 ft movement speed', 'Soft'])
        self.assertEqual(records[0]['details']['traits'][1]['minitrait_list'], ['-5 ft movement speed', {'Soft': 'Original soft sound.'}])
        self.assertEqual(result['automation']['sources'][options[0]['id']]['effects'], [{'add': {'speed': -5}}])

    def test_recurring_local_layouts_and_copied_pairs_inherit_the_original_mechanics(self):
        gift = {'rules': 'A useful gift.', 'automation': {'effects': [{'add': {'restDice': 1}}]}}
        entry = {'name': 'Unregistered keeper', 'group': 'Base class', 'lvl 1': {'Terms': {
            'desc': 'Choose one of each.', 'Costs': ['Pay'], 'Gifts': [{'Receive': gift}],
            'choice_layout': {'groups': [{'label': 'Costs', 'paired': True}, {'label': 'Gifts', 'paired': True}]}}},
            'lvl 3': {'More': {'rules': 'At 3rd and 6th level, take another.', 'choice_layout': {'allLevels': True, 'groups': [
                {'label': group, 'count': 1, 'paired': True, 'copyFrom': {'feature': 'Terms', 'group': group}} for group in ['Costs', 'Gifts']]}}}}
        _, result = compile_entries('classes', [entry])
        terms, *copies = result['classes'][0]['features']
        source = terms['choices'][1]['options'][0]
        self.assertEqual([feature['level'] for feature in copies], [3, 6])
        for feature in copies:
            copy = feature['choices'][1]['options'][0]
            self.assertEqual(copy['automationId'], source['automationId'])

    def test_local_and_separate_declarations_cannot_attach_twice(self):
        entry = {'name': 'Duplicated cantor', 'group': 'Base class', 'lvl 1': {'Gift': {
            'rules': 'Gift text.', 'automation': {'effects': [{'add': {'hpFlat': 1}}]}}},
            'automation_rules': [{'feature': 'Gift', 'level': 1, 'mechanics': {'effects': [{'add': {'hpFlat': 2}}]}}]}
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            compile_entries('classes', [entry])

    def test_malformed_wrappers_report_the_local_source_and_option(self):
        for bad in [{'automation': {'effects': []}}, {'rules': 'Text', 'automation': {}, 'typo': 1},
                    {'rules': [], 'automation': {}}, {'rules': 'Text', 'automation': {'execute': 'No'}}]:
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*(Voice|Voices)'):
                compile_entries('classes', [{'name': 'Bad singer', 'group': 'Base class', 'lvl 1': {'Voices': {
                    'desc': 'Choose one.', 'Voices': [{'Voice': bad}]}}}])

    def test_owner_level_automation_and_unannotated_rules_remain_unchanged(self):
        entry = {'name': 'Ancestry', 'traits': [{'name': 'Ordinary', 'description': 'Literal prose.'}],
                 'automation': {'effects': [{'add': {'hpFlat': 1}}]}}
        records, result = compile_entries('races', [entry])
        self.assertEqual(records[0]['details']['traits'], entry['traits'])
        self.assertEqual(len(result['races'][0]['traits']), 2)

    def test_an_unannotated_section_does_not_acquire_an_empty_body(self):
        sections = [{'heading': 'Literal heading'}]
        records, _ = compile_entries('classes', [{'name': 'Unchanged singer', 'group': 'Base class', 'sections': sections}])
        self.assertEqual(records[0]['details']['sections'], sections)

    def test_repeated_headings_use_their_local_level_without_another_selector(self):
        entry = {'name': 'Echo keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Echo', 'level': level, 'body': 'Choose one:\n* Ring - A chime.',
             'choice_layout': {'groups': [{'label': 'Choose features', 'count': count}]}}
            for level, count in [(2, 1), (4, 2)]]}
        try:
            _, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'The local levels must distinguish repeated headings: {error}')
        self.assertEqual([(f['level'], f['choices'][0]['count']) for f in result['classes'][0]['features']], [(2, 1), (4, 2)])

    def test_duplicate_layouts_and_mixed_rule_wrappers_fail_locally(self):
        feature = {'heading': 'Voice', 'level': 1, 'body': 'Choose one:\n* Ring - A chime.',
                   'choice_layout': {'groups': [{'label': 'Choose features', 'count': 1}]}}
        entry = {'name': 'Duplicate singer', 'group': 'Base class', 'sections': [feature],
                 'choice_layouts': [{'feature': 'Voice', 'groups': [{'label': 'Choose features', 'count': 1}]}]}
        with self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*duplicate'):
            compile_entries('classes', [entry])
        for body in [{'rules': 'Text', 'automation': {}, 'description': 'Mixed'},
                     {'rules': 'Text', 'choice_layout': {'feature': 'Other', 'groups': []}}]:
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*Voice'):
                compile_entries('classes', [{'name': 'Mixed singer', 'group': 'Base class', 'lvl 1': {'Voice': body}}])

    def test_a_local_layout_cannot_select_another_occurrences_level(self):
        entry = {'name': 'Echo keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Voice', 'level': 2, 'body': 'Choose one:\n* Ring - A chime.',
             'choice_layout': {'level': 4, 'groups': [{'label': 'Choose features', 'count': 1}]}},
            {'heading': 'Voice', 'level': 4, 'body': 'Choose one:\n* Hiss - A whisper.'}]}
        with self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*Voice.*level'):
            compile_entries('classes', [entry])

    def test_recurring_literal_options_attach_to_every_actual_layout_occurrence(self):
        entry = {'name': 'Echo keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Echo', 'body': 'At 2nd and 5th level, gain another voice.',
             'choice_layout': {'allLevels': True, 'groups': [{'label': 'Voices', 'count': 1, 'options': [
                 {'name': 'Ring', 'automation': {'effects': [{'add': {'restDice': 1}}]}}]}]}},
            {'heading': 'Unrelated', 'level': 3, 'body': 'Other printed rules.'}]}
        try:
            _, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'The recurring layout must attach each literal option: {error}')
        echoes = [feature for feature in result['classes'][0]['features'] if feature['name'] == 'Echo']
        self.assertEqual([feature['level'] for feature in echoes], [2, 5])
        sources = result['automation']['sources']
        for feature in echoes:
            option = feature['choices'][0]['options'][0]
            self.assertIn(option['id'], sources, 'every recurring option owns its mechanics')
            self.assertEqual(option['automationId'], option['id'])
            self.assertEqual(sources[option['id']]['effects'], [{'add': {'restDice': 1}}])
        self.assertEqual(len(sources), 2)

    def test_an_unlevelled_local_layout_cannot_retarget_another_heading(self):
        entry = {'name': 'Echo keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Echo', 'body': 'An opening rule.', 'choice_layout': {'level': 4, 'groups': [
                {'label': 'Routes', 'count': 1, 'options': [{'name': 'Ring', 'automation': {
                    'effects': [{'add': {'hpFlat': 2}}]}}]}]}},
            {'heading': 'Echo', 'level': 4, 'body': 'A different rule.'}]}
        with self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*Echo.*level'):
            compile_entries('classes', [entry])

    def test_an_option_annotation_cannot_borrow_a_matching_option_from_another_heading(self):
        bell = {'rules': 'A soft sound.', 'automation': {'effects': [{'add': {'hpFlat': 2}}]}}
        entry = {'name': 'Echo keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Echo', 'body': {'desc': 'An opening rule without a choice.', 'Voices': [{'Bell': bell}]}},
            {'heading': 'Echo', 'level': 4, 'body': {'desc': 'Choose one.', 'Voices': [{'Bell': 'A different sound.'}]}}]}
        with self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*Echo.*Bell'):
            compile_entries('classes', [entry])

    def test_all_levels_literal_mechanics_include_real_fallback_and_explicit_rows(self):
        layout = {'allLevels': True, 'groups': [{'label': 'Voices', 'count': 1, 'options': [
            {'name': 'Ring', 'automation': {'effects': [{'add': {'hpFlat': 2}}]}}]}]}
        entry = {'name': 'Echo keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Echo', 'body': 'An opening rule.', 'choice_layout': layout},
            {'heading': 'Echo', 'level': 4, 'body': 'A later rule.'}]}
        try:
            _, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'Both actual layout occurrences need their own mechanics: {error}')
        features = result['classes'][0]['features']
        self.assertEqual([feature['level'] for feature in features], [1, 4])
        for feature in features:
            option = feature['choices'][0]['options'][0]
            self.assertEqual(result['automation']['sources'][option['id']]['effects'], [{'add': {'hpFlat': 2}}])

    def test_archetype_local_layout_uses_actual_parent_fallback_not_private_progression(self):
        parent = {'name': 'Keeper', 'group': 'Base class', 'sections': [
            {'heading': 'First archetype', 'level': 3, 'body': 'Choose an archetype.'}]}
        child = {'name': 'Bell keeper', 'group': 'Keeper archetype', 'sections': [
            {'heading': 'Progression', 'body': {'columns': ['Level', 'Features'], 'rows': [[3, 'Echo'], [7, 'Echo']]}},
            {'heading': 'Echo', 'body': 'An opening rule.', 'choice_layout': {'allLevels': True, 'groups': [
                {'label': 'Voices', 'count': 1, 'options': [{'name': 'Ring', 'automation': {
                    'effects': [{'add': {'hpFlat': 2}}]}}]}]}}]}
        try:
            _, result = compile_entries('classes', [parent, child])
        except ValueError as error:
            self.fail(f'The actual archetype feature must own the local option: {error}')
        features = result['archetypes'][0]['features']
        self.assertEqual([feature['level'] for feature in features], [3])
        option = features[0]['choices'][0]['options'][0]
        self.assertEqual(result['automation']['sources'][option['id']]['effects'], [{'add': {'hpFlat': 2}}])

    def test_shared_yaml_bodies_and_lists_keep_each_occurrences_annotations(self):
        shared = {'desc': 'Choose one.', 'Voices': [{'Bell': {'rules': 'A soft sound.',
                  'automation': {'effects': [{'add': {'hpFlat': 2}}]}}}]}
        entry = {'name': 'Bell keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Wood', 'level': 1, 'body': shared}, {'heading': 'Metal', 'level': 4, 'body': shared}]}
        _, result = compile_entries('classes', [entry])
        for feature in result['classes'][0]['features']:
            option = feature['choices'][0]['options'][0]
            self.assertIn(option['id'], result['automation']['sources'], 'each aliased body owns its mechanics')
        shared_options = shared['Voices']
        body = {'desc': 'Choose one.', 'Wood': shared_options, 'Metal': shared_options}
        _, result = compile_entries('classes', [{'name': 'Bell keeper', 'group': 'Base class', 'lvl 1': {'Voices': body}}])
        for group in result['classes'][0]['features'][0]['choices']:
            self.assertIn(group['options'][0]['id'], result['automation']['sources'], 'each aliased list owns its mechanics')

    def test_a_bad_existing_layout_container_keeps_its_source_error(self):
        entry = {'name': 'Bell keeper', 'group': 'Base class', 'choice_layouts': 'misspelling', 'sections': [
            {'heading': 'Voices', 'body': 'Choose one:\n* Bell - A soft sound.',
             'choice_layout': {'groups': [{'label': 'Choose features', 'count': 1}]}}]}
        with self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*choice_layouts.*list'):
            compile_entries('classes', [entry])

    def test_published_catalog_has_no_temporary_positions_and_roundtrips(self):
        entry = {'name': 'Bell keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Voice', 'body': 'Choose one:\n* Bell - A soft sound.', 'choice_layout': {
                'groups': [{'label': 'Choose features', 'count': 1}]}, 'automation': {
                    'effects': [{'add': {'restDice': 1}}]}}]}
        records, result = compile_entries('classes', [entry])
        serialized = json.dumps(records)
        self.assertNotIn('_localAnnotations', serialized)
        self.assertNotIn('position', serialized)
        copied = [{'key': 'classes', 'entries': json.loads(serialized)}]
        self.assertEqual(compile_character_rules(copied), result)
        self.assertEqual(compile_character_rules(copied), result)

    def test_ordinary_bonus_keeps_the_owning_container_level_when_prose_mentions_a_later_benefit(self):
        entry = {'name': 'Gift keeper', 'group': 'Base class', 'lvl 1': {'Gift': {
            'rules': 'Your maximum HP permanently increases by 2. At 6th level you also learn Sylvan.',
            'automation': {'effects': [{'add': {'hpFlat': 2}}]}}}}
        _, result = compile_entries('classes', [entry])
        features = result['classes'][0]['features']
        self.assertEqual([feature['level'] for feature in features], [1, 6])
        sources = result['automation']['sources']
        for level in range(1, 7):
            total = sum(effect.get('add', {}).get('hpFlat', 0) for feature in features
                        if feature['level'] <= level for effect in sources.get(feature['id'], {}).get('effects', []))
            self.assertEqual(total, 2, f'the original permanent bonus is applied once at level {level}')
        self.assertNotIn(features[1]['id'], sources)

    def test_ordinary_option_bonus_keeps_the_owning_container_level(self):
        entry = {'name': 'Gift keeper', 'group': 'Base class', 'lvl 1': {'Gift': {
            'desc': 'Choose one. At 6th level you also learn Sylvan.', 'Gifts': [{'Health': {
                'rules': 'Your maximum HP permanently increases by 2.',
                'automation': {'effects': [{'add': {'hpFlat': 2}}]}}}]}}}
        _, result = compile_entries('classes', [entry])
        features = result['classes'][0]['features']
        self.assertEqual([feature['level'] for feature in features], [1, 6])
        sources = result['automation']['sources']
        for level in range(1, 7):
            selected = [feature['choices'][0]['options'][0] for feature in features if feature['level'] <= level]
            total = sum(effect.get('add', {}).get('hpFlat', 0) for option in selected
                        for effect in sources.get(option['id'], {}).get('effects', []))
            self.assertEqual(total, 2, f'the selected option bonus is applied once at level {level}')

    def test_ordinary_layout_defaults_to_its_container_despite_a_later_prose_level(self):
        entry = {'name': 'Gift keeper', 'group': 'Base class', 'lvl 1': {'Gift': {
            'rules': 'Your maximum HP permanently increases by 2. At 6th level you also learn Sylvan.',
            'choice_layout': {'groups': [{'label': 'Gifts', 'count': 1, 'options': [{'name': 'Health',
                'automation': {'effects': [{'add': {'hpFlat': 2}}]}}]}]}}}}
        try:
            _, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'The source already provides its owning level: {error}')
        first, later = result['classes'][0]['features']
        self.assertEqual([first['level'], later['level']], [1, 6])
        self.assertEqual(len(first['choices']), 1)
        self.assertEqual(later['choices'], [])
        self.assertEqual(len(result['automation']['sources']), 1)

    def test_option_map_uses_renamed_printed_options_and_publishes_the_resolved_group(self):
        printed = 'Choose one:\n\n* Chime - A renamed gift.\n* Hiss - Another gift.'
        entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'lvl 2': {'Voices': {
            'rules': printed, 'option_automation': {'Chime': {'effects': [{'add': {'restDice': 3}}]}}}}}
        try:
            records, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'A local option map must use the existing rule wrapper: {error}')
        feature, = result['classes'][0]['features']
        chime, hiss = feature['choices'][0]['options']
        sources = result['automation']['sources']
        self.assertIn(chime['id'], sources, 'the printed option owns its local mechanics')
        self.assertEqual(sources[chime['id']]['effects'], [{'add': {'restDice': 3}}])
        self.assertNotIn(hiss['id'], sources)
        self.assertEqual(records[0]['details']['lvl 2']['Voices'], printed)
        self.assertEqual(records[0]['automationRules'][0]['select'], {
            'feature': 'Voices', 'level': 2, 'group': 'Choose features', 'option': 'Chime'})
        self.assertNotIn('option_automation', json.dumps(records))

    def test_option_map_finds_the_unique_name_across_structured_groups(self):
        body = {'desc': 'Choose one.', 'Costs': ['Silence'], 'Gifts': [{'Chime': 'A soft sound.'}],
                'option_automation': {'Chime': {'effects': [{'add': {'hpFlat': 2}}]}}}
        records, result = compile_entries('classes', [
            {'name': 'Unregistered keeper', 'group': 'Base class', 'lvl 1': {'Terms': body}}])
        gifts = result['classes'][0]['features'][0]['choices'][1]
        option, = gifts['options']
        self.assertIn(option['id'], result['automation']['sources'])
        self.assertEqual(records[0]['automationRules'][0]['select']['group'], 'Gifts')
        self.assertEqual(records[0]['details']['lvl 1']['Terms'], {
            'desc': 'Choose one.', 'Costs': ['Silence'], 'Gifts': [{'Chime': 'A soft sound.'}]})

    def test_option_map_rejects_duplicate_names_across_groups_and_tree_nodes(self):
        bodies = [
            {'desc': 'Choose one.', 'First': ['Chime'], 'Second': ['Chime']},
            'Choose one from the skill tree:\n* Chime - First node.\n  * Chime - Second node.',
        ]
        for body in bodies:
            with self.subTest(body=body), self.assertRaisesRegex(ValueError, 'Voices.*Chime.*found 2'):
                compile_entries('classes', [{'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
                    {'heading': 'Voices', 'level': 1, 'body': body,
                     'option_automation': {'Chime': {'effects': [{'add': {'restDice': 1}}]}}}]}])

    def test_option_map_cannot_borrow_a_matching_option_from_another_level(self):
        entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
            {'heading': 'Voices', 'level': 1, 'body': 'Choose one:\n* Hiss - An earlier gift.',
             'option_automation': {'Chime': {'effects': [{'add': {'restDice': 1}}]}}},
            {'heading': 'Voices', 'level': 4, 'body': 'Choose one:\n* Chime - A later gift.'}]}
        with self.assertRaisesRegex(ValueError, 'Voices.*Chime.*found 0'):
            compile_entries('classes', [entry])

    def test_option_map_rejects_malformed_names_mechanics_and_duplicate_declarations(self):
        for annotations in [[], {'': {'effects': []}}, {'Chime': {'execute': 'No'}}]:
            with self.subTest(annotations=annotations), self.assertRaisesRegex(ValueError, 'Voices'):
                compile_entries('classes', [{'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
                    {'heading': 'Voices', 'level': 1, 'body': 'Choose one:\n* Chime - A gift.',
                     'option_automation': annotations}]}])
        for other in ['legacy', 'local']:
            entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
                {'heading': 'Voices', 'level': 1, 'body': 'Choose one:\n* Chime - A gift.',
                 'option_automation': {'Chime': {'effects': [{'add': {'restDice': 1}}]}}}]}
            if other == 'legacy':
                entry['automation_rules'] = [{'feature': 'Voices', 'level': 1, 'option': 'Chime',
                                             'mechanics': {'effects': [{'add': {'restDice': 2}}]}}]
            else:
                entry['sections'][0]['body'] = {'desc': 'Choose one.', 'Gifts': [{'Chime': {
                    'rules': 'A gift.', 'automation': {'effects': [{'add': {'restDice': 2}}]}}}]}
            with self.subTest(other=other), self.assertRaisesRegex(ValueError, 'duplicate'):
                compile_entries('classes', [entry])

    def test_option_map_uses_layout_options_and_copied_groups_inherit_the_same_mechanics(self):
        entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
            {'heading': 'Voices', 'level': 1, 'body': 'A printed voice list:\n* Chime - A soft sound.',
             'option_automation': {'Chime': {'effects': [{'add': {'restDice': 2}}]}},
             'choice_layout': {'groups': [{'label': 'Tones', 'count': 1, 'bullets': True}]}},
            {'heading': 'Echoes', 'level': 3, 'body': 'Choose another voice.', 'choice_layout': {'groups': [
                {'label': 'Echoes', 'count': 1, 'copyFrom': {'feature': 'Voices', 'group': 'Tones'}}]}}]}
        records, result = compile_entries('classes', [entry])
        original, copy = [feature['choices'][0]['options'][0] for feature in result['classes'][0]['features']]
        self.assertIn(original['id'], result['automation']['sources'])
        self.assertEqual(copy['automationId'], original['id'])
        self.assertEqual(result['automation']['sources'][copy['automationId']]['effects'], [{'add': {'restDice': 2}}])
        self.assertEqual(records[0]['automationRules'][0]['select']['group'], 'Tones')

    def test_option_map_keeps_its_owning_level_when_an_all_levels_layout_recurs(self):
        entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'lvl 1': {'Voices': {
            'rules': 'Choose one:\nAt 6th level you also learn Sylvan.\n* Chime - A gift.',
            'option_automation': {'Chime': {'effects': [{'add': {'hpFlat': 2}}]}},
            'choice_layout': {'allLevels': True, 'groups': [
                {'label': 'Tones', 'count': 1, 'bullets': True}]}}}}
        try:
            records, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'The map has an explicit owning level: {error}')
        first, later = result['classes'][0]['features']
        self.assertEqual([first['level'], later['level']], [1, 6])
        sources = result['automation']['sources']
        self.assertIn(first['choices'][0]['options'][0]['id'], sources)
        self.assertNotIn(later['choices'][0]['options'][0]['id'], sources)
        self.assertEqual(records[0]['automationRules'][0]['select']['level'], 1)

    def test_shared_yaml_option_maps_are_independent_at_each_source_occurrence(self):
        shared = {'rules': 'Choose one:\n* Chime - A gift.',
                  'option_automation': {'Chime': {'effects': [{'add': {'restDice': 2}}]}}}
        entry = {'name': 'Unregistered cantor', 'group': 'Base class', 'sections': [
            {'heading': 'Wood', 'level': 1, 'body': shared}, {'heading': 'Metal', 'level': 2, 'body': shared}]}
        try:
            records, result = compile_entries('classes', [entry])
        except ValueError as error:
            self.fail(f'Shared source bodies must keep independent option maps: {error}')
        for feature in result['classes'][0]['features']:
            option, = feature['choices'][0]['options']
            self.assertIn(option['id'], result['automation']['sources'])
            self.assertEqual(result['automation']['sources'][option['id']]['effects'], [{'add': {'restDice': 2}}])
        self.assertEqual([row['body'] for row in records[0]['details']['sections']], [shared['rules'], shared['rules']])

    def test_unlevelled_ordinary_recurring_annotations_fail_instead_of_broadcasting(self):
        entry = {'name': 'Gift keeper', 'group': 'Base class', 'sections': [
            {'heading': 'Gift', 'body': {'rules': 'At 2nd and 5th level, gain a benefit.',
             'automation': {'effects': [{'add': {'hpFlat': 2}}]}}}]}
        with self.assertRaisesRegex(ValueError, 'local-rules.yaml:.*Gift.*(owning|ambiguous)'):
            compile_entries('classes', [entry])


if __name__ == '__main__':
    unittest.main()
