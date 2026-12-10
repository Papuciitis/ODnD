"""Reader trees retain the character hierarchy without turning recipes into skills."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data
from pathlib import Path
import tempfile
import unittest
import yaml


class ClassReadingTests(FixtureTestCase):
    def compile(self, view='skill-tree', body=None):
        if body is None:
            body = ('Choose two skills from this tree.\n\n'
                    '* Armor - Gain +1 AC.\n'
                    '  * Heavy armor - Gain 1 Block.\n'
                    '* Make do - Craft one item:\n'
                    ' * Alchemist kit - Create one bomb.\n'
                    ' * Smith tools - Create one trap.\n'
                    '  * Hex training - Learn a hex.\n'
                    '    * Hex training - Improve a hex.')
        feature = {'heading': 'Training', 'body': body}
        if view is not None:
            feature['view'] = view
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)
            (path/'class.yaml').write_text(yaml.safe_dump({'section': 'classes', 'entries': [
                {'name': 'Fixture', 'group': 'Base class', 'sections': [feature]}
            ]}), encoding='utf-8')
            entry = next(s for s in compile_data(path) if s['key']=='classes')['entries'][0]
        return entry['details']['sections'][0]

    def test_projection_preserves_own_rules_and_actual_parent_paths(self):
        feature = self.compile()
        tree = feature['reader_tree']
        self.assertEqual(tree['intro'], 'Choose two skills from this tree.')
        self.assertEqual([n['name'] for n in tree['nodes']],
                         ['Armor', 'Heavy armor', 'Make do', 'Hex training', 'Hex training'])
        self.assertEqual([n['parent'] for n in tree['nodes']], [None, 0, None, 2, 3])
        self.assertEqual(tree['nodes'][0]['rules'], 'Armor - Gain +1 AC.')
        self.assertEqual(tree['nodes'][2]['rules'],
                         'Make do - Craft one item:\n * Alchemist kit - Create one bomb.\n * Smith tools - Create one trap.')
        self.assertIn('* Heavy armor - Gain 1 Block.', feature['body'])

    def test_ordinary_sections_do_not_gain_a_tree(self):
        self.assertNotIn('reader_tree', self.compile(view=None))

    def test_invalid_view_and_non_tree_bodies_have_actionable_errors(self):
        for view, body in [('skill-tre', None), ('skill-tree', 'Only a paragraph.'), ('skill-tree', {'rules': 'Text'})]:
            with self.subTest(view=view, body=body), self.assertRaisesRegex(ValueError, r'class.yaml.*Training.*(?:view|tree)'):
                self.compile(view, body)


if __name__ == '__main__':
    unittest.main()
