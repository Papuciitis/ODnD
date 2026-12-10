"""Canonical monster ownership and safe historical import workflows."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT

from collections import Counter
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

import yaml

from tests.catalog_expectations import authored_monster_inventory


ROOT = Path(__file__).resolve().parents[1]


class MonsterSourceFamilyTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.monsters = next(section['entries'] for section in compile_data()
                            if section['key'] == 'monsters')
        cls.by_name = {entry['name']: entry for entry in cls.monsters}

    def test_published_creatures_have_one_active_authored_owner(self):
        self.assertEqual(len(self.by_name), len(self.monsters))
        self.assertEqual(Counter((entry['source'], entry['group'], entry['name'])
                                 for entry in self.monsters), authored_monster_inventory(FIXTURE_ROOT / 'data'))
        self.assertTrue(all('monster_target' not in entry for entry in self.monsters))
        self.assertTrue(all(entry['source'].startswith('monsters/') for entry in self.monsters))

    def test_named_families_keep_their_variants_in_distinct_editable_files(self):
        for family, names in {
            'orcs': {'Gray Orc', 'Gray Orc Raider', 'Orc-Ogre Brute', 'Orc War Chief'},
            'gnolls': {'Gnoll Spear Raider', 'Gnoll Ranger', 'Gnoll Flayface Rider'},
            'goblins': {'Goblin', 'Sharkskin Goblin', 'Shark-Shifting Goblin', 'Organ Goblin'},
            'sharks': {'Goblin Shark', 'Great White Shark'},
        }.items():
            with self.subTest(family=family):
                self.assertEqual({self.by_name[name]['source'] for name in names}, {f'monsters/{family}.yaml'})

    def test_spell_and_review_creatures_live_in_canonical_families(self):
        for family, names in {
            'undead': {'animated skull', 'animated skeleton', 'raised undead', 'undead warrior',
                       'shambling undead', 'skeleton servant'},
            'constructs': {'Mud Servant', 'mud golem', 'animated golem'},
            'elementals': {'summoned arcane elemental', 'greater ice elemental', 'greater fire elemental',
                           'greater wind elemental', 'greater lightning elemental',
                           'greater crystal elemental', 'cosmic trigon'},
            'plants': {'Resilient Plant'},
            'earth-elementals': {'Geochemical Golem'},
        }.items():
            with self.subTest(family=family):
                self.assertEqual({self.by_name[name]['source'] for name in names}, {f'monsters/{family}.yaml'})


class MonsterImporterStagingTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        directory = tempfile.TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        cls.root = Path(directory.name)
        shutil.copytree(FIXTURE_ROOT / 'data', cls.root / 'data')
        shutil.copytree(FIXTURE_ROOT / 'reference/monsters', cls.root / 'reference/monsters')
        (cls.root / 'scripts').mkdir()
        for importer in ('chronica', 'tarta'):
            script = f'import_{importer}_monsters.py'
            shutil.copyfile(ROOT / 'scripts' / script, cls.root / 'scripts' / script)

    def run_importer(self, importer, *args):
        return subprocess.run(
            [sys.executable, self.root / 'scripts' / f'import_{importer}_monsters.py', *args],
            cwd=self.root, env={**os.environ, 'PYTHONPATH': str(ROOT), 'PYTHONUTF8': '1'},
            text=True, encoding='utf-8', capture_output=True, check=False)

    def test_default_import_writes_outside_published_data(self):
        def published_bytes():
            return {path: path.read_bytes() for path in (self.root / 'data').rglob('*.yaml')}

        before = published_bytes()
        for importer, filename, count in (('chronica', 'chronica.yaml', 66), ('tarta', 'tarta-wiki.yaml', 13)):
            with self.subTest(importer=importer):
                result = self.run_importer(importer)
                self.assertEqual(result.returncode, 0, result.stderr)
                output = self.root / 'monster-import' / importer / filename
                self.assertTrue(output.is_file(), f'Expected staged collection at {output}')
                self.assertEqual(len(yaml.safe_load(output.read_text(encoding='utf-8'))['entries']), count)
                self.assertEqual(published_bytes(), before)

    def test_check_reports_live_spell_projection_drift_without_touching_archive_or_staging(self):
        for importer, filename in (('chronica', 'chronica.yaml'), ('tarta', 'tarta-wiki.yaml')):
            with self.subTest(importer=importer):
                staged = self.root / 'monster-import' / importer / filename
                staged.parent.mkdir(parents=True, exist_ok=True)
                self.addCleanup(staged.unlink, missing_ok=True)
                staged.write_text('review in progress\n', encoding='utf-8')
                staged_before = staged.read_bytes()
                archived = self.root / 'reference/monsters/collections/monsters' / filename
                archived_before = archived.read_bytes()
                result = self.run_importer(importer, '--check')
                if importer == 'chronica':
                    # The live Raise zombies projection now includes its preserved
                    # corpse-eating lifetime modifier; the import archive stays frozen.
                    self.assertEqual(result.returncode, 1, result.stderr)
                    self.assertIn('Chronica conversion differs from', result.stderr)
                    self.assertNotIn('Checked', result.stdout)
                else:
                    self.assertEqual(result.returncode, 0, result.stderr)
                    self.assertIn('Checked', result.stdout)
                self.assertEqual(staged.read_bytes(), staged_before)
                self.assertEqual(archived.read_bytes(), archived_before)

    def test_explicit_output_cannot_overwrite_author_sources(self):
        published = self.root / 'data/monsters/orcs.yaml'
        before = published.read_bytes() if published.is_file() else None
        for importer in ('chronica', 'tarta'):
            with self.subTest(importer=importer):
                result = self.run_importer(importer, '--output', str(published))
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('outside published data', result.stderr)
                self.assertEqual(published.read_bytes() if published.is_file() else None, before)
