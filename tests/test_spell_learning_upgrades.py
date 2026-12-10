"""Printed level lists and learn-time choices grant the stated upgrade picks."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml

from odnd.character.character_rules import compile_character_rules
from tests.fixture_data import FixtureTestCase, compile_fixture_data


def compile_intro(intro, *, unlock=None):
    meta = {'name': 'Techniques', 'id': 'techniques', 'desc': intro}
    if unlock:
        meta['unlock'] = unlock
    entry = {
        'name': 'Synthetic invocation', 'id': 'synthetic_invocation',
        'group': 'arcane', 'lvl': 2, 'types': ['evocation'],
        'effect': 'Conjure a harmless light.',
        'upgrades': {
            'meta': meta,
            'items': [{'name': 'Steady light', 'id': 'steady', 'desc': 'Keep the light steady.'}],
        },
    }
    with TemporaryDirectory() as directory:
        root = Path(directory)
        (root / 'spells.yaml').write_text(
            yaml.safe_dump({'section': 'spells', 'entries': [entry]}, sort_keys=False),
            encoding='utf-8',
        )
        catalog = compile_fixture_data(root)
    profile, = compile_character_rules(catalog)['spellProgressions']
    return profile


class SpellLearningUpgradeTests(FixtureTestCase):
    def test_explicit_level_lists_include_unadorned_final_number(self):
        profile = compile_intro('At 3rd, 6th, 9th, and 12 lvl, choose an upgrade:')
        self.assertEqual(profile['levels'], [3, 6, 9, 12])

    def test_explicit_plain_character_level_lists_do_not_include_choice_count(self):
        profile = compile_intro('At 2, 5, and 8 character levels, pick 1 upgrade:')
        self.assertEqual(profile['levels'], [2, 5, 8])

    def test_plain_single_level_is_recognized_with_full_level_word(self):
        profile = compile_intro('At level 4, choose an upgrade.')
        self.assertEqual(profile['levels'], [4])

    def test_learning_choice_grants_one_pick(self):
        for intro in [
            'As variations exist, pick one upgrade when learning this spell:',
            'When you learn this spell, choose an upgrade.',
        ]:
            with self.subTest(intro=intro):
                profile = compile_intro(intro)
                self.assertEqual(profile['levels'], [1])
                self.assertEqual(profile['automatic'], [])

    def test_other_numbers_do_not_create_character_level_picks(self):
        profile = compile_intro('With a +7 bonus, choose 1 upgrade to extend the light by 20 feet.')
        self.assertEqual(profile['levels'], [])

    def test_spell_slot_level_choices_do_not_create_character_level_picks(self):
        for intro in [
            'At 3rd and 6th spell slot levels, choose an upgrade.',
            'At 3, 6, and 9 spell levels, choose an upgrade.',
            'At spell slot lvl 3, choose an upgrade.',
            'At spell lvls 3 and 6, choose an upgrade.',
        ]:
            with self.subTest(intro=intro):
                self.assertEqual(compile_intro(intro)['levels'], [])

    def test_skill_unlock_remains_the_only_schedule(self):
        unlock = {'skill': 'Religion', 'bonuses': [7, 10, 13]}
        profile = compile_intro('At 2, 5, and 8 levels, choose an upgrade.', unlock=unlock)
        self.assertEqual(profile['levels'], [])
        self.assertEqual(profile['skillUnlock'], unlock)

    def test_existing_ordinal_and_those_levels_schedules_are_preserved(self):
        for intro in [
            'At 2nd, 5th, and 8th level, choose an upgrade.',
            'At 2nd, 5th, and 8th level, the light brightens. At those levels, choose an upgrade.',
        ]:
            with self.subTest(intro=intro):
                self.assertEqual(compile_intro(intro)['levels'], [2, 5, 8])


if __name__ == '__main__':
    unittest.main()
