"""Rule questions link to current data without changing that data or its mechanics."""
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
import yaml

from odnd.character.character_rules import compile_character_rules
from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data


class RuleQuestionTests(FixtureTestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.spell = {'name': 'Paper Lantern', 'id': 'test-paper-lantern', 'group': 'arcane', 'lvl': '1',
                      'types': ['evocation'], 'casting': 'action', 'range': '30 feet',
                      'effect': 'Deal 1d6 damage. The source does not name its damage type.'}
        self.card = {'name': 'Lantern damage', 'id': 'test-lantern-question', 'group': 'Rule questions',
                     'review_kind': 'rule-question', 'review_target': ['spells', 'id', 'test-paper-lantern'],
                     'review_questions': ['Which damage type applies? Keep <unknown> literal.']}

    def compile(self, cards=None, spell=None):
        document = [{'section': 'spells', 'entries': [spell or self.spell]},
                    {'section': 'geomancy-review', 'entries': cards or []}]
        (self.root / 'rules.yaml').write_text(yaml.safe_dump(document, sort_keys=False), encoding='utf-8')
        return compile_data(self.root)

    def test_questions_link_current_rules_without_changing_rules_or_character_metadata(self):
        before = self.compile()
        after = self.compile([self.card])
        old = {s['key']: s for s in before}
        current = {s['key']: s for s in after}
        self.assertEqual(old['spells'], current['spells'])
        self.assertEqual(compile_character_rules(before), compile_character_rules(after))
        question, = current['geomancy-review']['entries']
        self.assertEqual(question['details']['review_status'], 'needs-design')
        self.assertEqual(question['details']['review_questions'], self.card['review_questions'])
        origin = question['details']['review_origin']
        self.assertEqual(origin['entry'], self.spell['name'])
        self.assertEqual(origin['group'], 'Arcane spells')
        self.assertEqual(origin['section'], 'spells')
        self.assertEqual(origin['entryId'], current['spells']['entries'][0]['entryId'])
        self.assertNotIn('effect', question['details'])
        self.assertNotIn('review_target', question['details'])

    def test_spell_questions_reuse_current_summon_references_only(self):
        creatures = [{'name': name, 'hp': '1d4'} for name in ('Paper Bird', 'Paper Fox')]
        (self.root / 'monsters.yaml').write_text(yaml.safe_dump({
            'section': 'monsters', 'entries': creatures}), encoding='utf-8')
        spell = {**self.spell, 'summon_links': [row['name'] for row in creatures]}
        sections = {s['key']: s for s in self.compile([self.card], spell)}
        question, = sections['geomancy-review']['entries']
        current = sections['spells']['entries'][0]['details']['summons']
        self.assertEqual(question['details'].get('summons'), current)
        self.assertNotIn('effect', question['details'])
        self.assertNotIn('hp', question['details']['summons'][0])
        replaced = {**self.card, 'summon_links': ['Paper Fox']}
        sections = {s['key']: s for s in self.compile([replaced], spell)}
        self.assertEqual(sections['geomancy-review']['entries'][0]['details']['summons'], [current[1]])

    def test_stable_target_id_uses_current_name_and_rules_after_human_edits(self):
        spell = {**self.spell, 'name': 'Changed Lantern', 'effect': 'Deal 2d8 damage; ask the table its type.'}
        sections = {s['key']: s for s in self.compile([self.card], spell)}
        card, = sections['geomancy-review']['entries']
        self.assertEqual(card['details']['review_origin']['entry'], spell['name'])
        self.assertEqual(sections['spells']['entries'][0]['details']['effect'], spell['effect'])

    def test_malformed_target_and_empty_questions_are_authoring_errors(self):
        cases = [
            ({'review_target': 'a name'}, 'target'),
            ({'review_target': ['spells', 'id', '']}, 'target'),
            ({'review_target': ['spells', 'id', '   ']}, 'target'),
            ({'review_target': ['spells', '', '']}, 'target'),
            ({'review_target': ['spells', 'id', ' test-paper-lantern']}, 'target'),
            ({'review_target': ['geomancy-review', 'id', 'test-lantern-question']}, 'target'),
            ({'review_questions': []}, 'questions'),
            ({'review_questions': ['  ']}, 'questions'),
            ({'review_questions': 'a question'}, 'questions'),
        ]
        for changes, message in cases:
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, message):
                self.compile([{**deepcopy(self.card), **changes}])

    def test_human_removal_retains_question_without_restoring_rule_or_blocking_build(self):
        spell = {**self.spell, 'id': 'a-different-spell', 'name': 'Different Lantern'}
        try:
            sections = {s['key']: s for s in self.compile([self.card], spell)}
        except ValueError as exc:
            self.fail(f'A removed rule should leave a review note, not block valid author edits: {exc}')
        question, = sections['geomancy-review']['entries']
        self.assertTrue(question['details']['review_target_missing'])
        self.assertEqual(question['details']['review_questions'], self.card['review_questions'])
        self.assertEqual([e['name'] for e in sections['spells']['entries']], ['Different Lantern'])

    def test_nonspell_rules_use_the_same_question_contract(self):
        item = {'name': 'Paper Shield', 'group': 'Test equipment', 'description': 'Gain 1 AC.'}
        card = {**self.card, 'review_target': ['items', 'Test equipment', 'Paper Shield']}
        document = [{'section': 'items', 'entries': [item]}, {'section': 'geomancy-review', 'entries': [card]}]
        (self.root / 'rules.yaml').write_text(yaml.safe_dump(document, sort_keys=False), encoding='utf-8')
        sections = {s['key']: s for s in compile_data(self.root)}
        question, = sections['geomancy-review']['entries']
        self.assertEqual(question['details']['review_origin']['section'], 'items')
        self.assertEqual(sections['items']['entries'][0]['details']['description'], item['description'])
