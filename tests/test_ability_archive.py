"""Archived ideas are searchable, but cannot supply grants or review cards."""

from pathlib import Path
from tempfile import TemporaryDirectory
import yaml

from tests.fixture_data import FixtureTestCase, compile_fixture_data


class AbilityArchiveTests(FixtureTestCase):
    def compile(self, **edits):
        entry = dict(name='Quiet step', group='At will', types=['Mobility', 'Magic'],
                     description='After casting a hex, take a step.')
        entry.update(edits)
        with TemporaryDirectory() as directory:
            path = Path(directory)
            (path / 'archive.yaml').write_text(yaml.safe_dump({
                'section': 'ability-archive', 'entries': [entry]}), encoding='utf-8')
            return {s['key']: s['entries'] for s in compile_fixture_data(path)}

    def test_retired_hex_is_a_reference_without_a_new_dependency_review(self):
        sections = self.compile()
        card, = sections['ability-archive']
        self.assertEqual(card['group'], 'At will')
        self.assertEqual(card['details']['types'], ['Mobility', 'Magic'])
        self.assertNotIn('hex_review_links', card)
        self.assertFalse(sections['geomancy-review'])

    def test_editing_errors_are_reported_before_publication(self):
        for invalid in [dict(group='Level 8'), dict(types=[]), dict(types='Magic'),
                        dict(types=['Mobility', 'Mobility']), dict(types=['Fire']),
                        dict(automation={'effects': {}}), dict(description='')]:
            with self.subTest(invalid=invalid), self.assertRaisesRegex(ValueError, 'Quiet step'):
                self.compile(**invalid)
