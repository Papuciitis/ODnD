"""Source review inventory follows the compiler's feedback and rejection policy."""

from copy import deepcopy
import json
from pathlib import Path
import tempfile

import yaml

from odnd.check_site import check_inventory
from odnd.reviews.review_feedback import apply_feedback
from tests.fixture_data import FixtureTestCase, compile_fixture_data


class ReviewInventoryTests(FixtureTestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.data = self.root / 'data'
        self.data.mkdir()

    def write_source(self, entries):
        document = {'section': 'geomancy-review',
                    'entries': [{'group': 'Proposals', **entry} for entry in entries]}
        (self.data / 'reviews.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')

    def write_feedback(self, records):
        path = self.root / 'reference/reviews/pending-review-feedback.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({'kind': 'vara.pending-review-feedback', 'version': 1,
                                    'records': records}), encoding='utf-8')

    @staticmethod
    def response(name, decision):
        return {'source': 'reviews.yaml', 'group': 'Proposals', 'name': name,
                'decision': decision, 'notes': ''}

    def test_source_rejection_and_explicit_reopening_match_compiled_inventory(self):
        self.write_source([{'name': 'Paper draft', 'description': 'A controlled proposal.',
                            'review': {'status': 'rejected', 'decision': 'Declined by the author.',
                                       'author_response': 'No.'}}])
        for decision in [None, 'empty-backup', '', 'approved', 'rejected', 'more-review']:
            with self.subTest(decision=decision):
                if decision is not None:
                    self.write_feedback([] if decision == 'empty-backup' else [self.response('Paper draft', decision)])
                sections = compile_fixture_data(self.data)
                queue = next(section for section in sections if section['key'] == 'geomancy-review')
                self.assertEqual([entry['name'] for entry in queue['entries']],
                                 ['Paper draft'] if decision == 'more-review' else [])
                check_inventory(sections, self.root)

    def test_case_matching_and_ambiguous_feedback_follow_compilation(self):
        self.write_source([{'name': 'Paper draft', 'description': 'A controlled proposal.'}])
        for responses, expected in [
                ([self.response('PAPER DRAFT', 'approved')], []),
                ([self.response('PAPER DRAFT', 'approved'), self.response('paper draft', 'rejected')], ['Paper draft']),
                ([self.response('Paper draft', 'more-review'), self.response('PAPER DRAFT', 'approved')], ['Paper draft']),
                ([self.response('Paper draft', '')], ['Paper draft'])]:
            with self.subTest(responses=responses):
                self.write_feedback(responses)
                sections = compile_fixture_data(self.data)
                queue = next(section for section in sections if section['key'] == 'geomancy-review')
                self.assertEqual([entry['name'] for entry in queue['entries']], expected)
                check_inventory(sections, self.root)

    def test_source_rejection_inside_explicit_details_matches_compilation(self):
        self.write_source([{'name': 'Paper draft', 'details': {'description': 'A controlled proposal.',
                            'review': {'status': 'rejected', 'decision': 'Declined by the author.',
                                       'author_response': 'No.'}}}])
        sections = compile_fixture_data(self.data)
        queue = next(section for section in sections if section['key'] == 'geomancy-review')
        self.assertEqual(queue['entries'], [])
        check_inventory(sections, self.root)

    def test_ambiguous_card_identities_do_not_consume_feedback(self):
        # Exercise matching independently; the full compiler rejects duplicate authored identities.
        for names in [('Paper draft', 'Paper draft'), ('Paper draft', 'PAPER DRAFT')]:
            with self.subTest(names=names):
                self.write_source([{'name': name, 'description': 'A controlled proposal.'} for name in names])
                responses = [self.response('paper draft', 'approved')]
                self.write_feedback(responses)
                cards = [{'source': 'reviews.yaml', 'group': 'Proposals', 'name': name, 'details': {}}
                         for name in names]
                sections = {'geomancy-review': {'key': 'geomancy-review', 'entries': deepcopy(cards)}}
                feedback = {(row['source'], row['group'], row['name']): row for row in responses}
                apply_feedback(sections, feedback)
                self.assertEqual(sections['geomancy-review']['entries'], cards)
                check_inventory(list(sections.values()), self.root)
