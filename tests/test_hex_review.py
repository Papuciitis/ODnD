"""Hex drafts and dependent abilities stay review-only and retain source context."""

from copy import deepcopy
from pathlib import Path
import unittest

from odnd.catalog.compiler import compile_data
from odnd.character.character_rules import compile_character_rules

ROOT = Path(__file__).resolve().parents[1]


class HexReviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sections = compile_data(ROOT / 'data')
        cls.catalog = {section['key']: section for section in cls.sections}
        cls.reviews = cls.catalog['geomancy-review']['entries']

    def test_every_hex_has_a_complete_review_only_spell_draft(self):
        hexes = [entry for entry in self.catalog['spells']['entries']
                 if entry['details'].get('hex_tier')]
        drafts = [entry for entry in self.reviews if entry['details'].get('review_kind') == 'hex-conversion']
        self.assertEqual(len(hexes), 31)
        self.assertEqual({entry['name'] for entry in drafts}, {entry['name'] for entry in hexes})
        originals = {entry['name']: entry for entry in hexes}
        for entry in drafts:
            details = entry['details']
            draft = details['review_conversion']
            self.assertEqual(details['effect'], originals[entry['name']]['details']['effect'])
            self.assertEqual(details['review_status'], 'draft')
            self.assertNotIn('review_author_verdict', details)
            self.assertNotIn('cooldown', draft['effect'].lower())
            self.assertNotIn('hex', draft['effect'].lower())
            self.assertIn(draft['magic_class'], {'Arcane', 'Oath', 'Occult', 'Mystic'})
            self.assertIn(draft['level'], {str(n) for n in range(7)})
            self.assertTrue(details['review_questions'])
            self.assertTrue(originals[entry['name']]['hex_review_links'])
        without_review = deepcopy(self.sections)
        without_review[:] = [section for section in without_review if section['key'] != 'geomancy-review']
        self.assertEqual(compile_character_rules(self.sections), compile_character_rules(without_review))

    def test_dependencies_include_ancestries_feats_classes_and_npc_rules(self):
        dependencies = [entry for entry in self.reviews if entry['details'].get('review_kind') == 'hex-dependency']
        owners = {entry['details']['review_origin']['entry'] for entry in dependencies}
        self.assertTrue({'Hexer', 'Hex warrior', 'Monk', 'Hex casting', 'elf', 'Gnome', 'Shadowling', 'Omen Elf Hexer'} <= owners, owners)
        self.assertNotIn('Fighter', owners)
        for entry in dependencies:
            details = entry['details']
            self.assertEqual(details['review_status'], 'needs-design')
            self.assertNotIn('review_conversion', details)
            self.assertTrue(details['review_questions'])
            self.assertNotIn('review_author_verdict', details)
        self.assertTrue(any('Extra trait' in entry['name'] and entry['details']['review_origin']['entry'] == 'Hexer'
                            for entry in dependencies), 'Indirect grants of hex features need review too')

    def test_ordinary_curses_and_interface_notes_are_not_hex_dependencies(self):
        dependencies = [entry for entry in self.reviews if entry['details'].get('review_kind') == 'hex-dependency']
        owners = {entry['details']['review_origin']['entry'] for entry in dependencies}
        self.assertFalse({'arcane hex', 'Evil hex', 'Extra cantrip upgrade', 'Elven Hexblade Initiate'} & owners)
        names = {entry['name'] for entry in dependencies}
        self.assertNotIn('Occultist — Dark arts', names, 'Named downcasting rule does not use minor/major/greater hexes')
        self.assertNotIn('Spellblade — Spell-blade enchanting / Option 2', names, 'Example maneuver label is not hex magic')
        self.assertNotIn('Shadow — Special hex secrets / Personal hex', names, 'This option only grants and upgrades a cantrip')


if __name__ == '__main__':
    unittest.main()
