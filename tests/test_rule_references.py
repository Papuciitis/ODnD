"""Current content gets deterministic references without an authoring registry."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
import json
from pathlib import Path
import tempfile
import unittest

import yaml
from odnd.character.character_rules import compile_character_rules
from tests.test_class_mechanics import document


class RuleReferenceTests(FixtureTestCase):
    def compile(self, source):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            filename = path / 'rules.yaml'
            filename.write_text(yaml.safe_dump(source, sort_keys=False), encoding='utf-8')
            before = {file.name: file.read_bytes() for file in path.iterdir()}
            sections = compile_data(path)
            metadata = compile_character_rules(sections)
            self.assertEqual(before, {file.name: file.read_bytes() for file in path.iterdir()},
                             'building must never register or rewrite source content')
            return sections, metadata

    def test_new_content_has_generated_entry_references_without_registration(self):
        source = {'section': 'feats', 'entries': [{'name': 'New feat', 'description': 'Original text.'}]}
        sections, metadata = self.compile(source)
        entry = next(s for s in sections if s['key'] == 'feats')['entries'][0]
        self.assertEqual(json.loads(entry['entryId']), ['feats', '', 'New feat'])
        self.assertNotIn('identities', metadata)
        self.assertFalse(any(key in entry for key in ('entryAliases', 'canonicalName', 'editorAliases')))
        self.assertEqual(entry['details']['description'], 'Original text.')

    def test_nested_references_are_readable_deterministic_paths(self):
        source = document()
        _, metadata = self.compile(source)
        _, repeated = self.compile(source)
        self.assertEqual(metadata, repeated)
        cls = metadata['classes'][0]
        feature = next(row for row in cls['features'] if row['name'] == 'Local training')
        group = feature['choices'][0]
        option = group['options'][0]
        self.assertTrue(feature['id'].startswith(cls['id'] + '/'))
        self.assertTrue(group['id'].startswith(feature['id'] + '/'))
        self.assertTrue(option['id'].startswith(group['id'] + '/'))
        self.assertIn('Local training', feature['id'])
        self.assertNotIn('\\"', option['id'], 'parents must not be JSON-encoded inside each child')
        self.assertEqual(len({row['id'] for row in group['options']}), len(group['options']))

    def test_optional_authored_id_keeps_current_selectors_and_mechanics_working(self):
        source = document()
        source['entries'][0]['id'] = 'local-caster'
        source['entries'][0]['class_mechanics']['casting']['modifiers'] = [{
            'source': {'entry': ['classes', 'Base class', 'Unregistered caster'],
                       'feature': 'Local training', 'option': 'First'},
            'resource': 'slot', 'level': 2, 'amount': 3}]
        source['entries'][0]['automation_rules'] = [{
            'feature': 'Local training', 'group': 'Choose features', 'option': 'First',
            'mechanics': {'effects': [{'add': {'ac': 2}}]}}]
        _, metadata = self.compile(source)
        cls = metadata['classes'][0]
        self.assertEqual(json.loads(cls['id']), ['classes', 'id', 'local-caster'])
        self.assertEqual(cls['name'], 'Unregistered caster')
        self.assertEqual(cls['casting']['progression'][2]['knownSpells'], 4)
        self.assertEqual(cls['features'][0]['choices'][0]['countByLevel'][-1]['count'], 4)
        option = cls['features'][0]['choices'][0]['options'][0]
        self.assertEqual(cls['casting']['modifiers'][0]['optionId'], option['id'])
        self.assertEqual(metadata['automation']['sources'][option['id']]['effects'][0]['add']['ac'], 2)

    def test_current_content_can_be_renamed_removed_and_added_without_retirement(self):
        source = {'section': 'feats', 'entries': [{'name': 'First'}, {'name': 'Second'}]}
        first, _ = self.compile(source)
        source['entries'] = [{'name': 'Renamed'}, {'name': 'New'}]
        after, _ = self.compile(source)
        rows = next(s for s in after if s['key'] == 'feats')['entries']
        self.assertEqual([json.loads(row['entryId'])[-1] for row in rows], ['Renamed', 'New'])
        self.assertNotEqual(first, after)

    def test_duplicate_authored_ids_fail_in_the_current_catalog(self):
        source = {'section': 'feats', 'entries': [{'name': 'First', 'id': 'same'}, {'name': 'Second', 'id': 'same'}]}
        with self.assertRaisesRegex(ValueError, 'duplicate.*reference|duplicate.*ID'):
            self.compile(source)


if __name__ == '__main__':
    unittest.main()
