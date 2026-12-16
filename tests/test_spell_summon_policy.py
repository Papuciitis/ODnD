"""Spell source links resolve canonical creatures without owning their statblocks."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import yaml


class SpellSummonPolicyTests(FixtureTestCase):
    def compile(self, links=None, section='spells', **fields):
        spell = {'name': 'Call sentinel', 'group': 'arcane', 'lvl': 1, 'types': ['Conjuration'],
                 'effect': 'The sentinel obeys you; grant it +2 AC for this casting.', **fields}
        if links is not None:
            spell['summon_links'] = links
        if section == 'geomancy-review':
            spell['group'] = 'Pending spells'
        with TemporaryDirectory() as directory:
            root = Path(directory)
            (root/'monsters').mkdir()
            (root/'monsters/constructs.yaml').write_text(yaml.safe_dump({'section': 'monsters', 'entries': [
                {'name': 'Sentinel', 'id': 'sentinel', 'hp': 12, 'ac': '10 + casting bonus'},
                {'name': 'Moth', 'id': 'moth', 'hp': 1},
            ]}), encoding='utf-8')
            (root/'spell.yaml').write_text(yaml.safe_dump({'section': section, 'entries': [spell]}), encoding='utf-8')
            return {row['key']: row for row in compile_data(root)}

    def test_scalar_and_described_links_preserve_order_identity_notes_and_spell_modifications(self):
        catalog = self.compile([{'monster': 'sentinel', 'label': 'Created sentinel',
                                 'notes': 'Use this casting bonus.\nDo not add another turn.'}, 'Moth'])
        spell = catalog['spells']['entries'][0]
        self.assertEqual(spell['details']['effect'], 'The sentinel obeys you; grant it +2 AC for this casting.')
        self.assertNotIn('summon_links', spell['details'])
        self.assertEqual(spell['details']['summons'], [
            {'monster': 'Sentinel', 'entryId': '["monsters","id","sentinel"]',
             'label': 'Created sentinel', 'notes': 'Use this casting bonus.\nDo not add another turn.'},
            {'monster': 'Moth', 'entryId': '["monsters","id","moth"]'},
        ])
        self.assertEqual({row['source'] for row in catalog['monsters']['entries']}, {'monsters/constructs.yaml'})

    def test_pending_spell_reviews_resolve_the_same_canonical_monster_links(self):
        catalog = self.compile([{'monster': 'sentinel', 'notes': 'Pending rules.'}], section='geomancy-review')
        entry = catalog['geomancy-review']['entries'][0]
        self.assertEqual(entry['details']['summons'][0]['entryId'], '["monsters","id","sentinel"]')
        self.assertEqual(entry['details']['summons'][0]['notes'], 'Pending rules.')
        self.assertEqual(len(catalog['monsters']['entries']), 2)

    def test_spell_and_review_sources_reject_the_retired_summons_property(self):
        for section in ('spells', 'geomancy-review'):
            for value in ([], [{'monster': 'Sentinel'}], [{'monster': {'name': 'Inline creature', 'hp': 8}}]):
                with self.subTest(section=section, value=value), self.assertRaisesRegex(
                        ValueError, r'spell.yaml:.*Call sentinel.*summons.*summon_links'):
                    self.compile(section=section, summons=value)

    def test_link_mappings_reject_monster_blocks_and_invalid_or_unknown_fields(self):
        for link, message in [
            ({'monster': {'name': 'Inline creature', 'hp': 8}}, 'monster.*text'),
            ({'notes': 'No creature'}, 'monster.*text'),
            ({'monster': 'sentinel', 'hp': 8}, 'unknown.*hp'),
            ({'monster': 'sentinel', 'label': []}, 'label.*text'),
            ({'monster': 'sentinel', 'notes': {'value': 'Not text'}}, 'notes.*text'),
        ]:
            with self.subTest(link=link), self.assertRaisesRegex(ValueError, 'spell.yaml:.*summon_links.*' + message):
                self.compile([link])

    def test_duplicate_links_cannot_hide_behind_mapping_or_name_id_variants(self):
        with self.assertRaisesRegex(ValueError, r'spell.yaml:.*summon_links.*duplicate.*Sentinel'):
            self.compile(['Sentinel', {'monster': 'sentinel', 'notes': 'A second name for the same creature.'}])


class PublishedSpellSummonTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = FIXTURE_ROOT
        cls.catalog = {row['key']: row for row in compile_data(cls.root / 'data')}
        cls.monsters = {row['entryId']: row for row in cls.catalog['monsters']['entries']}
        cls.spells = {row['name']: row for row in cls.catalog['spells']['entries']}

    def test_all_current_spell_links_resolve_canonical_families_without_inline_source(self):
        linked = 0
        for folder in ('spells', 'draft-spells', 'geomancy-review'):
            for path in (self.root / 'data'/folder).glob('*.yaml'):
                document = yaml.safe_load(path.read_text(encoding='utf-8'))
                for source in document['entries']:
                    with self.subTest(path=path.name, spell=source['name']):
                        self.assertNotIn('summons', source)
                        for link in source.get('summon_links', []):
                            self.assertIsInstance(link.get('monster') if isinstance(link, dict) else link, str)
                            linked += 1
        self.assertGreater(linked, 25)
        for section in ('spells', 'geomancy-review'):
            for spell in self.catalog[section]['entries']:
                for link in spell['details'].get('summons', []):
                    target = self.monsters[link['entryId']]
                    self.assertTrue(target['source'].startswith('monsters/'), (spell['name'], target['source']))
                    self.assertEqual(link['monster'], target['name'])

    def test_stat_moves_keep_creation_choices_control_and_higher_level_changes(self):
        cases = {
            'Animate arcane golem': ('Arcane golem', ['Made of stone', 'Made of wood', 'Made of metal', 'Small', 'Large']),
            'Create undead warrior': ('Undead warrior', ['On creation, roll 4d4', "2 feats of the caster's choice"]),
            'Skeletal servant': ('Skeletal servant stat block', ['1 feat', 'Skeletal servant type', 'psychically messaged']),
            'Necrofungus': ('Necrofungus undead', ['Limited-lifespan', 'Doubles bonuses', 'Multi-form']),
            'Summon greater elemental': ('Greater elemental', ['Choose an elemental type', '3d4 turns', 'lock a rest die']),
        }
        for name, (retired_field, retained) in cases.items():
            details = self.spells[name]['details']
            self.assertNotIn(retired_field, details)
            self.assertTrue(details.get('summons'), name)
            for text in retained:
                self.assertIn(text, details['effect'], (name, text))
        self.assertIn('material', self.spells['Animate arcane golem']['details']['components'].lower())
        self.assertIn('increase all ability scores by 1', self.spells['Animate arcane golem']['details']['higher_levels'])

    def test_completed_creatures_keep_exact_fixed_printed_hp_and_ac(self):
        by_name = {row['name']: row for row in self.monsters.values()}
        for name, hp, ac in [('Minor wisp', '4', '20'), ('Servant wisp', '2', '10'),
                             ('Poisoned spiderling', '1', '13'), ('Animated item', '10', '18')]:
            with self.subTest(name=name):
                details = by_name[name]['details']
                self.assertEqual((details['hp'], details['ac']), (hp, ac))
                self.assertIn('abilities', details)
                self.assertIn('cr', details)
                self.assertEqual(details['ability_score_status'], 'reconstructed')
                self.assertIn('statistics', details['source_original'])
        self.assertIn('cannot be blocked', by_name['Poisoned spiderling']['details']['actions'][0]['description'])

    def test_summon_profiles_keep_printed_block_and_special_saves(self):
        by_name = {row['name']: row['details'] for row in self.monsters.values()}
        for name, pool, check in [('Lesser skeleton', 2, 4), ('Necrofungus undead', 2, 5),
                                  ('Shadow apparition', 3, 7), ('Dark spirit', 3, 6),
                                  ('Bound wraith', 3, 6), ('Greater elemental', 6, 6)]:
            with self.subTest(name=name):
                self.assertEqual(by_name[name]['block'], f'{pool} pool / +{check} check')
                self.assertIn('statistics', by_name[name]['source_original'])
        siege = by_name['Siege golem']
        self.assertNotIn('CON +10', siege['saving_throws'])
        self.assertNotIn('STR +10', siege['saving_throws'])
        rules = ' '.join(trait['description'] for trait in siege['traits'])
        self.assertIn('CON +10, STR +10', rules)
        self.assertIn('automatically fails dex saves', siege['saving_throws'].lower())
        self.assertEqual(by_name['Minor wisp']['saving_throws'], 'Automatically fails all saves.')
        self.assertNotIn('saves', by_name['Minor wisp'])

    def test_command_restrictions_keep_the_original_direct_open_sunlight_qualifier(self):
        for name in ('Bind wraith', 'Rile dark spirits'):
            with self.subTest(spell=name):
                effect = self.spells[name]['details']['effect']
                self.assertIn('cannot willingly enter direct open sunlight unless commanded', effect)
                self.assertNotIn('enter the light unless commanded', effect)


if __name__ == '__main__':
    unittest.main()
