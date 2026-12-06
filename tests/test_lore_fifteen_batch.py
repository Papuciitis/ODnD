"""The fifteen lore candidates become sourced, honest current adaptations."""
import json, re, unittest
from pathlib import Path
import yaml
from odnd.catalog.compiler import compile_data
ROOT = Path(__file__).resolve().parents[1]
EXPECTED = {'Purple Skullback Spider': 'spiders', 'Great Pox Rat': 'monstrosities', 'Primeval Storm Ogre': 'ogres', 'Elder Furnace Bull': 'monstrosities', 'Pale Polar Sea Wyrm': 'monstrosities', 'Black Trench Sea Wyrm': 'monstrosities', 'Foul-Gas Barking Toad': 'beasts', 'War-Bound Toad Behemoth': 'monstrosities', 'Undead-Quelling Crystal Breather': 'aberrations', 'Sentient Toll Bridge': 'constructs', 'Lure-Stump Ambusher': 'plants', 'Bedsheet Phantom': 'undead', 'Armor-Eating Tree Bear': 'monstrosities', 'Bedsheet Ghoul': 'undead', 'Famine Spirit': 'fiends'}
BATCH = {'id': '2026-12-06-lore-fifteen', 'label': 'Creatures from legend and forgotten lore', 'order': 18}

class LoreFifteenTests(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.sections = {s['key']: s['entries'] for s in compile_data(ROOT / 'data')}
        cls.monsters = {e['name']: e for e in cls.sections['monsters']}

    def test_all_fifteen_have_one_canonical_family_and_batch(self):
        for name, family in EXPECTED.items():
            with self.subTest(name=name):
                self.assertTrue(name in self.monsters, name)
                e = self.monsters[name]
                self.assertEqual(e['source'], f'monsters/{family}.yaml')
                self.assertEqual({**e['details']['source_addition_batch'], 'order': int(e['details']['source_addition_batch']['order'])}, BATCH)
                self.assertEqual(sum((m['name'] == name for m in self.sections['monsters'])), 1)

    def test_complete_authored_cores_are_not_claimed_as_printed_statblocks(self):
        for name in EXPECTED:
            with self.subTest(name=name):
                self.assertTrue(name in self.monsters, name)
                d = self.monsters[name]['details']
                for key in ('size', 'type', 'alignment', 'cr', 'ac', 'hp', 'speed', 'block', 'block_rules'):
                    self.assertTrue(d.get(key), (name, key))
                self.assertEqual(set(d['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
                self.assertTrue(all((1 <= int(v) <= 40 for v in d['abilities'].values())))
                self.assertEqual(d['ability_score_status'], 'authored')
                self.assertTrue(d['actions'])
                self.assertNotIn('original_5e', d)
                self.assertTrue(d['original_lore']['facts'])
                self.assertEqual(d['source_completion']['authored_challenge'], 'true')
                self.assertIn('authored', d['source_ability_scores']['method'].lower())

    def test_online_origin_links_and_source_limits_are_preserved(self):
        for name in EXPECTED:
            self.assertTrue(name in self.monsters, name)
            d = self.monsters[name]['details']
            refs = d['source_references']
            self.assertTrue(any((r.get('url', '').startswith(('https://', 'http://')) and r.get('supports') for r in refs)), name)
            self.assertTrue(d['original_lore']['limitations'])
            self.assertTrue(d['conversion_notes'])
            self.assertTrue(d['replacement_sources'])

    def test_root_captive_escapes_only_on_its_own_turn(self):
        d = self.monsters['Lure-Stump Ambusher']['details']
        text = next((t['description'] for t in d['traits'] if t['name'] == 'Root Holds'))
        self.assertIn('At the start of each of its turns, a captive', text)
        self.assertNotIn('At the start of each turn a captive', text)

    def test_historical_lore_status_survives_integration(self):
        inv = json.loads((ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
        names = json.loads((ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
        for name in EXPECTED:
            r = next((r for r in inv['records'] if r['proposed_name'] == name))
            n = next((r for r in names['entries'] if r['name'] == name))
            self.assertEqual(r['status'], 'Lore only')
            self.assertEqual((r['import_status'], r['addition_batch']), ('added', BATCH['id']))
            self.assertEqual((n['import_status'], n['addition_batch']), ('added', BATCH['id']))
        self.assertEqual(inv['added_count'], sum((r.get('import_status') == 'added' for r in inv['records'])))
        self.assertEqual(inv['queued_candidate_count'], sum((r.get('import_status') != 'added' and r['status'] != 'Cross-reference' for r in inv['records'])))

    def test_ordinary_attacks_use_current_block_and_save_powers_remain_separate(self):
        for name in EXPECTED:
            self.assertTrue(name in self.monsters, name)
            d = self.monsters[name]['details']
            found = 0
            for row in d['actions']:
                text = row['description']
                m = re.search('([+-]\\d+) to hit', text)
                if m:
                    found += 1
                    self.assertIn(f'Block DC {int(m[1]) + 8}', text, (name, row['name']))
            if name == 'Sentient Toll Bridge':
                self.assertEqual(found, 0)
                self.assertTrue(any(('save' in a['description'].lower() and 'cannot be Blocked' in a['description'] for a in d['actions'])))
            else:
                self.assertGreater(found, 0, name)
if __name__ == '__main__':
    unittest.main()
