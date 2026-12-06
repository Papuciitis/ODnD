"""Explicit source menus compile without inventing their numerical capacity."""
from pathlib import Path
import unittest

from odnd.character.character_rules import _choices, compile_character_rules
from odnd.catalog.compiler import compile_data

ROOT = Path(__file__).resolve().parents[1]


class CoreChoiceListTests(unittest.TestCase):
    def test_explicit_learning_count_recognizes_unregistered_special_discoveries(self):
        groups = _choices('unregistered-feature', 'At 6th level, you may learn one special alchemical discovery:\n\n* First discovery - First rules.\n* Second discovery - Second rules.')
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]['count'], 1)
        self.assertEqual([option['name'] for option in groups[0]['options']], ['First discovery', 'Second discovery'])

    def test_available_upgrade_menu_has_no_invented_ordinary_grant(self):
        groups = _choices('unregistered-kit', 'You may modify a kit. Its capacity depends on your intelligence.\n\nThe following upgrades are available:\n\n* First chamber - First rules.\n* Second chamber - Second rules.')
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]['count'], 0)
        self.assertTrue(groups[0]['optional'])
        self.assertNotIn('maxCount', groups[0])
        self.assertEqual(len(groups[0]['options']), 2)

    def test_incidental_learning_and_effect_bullets_are_not_new_choice_lists(self):
        for text in ('You may learn one special discovery from another character.', 'The following upgrades are available:\n* Gain health.\n* Restore a point.'):
            self.assertEqual(_choices('unregistered-prose', text), [])

    def test_either_earlier_upgrade_or_new_method_creates_one_owned_upgrade_list(self):
        body = 'At 6th level, either gain another old upgrade, or learn one secret method from this list:\n\n* First method - First rules.\n* Second method - Second rules.'
        groups = _choices('unregistered-alternative', body)
        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0]['label'], 'Upgrade list')
        self.assertTrue(groups[0]['id'].startswith('unregistered-alternative/'))
        self.assertEqual(groups[0]['count'], 1)

    def test_published_alchemist_menus_retain_all_clear_printed_options(self):
        metadata = compile_character_rules(compile_data(ROOT / 'data'))
        owners = {owner['name']: owner for owner in metadata['archetypes']}
        def feature(owner, name):
            return next(item for item in owners[owner]['features'] if item['name'] == name)
        discoveries = feature('Experimenter', 'Alchemical discoveries')['choices']
        self.assertEqual(len(discoveries), 1)
        self.assertEqual(len(discoveries[0]['options']), 6)
        kit = feature('Mycologist', 'Specialized mycologists kit')['choices']
        self.assertEqual(len(kit), 1)
        self.assertEqual(kit[0]['count'], 0)
        self.assertEqual(len(kit[0]['options']), 6)
        secrets = feature('Soulstone alchemist', 'Soulgem secrets II')['choices']
        self.assertEqual(len(secrets), 1)
        self.assertEqual(secrets[0]['label'], 'Upgrade list')
        self.assertEqual([option['name'] for option in secrets[0]['options'][:3]], ['Soul dust', 'Soul serum', 'Profane bomb'])
        self.assertEqual(len(secrets[0]['options']), 4)
        earlier = feature('Soulstone alchemist', 'Soulgem secrets')['choices'][0]
        self.assertEqual(secrets[0]['options'][-1]['choiceGrants'], [{'groupId': earlier['id'], 'count': 1}])
        self.assertTrue(secrets[0]['options'][-1]['id'].startswith(secrets[0]['id'] + '/'))


if __name__ == '__main__':
    unittest.main()
