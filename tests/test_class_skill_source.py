"""Authors can edit a skill and its effects together without breaking tree choices."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib
import re
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules


def compile_skills(skills, **changes):
    feature = {'heading': 'Training', 'view': 'skill-tree',
               'intro': 'At 1st level, choose two skills from this tree.', 'skills': skills, **changes}
    document = {'section': 'classes', 'entries': [{'name': 'Fixture', 'group': 'Base class', 'sections': [feature]}]}
    with TemporaryDirectory() as folder:
        path = Path(folder)
        (path / 'skills.yaml').write_text(yaml.safe_dump(document, sort_keys=False), encoding='utf-8')
        catalog = compile_data(path)
        entry = next(s for s in catalog if s['key'] == 'classes')['entries'][0]
        return entry, compile_character_rules(catalog)


class ClassSkillSourceTests(FixtureTestCase):
    def test_explicit_names_preserve_the_same_tree_rules_ids_and_local_controls(self):
        legacy = [{'rules': 'Armor - Gain +1 AC.', 'bonuses': [{'when': 'armor', 'ac': 1}], 'children': [
            {'rules': 'Heavy armor - Gain 1 Block.', 'bonuses': [{'when': 'medium-or-heavy-armor', 'armorBlock': 1}]}]},
            {'rules': 'Rune - Gain 1 HP.', 'bonuses': {'hpFlat': 1}, 'children': [
                {'rules': 'Rune - Gain 2 HP.', 'bonuses': {'hpFlat': 2}}]}]
        named = deepcopy(legacy)
        def separate(rows):
            for value in rows:
                value['name'], value['rules'] = value['rules'].split(' - ', 1)
                separate(value.get('children', []))
        separate(named)
        before, metadata = compile_skills(legacy)
        after, changed = compile_skills(named)
        self.assertEqual(after, before)
        self.assertEqual(changed, metadata)
        named[0]['bonuses'][0]['ac'] = 3
        _, edited = compile_skills(named)
        option = edited['classes'][0]['features'][0]['choices'][0]['options'][0]
        self.assertEqual(edited['automation']['sources'][option['id']]['effects'][0]['add']['equipmentRules'][0]['effects']['ac'], 3)

    def test_explicit_names_reject_blank_names_or_hidden_branches(self):
        for value in [{'name': '', 'rules': 'A rule.'}, {'name': 'Armor\nOther', 'rules': 'A rule.'},
                      {'name': 'Armor', 'rules': 'A rule.\n  * Hidden - A skill.'}]:
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'skills.yaml.*Training'):
                compile_skills([value])

    def test_old_fighter_source_is_an_intact_non_published_file(self):
        backup = FIXTURE_ROOT / 'reference/classes/fighter-before-local-skills-2026-12-05.yaml'
        record = backup.with_suffix('.txt').read_text(encoding='utf-8')
        expected = re.search(r'SHA-256: ([0-9a-f]{64})', record)[1]
        self.assertEqual(hashlib.sha256(backup.read_bytes()).hexdigest(), expected)
        self.assertNotIn(FIXTURE_ROOT / 'data', backup.parents)
        original = yaml.safe_load(backup.read_text(encoding='utf-8'))
        feature = next(s for s in original['entries'][0]['sections'] if s['heading'] == 'Fighting skills')
        self.assertIn('option_automation', feature)
        self.assertIsInstance(feature['body'], str)
        catalog = compile_data()
        self.assertFalse(any(backup.name in entry['source'] for section in catalog for entry in section['entries']))
        self.assertEqual(sum(entry['name'] == 'Fighter' for section in catalog if section['key'] == 'classes'
                             for entry in section['entries']), 1)

    def test_nested_rules_and_local_bonuses_feed_the_reader_and_character_tree(self):
        skills = [{'rules': 'Armor - Gain +1 AC while armored.', 'bonuses': [{'when': 'armor', 'ac': 1}],
                   'children': [{'rules': 'Heavy armor - Gain 1 Block.',
                                 'bonuses': [{'when': 'medium-or-heavy-armor', 'armorBlock': 1}]}]},
                  {'rules': 'Endurance - Gain 2 HP.', 'bonuses': {'hpFlat': 2}}]
        entry, metadata = compile_skills(skills)
        feature = entry['details']['sections'][0]
        tree = feature['reader_tree']['nodes']
        self.assertEqual([(n['name'], n['parent']) for n in tree], [('Armor', None), ('Heavy armor', 0), ('Endurance', None)])
        options = metadata['classes'][0]['features'][0]['choices'][0]['options']
        self.assertEqual(options[1]['requires'], [options[0]['id']])
        effects = metadata['automation']['sources'][options[0]['id']]['effects']
        self.assertEqual(effects[0]['add']['equipmentRules'][0]['effects']['ac'], 1)
        self.assertEqual(metadata['automation']['sources'][options[2]['id']]['effects'], [{'add': {'hpFlat': 2}}])
        skills[0]['bonuses'][0]['ac'] = 3
        _, changed = compile_skills(skills)
        changed_effects = changed['automation']['sources'][options[0]['id']]['effects']
        self.assertEqual(changed_effects[0]['add']['equipmentRules'][0]['effects']['ac'], 3)
        self.assertNotIn('skills', feature, 'Source-only authoring fields must not leak into reading fields')

    def test_duplicate_names_keep_their_own_controls_and_manual_sublists_are_not_skills(self):
        advanced = {'choices': [{'key': 'target', 'label': 'Target', 'type': 'text'}]}
        entry, metadata = compile_skills([
            {'rules': 'Make do - Create one item:\n * Smith tools - Create a trap.', 'children': [
                {'rules': 'Rune - Gain 1 HP.', 'bonuses': {'hpFlat': 1}, 'automation': deepcopy(advanced), 'children': [
                    {'rules': 'Rune - Gain 2 HP.', 'bonuses': {'hpFlat': 2}, 'automation': deepcopy(advanced)}]}]}])
        nodes = entry['details']['sections'][0]['reader_tree']['nodes']
        self.assertEqual([n['name'] for n in nodes], ['Make do', 'Rune', 'Rune'])
        self.assertIn('Smith tools - Create a trap.', nodes[0]['rules'])
        options = metadata['classes'][0]['features'][0]['choices'][0]['options']
        sources = metadata['automation']['sources']
        self.assertEqual(sources[options[1]['id']]['effects'], [{'add': {'hpFlat': 1}}])
        self.assertEqual(sources[options[2]['id']]['effects'], [{'add': {'hpFlat': 2}}])
        self.assertEqual(sources[options[1]['id']]['choices'][0]['key'], 'target')

    def test_malformed_or_ambiguous_authoring_has_actionable_errors(self):
        cases = [([{'rules': 'Name - Text.', 'bonus': {'hpFlat': 1}}], {}),
                 ([{'rules': 'Name - Text.', 'bonuses': {'hpFlat': 'many'}}], {}),
                 ([{'rules': 'Name - Text.', 'bonuses': [{'when': 'moonlight', 'ac': 1}]}], {}),
                 ([{'rules': 'Name - Text.', 'children': 'Child'}], {}),
                 ([{'rules': 'Name - Text.\n  * Hidden - A skill.'}], {}),
                 ([{'rules': 'Name - Text.'}], {'body': 'Another authoritative body.'}),
                 ([{'rules': 'Name - Text.'}], {'option_automation': {'Name': {'effects': []}}})]
        for skills, changes in cases:
            with self.subTest(skills=skills, changes=changes), self.assertRaisesRegex(ValueError, r'skills.yaml.*(Training|Name)'):
                compile_skills(skills, **changes)


if __name__ == '__main__':
    unittest.main()
