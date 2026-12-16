"""Prepare controlled browser inputs through an empty cache and real validator."""
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import yaml

from odnd import build as builder, check_site as checker
from tests import build_browser_fixture as helper
from tests.fixture_data import FIXTURE_ROOT


class BrowserFixturePreparationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name).resolve()
        self.fixture, self.cache = root / 'frozen', root / 'empty-cache'
        (self.fixture / 'data').mkdir(parents=True)
        (self.fixture / 'reference').mkdir()
        shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', self.fixture / 'data/rules-config.yaml')
        config = yaml.safe_load((self.fixture / 'data/rules-config.yaml').read_text(encoding='utf-8'))
        tradition = config['magicTraditions'][0]
        self.group = tradition['name'] + ' cantrips'
        document = {'section': 'spells', 'entries': [{'name': 'Fixture light', 'group': tradition['id'],
            'lvl': '0', 'types': ['evocation', 'cantrip'], 'casting': '1 action', 'components': 'verbal',
            'range': 'Self', 'duration': 'Instantaneous', 'effect': 'Controlled light.'}]}
        (self.fixture / 'data/spells.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')

    def prepare(self):
        with (patch.object(helper, 'FIXTURE_ROOT', self.fixture), patch.object(helper, 'CACHE_ROOT', self.cache),
              patch.object(helper, 'OUTPUT', self.cache / 'browser')):
            return helper.prepare()

    def test_clean_cache_without_optional_workbook_passes_real_staged_validation(self):
        self.assertFalse(self.cache.exists(), 'Never reuse the shared browser cache')
        checked = []
        def validate(output, project):
            targets = project / 'reference/spells/workbook/matches.yaml'
            self.assertEqual(yaml.safe_load(targets.read_text(encoding='utf-8')), {'matches': []})
            self.assertFalse((targets.parent / 'spells.json').exists())
            counts = checker.check_site(output, project)
            checked.append(counts)
            return counts
        with patch.object(builder, 'check_site', side_effect=validate):
            output = self.prepare()
        self.assertEqual([counts['entries'] for counts in checked], [1])
        self.assertTrue((output / 'fixture-source.json').is_file())
        self.assertFalse((self.fixture / 'reference/spells').exists(), 'Frozen evidence remains untouched')
        manifest = json.loads((output / 'data/catalog-manifest.json').read_text(encoding='utf-8'))
        spells = next(section for section in manifest['sections'] if section['key'] == 'spells')
        self.assertEqual(json.loads((output / spells['url']).read_text(encoding='utf-8'))['entries'][0]['name'], 'Fixture light')

    def test_existing_frozen_targets_are_preserved_and_validated(self):
        targets = self.fixture / 'reference/spells/workbook/matches.yaml'
        targets.parent.mkdir(parents=True)
        content = yaml.safe_dump({'matches': [{'row': 7, 'targets': [{'group': self.group, 'name': 'Missing frozen spell'}]}]})
        targets.write_text(content, encoding='utf-8')
        with self.assertRaisesRegex(ValueError, 'Missing frozen spell.*no longer resolves'):
            self.prepare()
        self.assertEqual(targets.read_text(encoding='utf-8'), content)
        self.assertFalse((self.cache / 'browser/fixture-source.json').exists())

    def test_workbook_without_targets_is_rejected_before_build(self):
        workbook = self.fixture / 'reference/spells/workbook/spells.json'
        workbook.parent.mkdir(parents=True)
        workbook.write_text('{}', encoding='utf-8')
        with patch.object(builder, 'build') as build:
            with self.assertRaisesRegex(ValueError, 'Frozen workbook.*missing.*matches.yaml'):
                self.prepare()
            build.assert_not_called()
        self.assertFalse((workbook.parent / 'matches.yaml').exists())


if __name__ == '__main__':
    unittest.main()
