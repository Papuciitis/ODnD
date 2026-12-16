"""Synthetic pending-card fields must not publish incomplete spells."""

from copy import deepcopy
import unittest

from odnd.reviews.geomancy_review import apply_geomancy_review, validate_conversion
from tests.fixture_data import FixtureTestCase


def conversion(**updates):
    return {'name': 'Fixture draft', 'magic_class': 'Mystic', 'level': '1',
            'casting': 'Action', 'components': 'Verbal', 'range': 'Touch',
            'duration': 'Instantaneous', 'effect': 'Printed fixture rule.', **updates}


class ReviewConversionFieldTests(FixtureTestCase):
    def test_explicit_unspecified_level_stays_on_review_card_without_spell_grants(self):
        sections = {'geomancy-review': {'entries': [{'name': 'Fixture source', 'group': 'Proposals',
                     'source': 'fixture.yaml', 'details': {'description': 'Original.', 'review': {
                         'status': 'draft', 'decision': 'Pending level.', 'review': 'Needs a level.',
                         'conversion': conversion(level='Unspecified')}}}]}, 'spells': {'entries': []}}
        original = deepcopy(sections['spells'])
        apply_geomancy_review([], None, sections)
        self.assertEqual(sections['geomancy-review']['entries'][0]['details']['review_conversion']['level'], 'Unspecified')
        self.assertEqual(sections['spells'], original)

    def test_native_upgrade_names_rules_and_repeat_permissions_are_retained(self):
        upgrades = {'meta': {'name': 'Rune upgrades', 'id': 'rune_upgrades', 'desc': 'Gain one at spell level 6.'},
                    'items': [{'name': 'Long burning', 'id': 'long_burning', 'desc': 'Printed fixture rule.', 'type': 'multi'}]}
        draft = conversion(upgrades=upgrades)
        before = deepcopy(draft)
        validate_conversion(draft, 'Fixture source')
        self.assertEqual(draft, before)

    def test_bad_upgrade_dependencies_are_rejected_by_native_spell_validation(self):
        upgrades = {'meta': {'name': 'Upgrades', 'desc': ''}, 'items': [
            {'name': 'Fixture choice', 'id': 'choice', 'desc': 'A rule.', 'prerequisite_set': ['missing']}]}
        with self.assertRaises(ValueError):
            validate_conversion(conversion(upgrades=upgrades), 'Fixture source')

    def test_other_missing_or_invalid_levels_remain_errors(self):
        for level in ('', '7', '-1', 'maybe', None):
            with self.subTest(level=level), self.assertRaises(ValueError):
                validate_conversion(conversion(level=level), 'Fixture source')


if __name__ == '__main__':
    unittest.main()
