"""Opt-in class disclosures leave printed choices and grants intact."""

from tests.fixture_data import FixtureTestCase
from tests.test_class_named_source import compile_class


class GroupedUpgradesTests(FixtureTestCase):
    def test_only_headings_with_indented_upgrades_fold(self):
        feature = {
            'name': 'Traditions',
            'intro': (
                'At 2nd level, choose one.\n\nPaths:\n\n'
                'River (Applies in water.)\n\n'
                '  * Current - Move upstream.\n    Follow the tide.\n'
                '  * Reed - Hide.\n\n'
                'Snow\n\n  * Flurry - Chill a foe.\n\n'
                'Cloud (Applies in air.)'
            ),
            'options': [{'name': 'Lantern', 'rules': 'Gain light.'}]
        }
        original, metadata = compile_class(sections=[feature])
        entry, after = compile_class(sections=[dict(feature, view='grouped-upgrades')])
        section, = entry['details']['sections']
        self.assertEqual(section['body'], original['details']['sections'][0]['body'])
        self.assertEqual(after, metadata)
        self.assertEqual(section['reader_groups'], [
            {'body': 'At 2nd level, choose one.\n\nPaths:'},
            {'heading': 'River (Applies in water.)',
             'body': '* Current - Move upstream.\n  Follow the tide.\n* Reed - Hide.'},
            {'heading': 'Snow', 'body': '* Flurry - Chill a foe.'},
            {'body': 'Cloud (Applies in air.)\n* Lantern - Gain light.'}
        ])

    def test_bullets_at_the_margin_stay_separate_and_other_views_do_not_opt_in(self):
        feature = {'name': 'Paths', 'rules': 'Dawn\n\n  * Light - See.\n* Separate - Listen.'}
        raw, _ = compile_class(sections=[feature])
        self.assertNotIn('reader_groups', raw['details']['sections'][0])
        entry, _ = compile_class(sections=[dict(feature, view='grouped-upgrades')])
        self.assertEqual(entry['details']['sections'][0]['reader_groups'], [
            {'heading': 'Dawn', 'body': '* Light - See.'},
            {'body': '* Separate - Listen.'}
        ])

    def test_does_not_reinterpret_flat_choices(self):
        with self.assertRaisesRegex(ValueError, 'indented'):
            compile_class(sections=[{'name': 'Paths', 'view': 'grouped-upgrades',
                                     'rules': 'Choose one.\n\n* Light - See.'}])
