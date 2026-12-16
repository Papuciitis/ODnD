"""Editorial ability proposals preserve evidence without granting game rules."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
from copy import deepcopy
from pathlib import Path
import re
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules
from odnd.reviews.creature_review_pages import ABILITY


ROOT = Path(__file__).resolve().parents[1]
SOURCE = FIXTURE_ROOT / 'data/ability-review/elves.yaml'
REJECTED = {'Canine Speech', 'Claws and Wild Leap', 'Clay-Touched Adaptation',
            'Ember Adaptation / Heated Blade', 'Giant-Owl Bond', 'Mounted Training',
            'Natural Armor: Bone or Scales'}


class AbilityReviewTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.document = yaml.safe_load(SOURCE.read_text(encoding='utf-8'))
        cls.records = cls.document['entries']
        cls.sections = compile_data()
        cls.catalog = {section['key']: section for section in cls.sections}

    def test_all_annotated_selections_and_the_unresolved_net_are_present(self):
        self.assertEqual(self.document['section'], 'geomancy-review')
        self.assertEqual(len(self.records), 110)
        names = {record['name'] for record in self.records}
        self.assertEqual(len(names), 110)
        self.assertTrue({'Net', 'Measured Parry', 'Parry', 'Pack Tactics',
                         'Wolf Bite and Pack Tactics', 'Workshop Repair'} <= names)
        self.assertEqual({row['name'] for row in self.records if row['review']['status'] == 'rejected'}, REJECTED)
        net = next(row for row in self.records if row['name'] == 'Net')
        self.assertEqual(net['review']['status'], 'needs-design')
        self.assertRegex(' '.join(net['review']['questions']).lower(), 'ordinary|base|variant')

    def test_descriptions_are_complete_existing_reference_text_not_short_summaries(self):
        descriptions = {}
        for line in (ROOT / 'docs/elven-ability-reference.md').read_text(encoding='utf-8').splitlines():
            match = ABILITY.match(line.lstrip().removeprefix('- '))
            if match:
                descriptions[match[2]] = match[3]
        def plain(text):
            return re.sub(r'\[([^]]+)\]\([^)]+\)', r'\1', text).replace('**', '').replace('*', '')
        for record in self.records:
            with self.subTest(ability=record['name']):
                key = record['source_ability']
                expected = descriptions[key]
                self.assertGreater(len(expected), 40)
                self.assertEqual(record['description'], plain(expected))

    def test_each_record_separates_author_note_proposal_and_findings(self):
        for record in self.records:
            with self.subTest(ability=record['name']):
                self.assertEqual(record['kind'], 'ability-proposal')
                for key in ('category', 'proposed_destination', 'findings'):
                    self.assertIsInstance(record[key], str)
                    self.assertTrue(record[key].strip())
                for key in ('decision', 'author_response'):
                    self.assertIsInstance(record['review'][key], str)
                    self.assertTrue(record['review'][key].strip())
                self.assertNotIn('conversion', record['review'])
                self.assertFalse({'automation', 'grants', 'level', 'lvl', 'magic_class'} & record.keys())

    def test_source_creatures_and_current_rule_comparisons_resolve(self):
        monsters = {entry['name'] for entry in self.catalog['monsters']['entries']}
        for record in self.records:
            with self.subTest(ability=record['name']):
                self.assertTrue(record['source_creatures'])
                self.assertTrue(set(record['source_creatures']) <= monsters)
                for reference in record.get('current_rules', []):
                    matches = [entry for entry in self.catalog[reference['section']]['entries']
                               if entry['name'] == reference['name']
                               and ('group' not in reference or entry['group'] == reference['group'])]
                    self.assertEqual(len(matches), 1, reference)
                    self.assertTrue(reference['notes'].strip())

    def test_proposals_stay_in_review_and_do_not_change_character_grants(self):
        published = [entry for entry in self.catalog['geomancy-review']['entries']
                     if entry['source'] == 'ability-review/elves.yaml']
        expected = {row['name'] for row in self.records if row['review']['status'] != 'rejected'}
        self.assertEqual({row['name'] for row in published}, expected)
        self.assertTrue(all(row['details']['review_status'] != 'rejected' for row in published))
        for section in self.sections:
            if section['key'] != 'geomancy-review':
                self.assertFalse(any(entry['source'] == 'ability-review/elves.yaml' for entry in section['entries']))
        without_review = deepcopy(self.sections)
        without_review[:] = [section for section in without_review if section['key'] != 'geomancy-review']
        self.assertEqual(compile_character_rules(self.sections), compile_character_rules(without_review))


if __name__ == '__main__':
    unittest.main()
