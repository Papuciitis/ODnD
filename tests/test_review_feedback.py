"""Published review decisions filter generated cards without editing the rules."""

import json
from pathlib import Path
import tempfile
import unittest

import yaml

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data


FEEDBACK_PATH = Path('reference/reviews/pending-review-feedback.json')


def record(source, group, name, decision, notes=''):
    return {'source': source, 'group': group, 'name': name, 'decision': decision, 'notes': notes}


class ReviewFeedbackTests(FixtureTestCase):
    def setUp(self):
        project = tempfile.TemporaryDirectory()
        self.addCleanup(project.cleanup)
        self.root = Path(project.name)
        self.data = self.root / 'data'
        self.data.mkdir()
        self.rules = ['Twilight lesson', 'Morning lesson']
        self.write_rules()
        workbook = {
            'format': 'odnd-spreadsheet-spells-v1',
            'source': {'file': 'example.xlsx', 'sheet': 'spells', 'url': 'https://example.com/worksheet'},
            'headers': {'C': 'name'},
            'rows': [{'row': row, 'cells': {'A': 'arcane', 'B': '1', 'C': name}}
                     for row, name in [(2, 'Paper Lantern'), (3, 'Paper Flower')]],
        }
        self.workbook = self.root / 'reference/spells/workbook/spells.json'
        self.workbook.parent.mkdir(parents=True)
        self.workbook.write_text(json.dumps(workbook), encoding='utf-8')
        self.feedback = self.root / FEEDBACK_PATH
        self.feedback.parent.mkdir(parents=True)

    def write_rules(self):
        document = [
            {'section': 'rules', 'entries': [{'name': name, 'rules': 'Learn a minor hex.'} for name in self.rules]},
            {'section': 'spells', 'entries': [{'name': name, 'group': 'arcane', 'lvl': '1',
                                               'types': ['evocation'], 'casting': 'action', 'range': '30 feet',
                                               'effect': 'Creates light.'}
                                            for name in ['Paper Lantern', 'Paper Flower']]},
            {'section': 'geomancy-review', 'entries': [{
                'name': 'Paper Flower draft', 'group': 'Proposed spells',
                'review_origin': {'section': 'spells', 'entry': 'Paper Flower', 'group': 'Arcane spells'},
                'review_related_reviews': [{'name': 'Paper Lantern', 'group': 'Spreadsheet · Arcane'}],
            }]},
        ]
        (self.data / 'rules.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')

    def write_feedback(self, records, **fields):
        backup = {'kind': 'vara.pending-review-feedback', 'version': 1, 'records': records, **fields}
        self.feedback.write_text(json.dumps(backup), encoding='utf-8')

    def compile(self):
        return {section['key']: section for section in compile_data(self.data)}

    def write_native_rejection(self):
        document = {'section': 'geomancy-review', 'entries': [{
            'name': 'Declined fixture', 'group': 'Proposed abilities', 'description': 'Original ability.',
            'review': {'status': 'rejected', 'decision': 'Do not publish this proposal.', 'author_response': 'No.'},
        }]}
        (self.data / 'declined.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')

    def test_source_rejections_are_removed_without_an_export_and_prune_related_links(self):
        before = self.compile()['spells']
        self.write_native_rejection()
        path = self.data / 'rules.yaml'
        documents = yaml.safe_load(path.read_text(encoding='utf-8'))
        draft = next(doc for doc in documents if doc['section'] == 'geomancy-review')['entries'][0]
        draft['review_related_reviews'].append({'name': 'Declined fixture', 'group': 'Proposed abilities'})
        path.write_text(yaml.safe_dump(documents), encoding='utf-8')
        after = self.compile()
        reviews = after['geomancy-review']['entries']
        self.assertNotIn('Declined fixture', [row['name'] for row in reviews])
        kept = next(row for row in reviews if row['name'] == 'Paper Flower draft')
        self.assertTrue(all(link['name'] != 'Declined fixture' for link in kept['details']['review_related_reviews']))
        self.assertEqual(after['spells'], before)

    def test_empty_export_still_removes_source_rejections(self):
        self.write_native_rejection()
        self.write_feedback([])
        queue = self.compile()['geomancy-review']
        self.assertNotIn('Declined fixture', [row['name'] for row in queue['entries']])
        self.assertEqual(queue['author_feedback']['unmatched'], 0)

    def test_explicit_more_review_reopens_a_source_rejection_as_needs_design(self):
        self.write_native_rejection()
        self.write_feedback([record('declined.yaml', 'Proposed abilities', 'Declined fixture', 'more-review',
                                    'Please reconsider this proposal.')])
        card = next(row for row in self.compile()['geomancy-review']['entries'] if row['name'] == 'Declined fixture')
        self.assertEqual(card['details']['review_status'], 'needs-design')
        self.assertEqual(card['details']['author_feedback']['decision'], 'more-review')

    def test_build_suppresses_resolved_reviews_and_prunes_links_but_keeps_current_rules(self):
        before = self.compile()
        self.write_feedback([
            record('rules.yaml', 'Hex-dependent abilities', 'twilight lesson', 'rejected'),
            record('../reference/spells/workbook/spells.json#spells!C2', 'Spreadsheet · Arcane',
                   'Paper Lantern', 'approved'),
            record('rules.yaml', 'Proposed spells', 'Paper Flower draft', 'rejected'),
        ])
        after = self.compile()
        self.assertEqual(after['spells'], before['spells'])
        self.assertEqual([entry['name'] for entry in after['geomancy-review']['entries']],
                         ['Morning lesson', 'Paper Flower'])
        twilight, morning = after['rules']['entries']
        self.assertEqual(twilight['details'], before['rules']['entries'][0]['details'])
        self.assertNotIn('hex_review_links', twilight)
        self.assertEqual(morning, before['rules']['entries'][1])
        lantern, flower = after['geomancy-review']['spreadsheet_review']['rows']
        self.assertEqual(lantern['author_decision'], 'approved')
        self.assertNotIn('review', lantern)
        self.assertEqual(lantern['matches'], [{'name': 'Paper Lantern', 'group': 'Arcane spells'}])
        self.assertEqual(flower, before['geomancy-review']['spreadsheet_review']['rows'][1])
        comparison = after['geomancy-review']['entries'][-1]
        self.assertNotIn('review_related_reviews', comparison['details'])
        original_comparison = before['geomancy-review']['entries'][-1]
        self.assertEqual(original_comparison['details']['review_related_reviews'],
                         [{'name': 'Paper Flower draft', 'group': 'Proposed spells'}])

    def test_deciding_one_of_two_worksheet_cards_preserves_the_other_rows_review_link(self):
        workbook = json.loads(self.workbook.read_text(encoding='utf-8'))
        workbook['rows'][1]['cells']['C'] = 'Paper Lantern'
        self.workbook.write_text(json.dumps(workbook), encoding='utf-8')
        self.write_feedback([
            record('../reference/spells/workbook/spells.json#spells!C2', 'Spreadsheet · Arcane',
                   'Paper Lantern', 'rejected'),
        ])

        queue = self.compile()['geomancy-review']
        draft = next(entry for entry in queue['entries'] if entry['name'] == 'Paper Flower draft')
        comparison, = (entry for entry in queue['entries'] if entry['name'] == 'Paper Lantern')
        self.assertEqual(comparison['details']['review_spreadsheet']['row'], 3)
        resolved, pending = queue['spreadsheet_review']['rows']
        self.assertEqual(resolved['author_decision'], 'rejected')
        self.assertNotIn('review', resolved)
        self.assertEqual(pending['review'], {'name': 'Paper Lantern', 'group': 'Spreadsheet · Arcane'})
        self.assertNotIn('author_decision', pending)
        self.assertEqual(draft['details']['review_related_reviews'],
                         [{'name': 'Paper Lantern', 'group': 'Spreadsheet · Arcane'}])

    def test_more_review_and_cleared_feedback_remain_visible_as_their_actual_decisions(self):
        notes = 'Should this say <target>?\n\nCheck after <script>literal</script>.'
        self.write_feedback([
            record('rules.yaml', 'Hex-dependent abilities', 'Morning lesson', 'more-review', notes),
            record('rules.yaml', 'Hex-dependent abilities', 'Twilight lesson', ''),
        ])
        by_name = {card['name']: card['details'] for card in self.compile()['geomancy-review']['entries']}
        self.assertEqual(by_name['Morning lesson']['author_feedback'], {'decision': 'more-review', 'notes': notes})
        self.assertEqual(by_name['Morning lesson']['review_status'], 'needs-design')
        self.assertEqual(by_name['Twilight lesson']['author_feedback'], {'decision': '', 'notes': ''})
        self.assertEqual(by_name['Twilight lesson']['review_status'], 'needs-design')

    def test_similar_or_deleted_identity_does_not_apply_to_a_different_review(self):
        self.write_feedback([record('rules.yaml', 'Hex-dependent abilities', 'Twilight lesson', 'rejected')])
        original_backup = self.feedback.read_bytes()
        self.rules[0] = 'Twilight-lesson'
        self.write_rules()
        queue = self.compile()['geomancy-review']
        self.assertIn('Twilight-lesson', [card['name'] for card in queue['entries']])
        self.assertEqual(queue['author_feedback']['unmatched'], 1)
        self.assertEqual(self.feedback.read_bytes(), original_backup)

    def test_invalid_export_fields_and_duplicate_identities_fail_with_source_context(self):
        valid = record('rules.yaml', 'Hex-dependent abilities', 'Twilight lesson', 'rejected')
        for records, fields in [
                ([valid], {'kind': 'other'}),
                ([valid], {'version': True}),
                ([{**valid, 'decision': []}], {}),
                ([{**valid, 'notes': {'text': '<literal>'}}], {}),
                ([{**valid, 'unexpected': 'extra field'}], {}),
                ([valid, {**valid, 'decision': 'approved'}], {})]:
            with self.subTest(records=records, fields=fields):
                self.write_feedback(records, **fields)
                with self.assertRaisesRegex(ValueError, 'pending-review-feedback.json'):
                    self.compile()

    def test_exact_identity_takes_precedence_over_a_case_only_variant(self):
        self.write_feedback([
            record('rules.yaml', 'Hex-dependent abilities', 'TWILIGHT LESSON', 'approved'),
            record('rules.yaml', 'Hex-dependent abilities', 'Twilight lesson', 'more-review'),
        ])
        queue = self.compile()['geomancy-review']
        twilight = next(card for card in queue['entries'] if card['name'] == 'Twilight lesson')
        self.assertEqual(twilight['details']['author_feedback']['decision'], 'more-review')
        self.assertEqual(queue['author_feedback']['unmatched'], 1)
