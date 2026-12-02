"""Encounter themes are optional editorial fields on their owning statblocks."""
from pathlib import Path
import tempfile
import unittest

import yaml

from compiler import compile_data
from catalog_expectations import (authored_monster_inventory, authored_monster_records,
                                  compiled_monster_inventory)

ROOT = Path(__file__).resolve().parents[1]


class MonsterThemeTests(unittest.TestCase):
    def test_all_current_profiles_keep_their_owning_source_themes(self):
        authored = list(authored_monster_records(ROOT / 'data'))
        for source, entry in authored:
            with self.subTest(source=source, name=entry['name']):
                self.assertIsInstance(entry.get('encounter_theme'), str)
                self.assertTrue(entry['encounter_theme'].strip())
        monsters = next(s for s in compile_data(ROOT / 'data') if s['key'] == 'monsters')['entries']
        self.assertEqual(compiled_monster_inventory(monsters), authored_monster_inventory(ROOT / 'data'))
        self.assertTrue(all(isinstance(e['details'].get('encounter_theme'), str)
                            and e['details']['encounter_theme'].strip() for e in monsters))
        by_name = {e['name']: e for e in monsters}
        for name in ('Skeleton', 'animated skeleton', 'Death Titan'):
            self.assertEqual(by_name[name]['details']['encounter_theme'], 'Tombs & restless dead')
        for name in ('Adult Red Dragon', 'Adult Steel Dragon', 'Adult Thulmara Dust dragon'):
            self.assertEqual(by_name[name]['details']['encounter_theme'], 'Dragons & their lairs')
        self.assertNotEqual(by_name['Skeleton']['group'], by_name['animated skeleton']['group'])
        self.assertEqual(by_name['Sea Guardian']['details']['encounter_theme'], 'Seas & coasts')
        self.assertEqual(by_name['Frostblade Sovereign']['details']['encounter_theme'], 'Frozen wastes')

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
        for theme in ('', '  ', [], {}):
            with self.subTest(theme=theme), tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                document = {'section': 'monsters', 'entries': [
                    {'name': 'Unregistered glass courier', 'encounter_theme': theme}]}
                (root / 'glass-creatures.yaml').write_text(yaml.safe_dump(document), encoding='utf-8')
                with self.assertRaisesRegex(ValueError,
                        'glass-creatures.yaml: Unregistered glass courier: encounter_theme'):
                    compile_data(root)

    def test_embedded_summon_theme_is_validated_as_an_ordinary_monster(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            document = {'section': 'spells', 'entries': [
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
