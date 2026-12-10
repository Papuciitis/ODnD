"""Contents headings become researched current profiles without invented book evidence."""
import json
import re
import unittest
from tests.fixture_data import FixtureTestCase, FIXTURE_ROOT, compile_fixture_data as compile_data
ROOT = FIXTURE_ROOT
ORIGINALS = {'Astereater', 'Beholder Mage', 'Beholder Mage Veteran', 'Minor Beholder Spawn', 'Elite Beholder Spawn', 'Director', 'Elder Orb', 'Examiner', 'Eye of Flame', 'Eye of Frost', 'Eye of Shadow', 'Eye of the Deep', 'Eyeball', 'Ghost Beholder', 'Doomsphere', 'Gorbel', 'Gouger', 'Hive Mother', 'Kasharin', 'Lensman', 'Observer', 'Orbus', 'Overseer', 'Watcher'}
BATCH = {'id': '2026-12-06-contents-creatures', 'label': 'Ocular creatures from forgotten editions', 'order': 19}

class ContentsCreatureTests(FixtureTestCase):

    @classmethod
    def setUpClass(cls):
        cls.sections = {s['key']: s['entries'] for s in compile_data(ROOT / 'data')}
        cls.batch = [e for e in cls.sections['monsters'] if e['details'].get('source_addition_batch', {}).get('id') == BATCH['id']]
        cls.by_original = {e['details']['original_name']: e for e in cls.batch}

    def test_all_twenty_four_contents_identities_have_unique_current_owners(self):
        self.assertEqual(len(self.batch), 24)
        self.assertEqual(set(self.by_original), ORIGINALS)
        self.assertEqual(len({e['name'] for e in self.batch}), 24)
        self.assertEqual(len({e['entryId'] for e in self.batch}), 24)
        for e in self.batch:
            b = e['details']['source_addition_batch']
            self.assertEqual({**b, 'order': int(b['order'])}, BATCH)
            self.assertIn(e['source'], ('monsters/aberrations.yaml', 'monsters/undead.yaml'))

    def test_authored_cores_and_external_rules_are_distinct_from_uninspected_contents(self):
        self.assertEqual(len(self.batch), 24)
        for e in self.batch:
            d = e['details']
            for k in ('size', 'type', 'alignment', 'cr', 'ac', 'hp', 'speed', 'block', 'block_rules', 'actions'):
                self.assertTrue(d.get(k), (e['name'], k))
            self.assertEqual(set(d['abilities']), {'str', 'dex', 'con', 'int', 'wis', 'cha'})
            self.assertTrue(all((1 <= int(v) <= 40 for v in d['abilities'].values())), e['name'])
            self.assertEqual(d['ability_score_status'], 'authored')
            self.assertNotIn('original_5e', d)
            self.assertTrue(d['original_contents']['limitations'])
            self.assertTrue(d['source_research']['facts'])
            self.assertTrue(any((r.get('url', '').startswith(('https://', 'http://')) and r.get('supports') for r in d['source_references'])))
            self.assertTrue(d['conversion_notes'])

    def test_ghost_and_rotted_identities_are_undead_with_distinct_current_roles(self):
        self.assertEqual(len(self.batch), 24)
        for name in ('Ghost Beholder', 'Doomsphere', 'Kasharin'):
            e = self.by_original[name]
            self.assertEqual(e['source'], 'monsters/undead.yaml')
            self.assertEqual(e['details']['type'], 'undead')
        self.assertNotEqual(self.by_original['Ghost Beholder']['details']['actions'], self.by_original['Doomsphere']['details']['actions'])

    def test_named_casters_use_only_real_current_compendium_spell_rules(self):
        self.assertEqual(len(self.batch), 24)
        spells = {(e['name'], e['group']): e for e in self.sections['spells']}
        for name in ('Beholder Mage', 'Beholder Mage Veteran', 'Elder Orb'):
            d = self.by_original[name]['details']
            self.assertTrue(d.get('spell_references'), name)
            for r in d['spell_references']:
                self.assertIn((r['name'], r['group']), spells)
                self.assertEqual(r['current_rule'], spells[r['name'], r['group']]['details'])

    def test_caster_slot_and_concentration_procedures_are_in_the_rendered_description(self):
        self.assertEqual(len(self.batch), 24)
        for name in ('Beholder Mage', 'Beholder Mage Veteran', 'Elder Orb'):
            text = self.by_original[name]['details']['spellcasting'].get('description', '')
            self.assertTrue(text, name)
            self.assertIn('concentration', text.lower())
            self.assertIn('week', text.lower())
            self.assertIn('Constitution', text)

    def test_central_cones_do_not_reaim_on_every_combatants_turn(self):
        self.assertEqual(len(self.batch), 24)
        for name in ('Elder Orb', 'Hive Mother', 'Gouger'):
            traits = self.by_original[name]['details']['traits']
            cone = next((t['description'] for t in traits if 'cone' in t['description'].lower() and ('central' in t['description'].lower() or 'suppressing' in t['name'].lower())))
            self.assertNotRegex(cone, '(?i)at the start of (?:each|every) turn\\b')

    def test_asteroid_belly_preserves_continuous_breath_deprivation(self):
        d = self.by_original['Astereater']['details']
        text = next((t['description'] for t in d['traits'] if t['name'] == 'Digestive Belly'))
        self.assertIn('prior uninterrupted deprivation', text)
        self.assertIn('can actually breathe', text)

    def test_remaining_eye_concentration_powers_have_damage_checks(self):
        for original, bonus in (('Director', '+4'), ('Examiner', '+3')):
            d = self.by_original[original]['details']
            rule = next((t['description'] for t in d['traits'] if t['name'] == 'Concentration Damage Checks'), '')
            self.assertTrue(rule, original)
            self.assertIn(bonus, rule)
            self.assertIn('damage', rule.lower())

    def test_blind_helm_crew_targeting_has_a_specific_sight_exception(self):
        d = self.by_original['Orbus']['details']
        text = next((a['description'] for a in d['actions'] if a['name'] == 'Crew Channel'))
        self.assertIn('without sight', text)
        self.assertIn('Blinded', text)

    def test_possessing_eye_cannot_take_independent_body_actions(self):
        d = self.by_original['Ghost Beholder']['details']
        text = next((a['description'] for a in d['actions'] if a['name'].startswith('Ghostly Possession')))
        self.assertIn('cannot take independent actions', text)

    def test_inventory_retains_historical_contents_status_and_current_researched_names(self):
        self.assertEqual(len(self.batch), 24)
        inv = json.loads((ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
        names = json.loads((ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
        for original, e in self.by_original.items():
            r = next((r for r in inv['records'] if r['source_id'] == 'book-of-many-eyes' and r['source_name'] == original))
            n = next((r for r in names['entries'] if r['source_id'] == 'book-of-many-eyes' and r['source_name'] == original))
            self.assertEqual(r['status'], 'Contents only')
            self.assertEqual((r['import_status'], r['addition_batch'], r['proposed_name']), ('added', BATCH['id'], e['name']))
            self.assertEqual((n['import_status'], n['addition_batch'], n['name']), ('added', BATCH['id'], e['name']))
            self.assertEqual(r['family_file'], 'data/' + e['source'])
        self.assertEqual(inv['added_count'], sum((r.get('import_status') == 'added' for r in inv['records'])))
        self.assertEqual(inv['queued_candidate_count'], sum((r.get('import_status') != 'added' and r['status'] != 'Cross-reference' for r in inv['records'])))

    def test_ordinary_attacks_use_current_block_dcs(self):
        self.assertEqual(len(self.batch), 24)
        for e in self.batch:
            for field in ('actions', 'bonus_actions', 'reactions', 'legendary_actions'):
                for a in e['details'].get(field, []):
                    for m in re.finditer('([+-]\\d+) to hit', a.get('description', '')):
                        self.assertIn(f'Block DC {int(m[1]) + 8}', a['description'], (e['name'], a['name']))
if __name__ == '__main__':
    unittest.main()
