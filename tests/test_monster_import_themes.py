"""Regenerating imports retains local encounter labels, not stale combat data."""

from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import yaml

from scripts import import_chronica_monsters as chronica
from scripts import import_monsters as workbook
from scripts import import_tarta_monsters as tarta
from tests.test_monsters import workbook_bytes


REFERENCE = FIXTURE_ROOT / 'reference/monsters'
TARTA_SOURCE = REFERENCE / 'source/tarta-wiki.json'
TARTA_ARCHIVED = REFERENCE / 'collections/monsters/tarta-wiki.yaml'
CHRONICA_ARCHIVED = REFERENCE / 'collections/monsters/chronica.yaml'


class MonsterImportThemeTests(FixtureTestCase):
    def test_tarta_retains_themes_from_current_and_renamed_compact_family_exports(self):
        family = FIXTURE_ROOT / 'data/monsters/dragons.yaml'
        current = yaml.safe_load(family.read_text(encoding='utf-8'))
        expected = {entry['reference']: entry['encounter_theme'] for entry in current['entries']
                    if entry.get('reference', '').startswith('https://tarta.fandom.com/')}
        self.assertEqual(len(expected), 13)
        with tempfile.TemporaryDirectory() as directory:
            exported = Path(directory) / 'dragons.yaml'
            for entry in current['entries']:
                entry.update(name='Local ' + entry['name'], hp='999999')
            exported.write_text(yaml.safe_dump(current, sort_keys=False), encoding='utf-8')
            for source in (family, exported):
                with self.subTest(source=source):
                    proposed = tarta.build(TARTA_SOURCE, themes_from=source)['entries']
                    self.assertEqual({entry['source_ref']: entry.get('encounter_theme') for entry in proposed}, expected)
                    self.assertTrue(all(entry['hp'] != '999999' for entry in proposed))

    def test_chronica_retains_themes_from_current_and_renamed_compact_family_exports(self):
        family = FIXTURE_ROOT / 'data/monsters/orcs.yaml'
        current = yaml.safe_load(family.read_text(encoding='utf-8'))
        expected = {entry['reference']: entry['encounter_theme'] for entry in current['entries']
                    if entry.get('reference', '').startswith('Chronica ')}
        self.assertTrue(expected)
        with tempfile.TemporaryDirectory() as directory:
            exported = Path(directory) / 'orcs.yaml'
            for entry in current['entries']:
                entry.update(name='Local ' + entry['name'], hp='999999')
            exported.write_text(yaml.safe_dump(current, sort_keys=False), encoding='utf-8')
            for source in (family, exported):
                with self.subTest(source=source):
                    proposed = [{'id': f'proposal-{index}', 'name': f'Imported creature {index}',
                                 'source_ref': reference, 'hp': 7} for index, reference in enumerate(expected)]
                    chronica.retain_encounter_themes(proposed, source)
                    self.assertEqual({entry['source_ref']: entry.get('encounter_theme') for entry in proposed}, expected)
                    self.assertTrue(all(entry['hp'] == 7 for entry in proposed))

    def test_retention_helpers_preserve_scalar_or_list_shape_and_normalize_labels(self):
        for module in (workbook, chronica):
            for value, expected in (
                    ('  Glass markets  ', 'Glass markets'),
                    (['  Glass markets  '], ['Glass markets']),
                    (['Glass markets', '  Night encounters '], ['Glass markets', 'Night encounters'])):
                with self.subTest(importer=module.__name__, value=value), tempfile.TemporaryDirectory() as directory:
                    path = Path(directory) / 'themes.yaml'
                    path.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                        {'name': 'Glass courier', 'details': {'id': 'courier', 'encounter_theme': value, 'hp': 999}}]}), encoding='utf-8')
                    entries = [{'name': 'Glass courier', 'id': 'courier', 'hp': 7}]
                    module.retain_encounter_themes({'entries': entries} if module is workbook else entries, path)
                    self.assertEqual(entries[0], {'name': 'Glass courier', 'id': 'courier', 'hp': 7, 'encounter_theme': expected})

    def test_retention_helpers_reject_invalid_or_duplicate_theme_labels(self):
        for module in (workbook, chronica):
            for value in ([], ['Glass markets', None], ['Night', ' night '], ['Glass markets', 'Glass  markets']):
                with self.subTest(importer=module.__name__, value=value), tempfile.TemporaryDirectory() as directory:
                    path = Path(directory) / 'themes.yaml'
                    path.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                        {'name': 'Glass courier', 'id': 'courier', 'encounter_theme': value}]}), encoding='utf-8')
                    entries = [{'name': 'Glass courier', 'id': 'courier', 'hp': 7}]
                    with self.assertRaisesRegex(ValueError, 'Glass courier: encounter_theme'):
                        module.retain_encounter_themes({'entries': entries} if module is workbook else entries, path)

    def test_tarta_regeneration_retains_a_nested_list_of_themes_by_stable_id(self):
        archived = yaml.safe_load(TARTA_ARCHIVED.read_text(encoding='utf-8'))
        identity = archived['entries'][0]['id']
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'nested-dragons.yaml'
            existing.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Locally renamed dragon', 'details': {'id': identity,
                 'encounter_theme': [' Glass markets ', 'Night encounters'], 'hp': '999999'}}]}), encoding='utf-8')
            document = tarta.build(TARTA_SOURCE, themes_from=existing)
            entry = next(row for row in document['entries'] if row['id'] == identity)
            self.assertEqual(entry['encounter_theme'], ['Glass markets', 'Night encounters'])
            self.assertNotEqual(entry['hp'], '999999')

    def test_tarta_regeneration_retains_nested_rule_metadata(self):
        archived = yaml.safe_load(TARTA_ARCHIVED.read_text(encoding='utf-8'))
        identity = archived['entries'][0]['id']
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'nested-dragons.yaml'
            existing.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Locally renamed dragon', 'group': 'Local dragons', 'details': {
                    'id': identity, 'encounter_theme': 'Nested glass markets',
                    'hp': '999999'}}]}), encoding='utf-8')
            document = tarta.build(TARTA_SOURCE, themes_from=existing)
            entry = next(row for row in document['entries'] if row['id'] == identity)
            self.assertEqual(entry.get('encounter_theme'), 'Nested glass markets')
            self.assertNotEqual(entry['hp'], '999999')
            self.assertNotEqual(entry['group'], 'Local dragons')

    def test_tarta_regeneration_retains_metadata_from_a_root_collection_list(self):
        archived = yaml.safe_load(TARTA_ARCHIVED.read_text(encoding='utf-8'))
        identity = archived['entries'][0]['id']
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'mixed-collections.yaml'
            existing.write_text(yaml.safe_dump([
                {'section': 'rules', 'entries': []},
                {'section': 'monsters', 'entries': [
                    {'name': 'Local dragon', 'id': identity,
                     'encounter_theme': 'Root list markets', 'hp': '999999'},
                    {'name': 'Local creature note', 'details': 'No stable metadata to retain.'}]}]), encoding='utf-8')
            document = tarta.build(TARTA_SOURCE, themes_from=existing)
            entry = next(row for row in document['entries'] if row['id'] == identity)
            self.assertEqual(entry.get('encounter_theme'), 'Root list markets')
            self.assertNotEqual(entry['hp'], '999999')

    def test_tarta_regeneration_accepts_empty_local_collection(self):
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'empty-dragons.yaml'
            existing.write_text('section: monsters\nentries: []\n', encoding='utf-8')
            document = tarta.build(TARTA_SOURCE, themes_from=existing)
            self.assertEqual(len(document['entries']), 13)
            self.assertTrue(all('encounter_theme' not in row for row in document['entries']))

    def test_tarta_regeneration_rejects_mixed_flat_and_nested_metadata(self):
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'invalid-dragons.yaml'
            existing.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Local dragon', 'id': 'flat-id', 'details': {
                    'id': 'nested-id', 'encounter_theme': 'Ambiguous markets'}}]}), encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'invalid-dragons.yaml:.*details cannot be mixed'):
                tarta.build(TARTA_SOURCE, themes_from=existing)

    def test_tarta_regeneration_retains_a_local_theme_by_stable_id(self):
        archived = yaml.safe_load(TARTA_ARCHIVED.read_text(encoding='utf-8'))
        identity = archived['entries'][0]['id']
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'local-dragons.yaml'
            existing.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Locally renamed dragon', 'id': identity,
                 'encounter_theme': 'Glass markets', 'hp': '999999'}]}), encoding='utf-8')
            document = tarta.build(TARTA_SOURCE, themes_from=existing)
            entry = next(row for row in document['entries'] if row['id'] == identity)
            self.assertEqual(entry.get('encounter_theme'), 'Glass markets')
            self.assertNotEqual(entry['hp'], '999999')
            self.assertEqual(existing.read_text(encoding='utf-8'), yaml.safe_dump({
                'section': 'monsters', 'entries': [
                    {'name': 'Locally renamed dragon', 'id': identity,
                     'encounter_theme': 'Glass markets', 'hp': '999999'}]}))

    def test_chronica_regeneration_retains_a_local_theme_by_stable_id(self):
        archived = yaml.safe_load(CHRONICA_ARCHIVED.read_text(encoding='utf-8'))
        identity = archived['entries'][0]['id']
        with tempfile.TemporaryDirectory() as directory:
            existing = Path(directory) / 'campaign.yaml'
            existing.write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Locally renamed creature', 'id': identity,
                 'encounter_theme': 'New campaign theme', 'hp': '999999'}]}), encoding='utf-8')
            spells = chronica.spell_catalog(FIXTURE_ROOT / 'data')
            with patch.object(chronica, 'spell_catalog', return_value=spells), patch.multiple(
                    chronica, REFERENCE=REFERENCE,
                    PROFILES=REFERENCE / 'source/chronica-profiles.json',
                    RESEARCH=REFERENCE / 'source/chronica-score-research.json'):
                document = chronica.build(source=REFERENCE / 'source/chronica-monsters.json',
                                          fills=REFERENCE / 'source/chronica-fills.json', output=existing)
            entry = next(row for row in document['entries'] if row['id'] == identity)
            self.assertEqual(entry.get('encounter_theme'), 'New campaign theme')
            self.assertNotEqual(entry['hp'], '999999')
            written = yaml.safe_load(existing.read_text(encoding='utf-8'))
            self.assertEqual(written, document)

    def test_workbook_regeneration_retains_a_local_theme_without_old_stats(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / 'creatures.xlsx'
            source.write_bytes(workbook_bytes([
                (1, {'A': 'name'}), (2, {'A': 'Glass courier', 'F': '7'})]))
            output = root / 'generated'
            catalog = root / 'catalog'
            catalog.mkdir()
            shutil.copyfile(FIXTURE_ROOT / 'data/rules-config.yaml', catalog / 'rules-config.yaml')
            args = [str(source), '--output-dir', str(output), '--catalog-dir', str(catalog)]
            self.assertEqual(workbook.main(args), 0)
            generated = output / 'monsters.yaml'
            document = yaml.safe_load(generated.read_text(encoding='utf-8'))
            document['entries'][0]['encounter_theme'] = 'Couriers & caravans'
            document['entries'][0]['hp'] = '999999'
            generated.write_text(yaml.safe_dump(document), encoding='utf-8')
            self.assertEqual(workbook.main(args), 0)
            entry = yaml.safe_load(generated.read_text(encoding='utf-8'))['entries'][0]
            self.assertEqual(entry.get('encounter_theme'), 'Couriers & caravans')
            self.assertEqual(entry['hp'], '7')
            self.assertEqual(workbook.main([*args, '--check']), 0)


if __name__ == '__main__':
    unittest.main()
