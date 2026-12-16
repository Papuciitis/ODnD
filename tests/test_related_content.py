"""Validate source-owned related entries at the ordinary catalog boundary."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml


class RelatedContentTests(FixtureTestCase):
    def compile(self, *documents):
        with TemporaryDirectory() as directory:
            path = Path(directory)
            for index, document in enumerate(documents):
                (path / f'fixture-{index}.yaml').write_text(
                    yaml.safe_dump(document, sort_keys=False), encoding='utf-8')
            return {section['key']: section['entries'] for section in compile_data(path)}

    def test_related_entries_reuse_current_entry_ids_in_both_directions(self):
        classes = {'section': 'classes', 'entries': [{
            'name': 'Travel charter', 'group': 'Base class', 'description': 'Printed rules.',
            'related_entries': [['design-notes', 'Guides', 'Field guide']],
        }]}
        notes = {'section': 'design-notes', 'entries': [
            {'name': 'Field guide', 'group': 'Guides', 'id': 'guide', 'description': 'Printed help.'},
            {'name': 'Field guide', 'group': 'Logs', 'description': 'Unrelated notes.'},
        ]}
        catalog = self.compile(classes, notes)
        charter, guide, log = catalog['classes'][0], *catalog['design-notes']
        self.assertEqual(charter['relatedEntries'], [{
            'section': 'design-notes', 'group': 'Guides', 'name': 'Field guide', 'entryId': guide['entryId'],
        }])
        self.assertEqual(guide['relatedEntries'], [{
            'section': 'classes', 'group': 'Base class', 'name': 'Travel charter', 'entryId': charter['entryId'],
        }])
        self.assertNotIn('relatedEntries', log)
        self.assertEqual(charter['details'], {'description': 'Printed rules.'})

    def test_missing_targets_fail_validation(self):
        source = {'section': 'design-notes', 'entries': [{
            'name': 'Charter', 'group': 'Guides', 'related_entries': [['design-notes', 'Logs', 'Field notes']],
        }]}
        with self.assertRaisesRegex(ValueError, r'Charter.*related_entries.*missing target.*Field notes'):
            self.compile(source)

    def test_ambiguous_source_coordinates_fail_validation(self):
        source = {'section': 'design-notes', 'entries': [
            {'name': 'Charter', 'group': 'Guides', 'related_entries': [['design-notes', 'Logs', 'Field notes']]},
            {'name': 'Field notes', 'group': 'Logs'},
            {'name': 'Field notes', 'group': 'Logs', 'id': 'second-log'},
        ]}
        with self.assertRaisesRegex(ValueError, r'duplicate entry.*Field notes'):
            self.compile(source)

    def test_malformed_or_repeated_links_fail_validation(self):
        valid = ['design-notes', 'Logs', 'Field notes']
        for related, expected in (
            (['Field notes'], r'must be \[section, group, name\]'),
            ([valid, valid], r'duplicate related entry.*Field notes'),
            ([['design-notes', 'Guides', 'Charter']], r'cannot link an entry to itself'),
        ):
            with self.subTest(related=related):
                source = {'section': 'design-notes', 'entries': [
                    {'name': 'Charter', 'group': 'Guides', 'related_entries': related},
                    {'name': 'Field notes', 'group': 'Logs'},
                ]}
                with self.assertRaisesRegex(ValueError, expected):
                    self.compile(source)
