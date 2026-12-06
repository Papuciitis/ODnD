"""Encounter themes are optional editorial fields on their owning statblocks."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, REPO_ROOT
from pathlib import Path
import tempfile
import unittest

import yaml
from odnd.monsters.monster_themes import normalize_theme
from tests.catalog_expectations import (authored_monster_inventory, authored_monster_records,
                                  compiled_monster_inventory, monster_fields)


class MonsterThemeTests(FixtureTestCase):
    def labels(self, value):
        self.assertIsInstance(value, (str, list))
        values = [value] if isinstance(value, str) else value
        self.assertTrue(values)
        self.assertTrue(all(isinstance(name, str) and name.strip() for name in values))
        return values

    def test_all_current_profiles_keep_their_owning_source_themes(self):
        from odnd.catalog.compiler import compile_data as compile_live_data
        data_root = REPO_ROOT / 'data'
        sections = compile_live_data(data_root)
        self.assert_source_themes(data_root, sections)

    def assert_source_themes(self, data_root, sections):
        authored = list(authored_monster_records(data_root))
        for source, entry in authored:
            with self.subTest(source=source, name=entry['name']):
                if 'encounter_theme' in entry:
                    self.labels(entry['encounter_theme'])
        monsters = next(s for s in sections if s['key'] == 'monsters')['entries']
        self.assertEqual(compiled_monster_inventory(monsters), authored_monster_inventory(data_root))
        by_source = {(source, entry['group'].strip(), entry['name'].strip()): entry for source, entry in authored}
        # A supported override owns a complete replacement, including an omitted theme.
        for path in sorted(data_root.rglob('*')):
            if not path.is_file() or path.suffix.lower() not in {'.yaml', '.yml'}:
                continue
            document = yaml.safe_load(path.read_text(encoding='utf-8-sig'))
            for collection in document if isinstance(document, list) else [document]:
                if not isinstance(collection, dict) or collection.get('section') != 'monsters':
                    continue
                for override in collection.get('monster_overrides', []):
                    target = override['target']
                    identity = (target['source'].strip(), target['group'].strip(), target['name'].strip())
                    self.assertIn(identity, by_source)
                    by_source[identity] = monster_fields(override['entry'])
        for monster in monsters:
            owner = monster.get('monster_target', monster)
            identity = (owner['source'], owner['group'], owner['name'])
            self.assertIn(identity, by_source, 'The live theme check must accept supported source identities')
            original = by_source[identity]
            if 'encounter_theme' in original:
                expected = normalize_theme(original['encounter_theme'],
                                           f"{monster['source']}: {monster['name']}: encounter_theme")
                self.assertEqual(monster['details'].get('encounter_theme'), expected)
            else:
                self.assertNotIn('encounter_theme', monster['details'])

    def test_live_theme_check_accepts_override_renames_replacements_and_inline_summons(self):
        cases = [
            ('Original courier', 'Couriers', {'name': 'Winter courier', 'group': 'Winter couriers',
                                            'encounter_theme': ' Snow markets '}),
            ('Original courier', 'Couriers', {'name': 'Original courier', 'group': 'Couriers',
                                            'details': {'encounter_theme': [' Snow markets ', 'Winter roads']}}),
            ('Original courier', 'Couriers', {'name': 'Unclassified courier'}),
            ('Borrowed courier', 'Summoned creatures', {'name': 'Bound courier',
                                                       'encounter_theme': 'Workshop errands'}),
        ]
        for name, group, replacement in cases:
            with self.subTest(replacement=replacement), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                (root / 'couriers.yaml').write_text(yaml.safe_dump([
                    {'section': 'monsters', 'entries': [
                        {'name': 'Original courier', 'group': 'Couriers', 'encounter_theme': 'Glass markets'},
                        {'name': 'Courier peer', 'encounter_theme': ['Old roads']}]},
                    {'section': 'rules', 'entries': [
                        {'name': 'Borrow a courier', 'details': {'summons': [{'monster': {
                            'name': 'Borrowed courier', 'encounter_theme': 'River paths'}}]}}]},
                ]), encoding='utf-8')
                (root / 'overrides.yaml').write_text(yaml.safe_dump({
                    'section': 'monsters', 'entries': [], 'monster_overrides': [{
                        'target': {'source': 'couriers.yaml', 'group': group, 'name': name},
                        'entry': replacement}]}), encoding='utf-8')
                self.assert_source_themes(root, compile_data(root))

    def test_fixture_profiles_preserve_scalar_and_multiple_named_themes(self):
        monsters = next(s for s in compile_data() if s['key'] == 'monsters')['entries']
        by_name = {e['name']: e for e in monsters}
        labels = self.labels
        for name in ('Skeleton', 'animated skeleton', 'Death Titan'):
            self.assertIn('Horror & hauntings', labels(by_name[name]['details']['encounter_theme']))
        for name in ('Adult Red Dragon', 'Adult Steel Dragon', 'Adult Thulmara Dust dragon'):
            self.assertIn('Dungeons & lairs', labels(by_name[name]['details']['encounter_theme']))
        self.assertNotEqual(by_name['Skeleton']['group'], by_name['animated skeleton']['group'])
        self.assertIn('Waters & shores', labels(by_name['Sea Guardian']['details']['encounter_theme']))
        self.assertIn('Forests', labels(by_name['High Forest Orc']['details']['encounter_theme']))
        self.assertIn('Waters & shores', labels(by_name['Crystal Ooze']['details']['encounter_theme']))
        self.assertIn('Settlements & roads', labels(by_name['Goblin']['details']['encounter_theme']))
        self.assertEqual(set(labels(by_name['Storm Illusionist']['details']['encounter_theme'])),
                         {'Magic & artifice', 'Elemental forces'})

    def test_new_named_monster_and_new_theme_work_in_an_arbitrary_collection(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            document = {'section': 'monsters', 'entries': [
                {'name': 'Unregistered glass courier', 'group': 'New creatures',
                 'encounter_theme': 'Glass markets', 'hp': '13 (2d8 + 4)',
                 'original_5e': {'hp': '13'}},
                {'name': 'Unclassified courier', 'hp': '4'}]}
            (root / 'glass-creatures.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')
            monsters = next(s['entries'] for s in compile_data(root) if s['key'] == 'monsters')
            self.assertEqual(monsters[0]['details'], {
                'encounter_theme': 'Glass markets', 'hp': '13 (2d8 + 4)',
                'original_5e': {'hp': '13'}})
            self.assertEqual(monsters[0]['source'], 'glass-creatures.yaml')
            self.assertEqual(monsters[0]['group'], 'New creatures')
            self.assertNotIn('encounter_theme', monsters[1]['details'])

    def test_invalid_inline_theme_reports_the_monster_and_owning_source(self):
        for theme in ('', '  ', [], {}, [''], ['Glass markets', {}], ['Glass markets', ' glass  markets '],
                      ['Wilderness', '\ufeffWilderness']):
            with self.subTest(theme=theme), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                document = {'section': 'monsters', 'entries': [
                    {'name': 'Unregistered glass courier', 'encounter_theme': theme}]}
                (root / 'glass-creatures.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')
                with self.assertRaisesRegex(ValueError,
                        'glass-creatures.yaml: Unregistered glass courier: encounter_theme'):
                    compile_data(root)

    def test_typed_import_values_cannot_turn_numbers_or_objects_into_theme_names(self):
        for value in (3, False, ['Glass markets', 3], ['Glass markets', None], ['Glass markets', {}]):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, 'fixture: encounter_theme'):
                normalize_theme(value, 'fixture: encounter_theme')

    def test_multiple_local_themes_preserve_order_and_shape_without_a_registry(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'couriers.yaml').write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Glass courier', 'encounter_theme': [' \ufeffGlass markets\ufeff ', 'Winter roads'], 'hp': 13},
                {'name': 'Market courier', 'encounter_theme': ['Glass markets']},
                {'name': 'Single courier', 'encounter_theme': ' Glass markets '},
            ]}), encoding='utf-8')
            monsters = next(s['entries'] for s in compile_data(root) if s['key']=='monsters')
            self.assertEqual(monsters[0]['details']['encounter_theme'], ['Glass markets', 'Winter roads'])
            self.assertEqual(monsters[1]['details']['encounter_theme'], ['Glass markets'])
            self.assertEqual(monsters[2]['details']['encounter_theme'], 'Glass markets')
            self.assertEqual(monsters[0]['details']['hp'], '13')

    def test_embedded_summon_theme_is_validated_as_an_ordinary_monster(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            document = {'section': 'rules', 'entries': [
                {'name': 'Send a courier', 'summons': [{'monster': {
                    'name': 'Glass courier', 'encounter_theme': []}}]}]}
            (root / 'courier-spell.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')
            with self.assertRaisesRegex(ValueError,
                    'courier-spell.yaml: Glass courier: encounter_theme'):
                compile_data(root)

    def test_targeted_override_can_change_the_local_theme(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'couriers.yaml').write_text(yaml.safe_dump({
                'section': 'monsters', 'entries': [
                    {'name': 'Glass courier', 'group': 'Couriers',
                     'encounter_theme': 'Glass markets', 'hp': '13'}]}), encoding='utf-8')
            (root / 'local-edits.yaml').write_text(yaml.safe_dump({
                'section': 'monsters', 'entries': [], 'monster_overrides': [{
                    'target': {'source': 'couriers.yaml', 'group': 'Couriers', 'name': 'Glass courier'},
                    'entry': {'name': 'Frozen courier', 'group': 'Winter couriers',
                              'encounter_theme': 'Snow markets', 'hp': '17'}}]}), encoding='utf-8')
            monster = next(s['entries'][0] for s in compile_data(root) if s['key'] == 'monsters')
            self.assertEqual(monster['details']['encounter_theme'], 'Snow markets')
            self.assertEqual(monster['details']['hp'], '17')
            self.assertEqual(monster['source'], 'couriers.yaml')
            self.assertEqual(monster['monster_target']['name'], 'Glass courier')


if __name__ == '__main__':
    unittest.main()
