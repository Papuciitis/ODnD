"""Monster authoring cleanup must preserve the creatures real spells create."""

import json
from pathlib import Path
import subprocess
import unittest

import yaml

from compiler import RulesLoader, compile_data


ROOT = Path(__file__).resolve().parents[1]


class MonsterSummonPreservationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = {section['key']: section for section in compile_data(ROOT / 'data')}
        cls.monsters = {entry['entryId']: entry for entry in cls.catalog['monsters']['entries']}
        cls.by_name = {entry['name']: entry for entry in cls.monsters.values()}
        cls.golem = cls.by_name['Geochemical Golem']

    def test_authored_spell_links_use_unique_current_creature_names(self):
        """Removing author-maintained IDs must not leave a dangling spell selector."""
        names = [entry['name'] for entry in self.monsters.values()]
        for folder in ('spells', 'draft-spells', 'geomancy-review'):
            for path in sorted((ROOT / 'data' / folder).glob('*.yaml')):
                document = yaml.load(path.read_text(encoding='utf-8-sig'), Loader=RulesLoader)
                for spell in document['entries']:
                    for link in spell.get('summon_links', []):
                        name = link['monster'] if isinstance(link, dict) else link
                        with self.subTest(source=path.name, spell=spell['name'], creature=name):
                            self.assertEqual(names.count(name), 1,
                                             'Spell links must name one current canonical creature')

    def test_every_real_summon_resolves_to_its_expected_canonical_creature(self):
        """Catch lost links, wrong variants and links to a different monster family."""
        expected = {
            ('spells', 'Animate skull'): [('animated skull', 'monsters/undead.yaml')],
            ('spells', 'Conjure minor wisp'): [('Minor wisp', 'monsters/elementals.yaml')],
            ('spells', 'Create skeleton'): [('animated skeleton', 'monsters/undead.yaml')],
            ('spells', 'Mud servant'): [('Mud Servant', 'monsters/constructs.yaml'),
                                       ('mud golem', 'monsters/constructs.yaml')],
            ('spells', 'Create undead'): [('raised undead', 'monsters/undead.yaml')],
            ('spells', 'Lesser skeleton'): [('Lesser skeleton', 'monsters/undead.yaml')],
            ('spells', 'Animate arcane golem'): [('animated golem', 'monsters/constructs.yaml')],
            ('spells', 'Create undead warrior'): [('undead warrior', 'monsters/undead.yaml')],
            ('spells', 'Summon elemental'): [('summoned arcane elemental', 'monsters/elementals.yaml')],
            ('spells', 'Meld to the void'): [('Servant wisp', 'monsters/undead.yaml')],
            ('spells', 'Animate item'): [('Animated item', 'monsters/constructs.yaml')],
            ('spells', 'Raise zombies'): [('shambling undead', 'monsters/undead.yaml')],
            ('spells', 'Necrofungus'): [('Necrofungus undead', 'monsters/undead.yaml')],
            ('spells', 'Siege golem'): [('Siege golem', 'monsters/constructs.yaml')],
            ('spells', 'Shadow apparition'): [('Shadow apparition', 'monsters/undead.yaml')],
            ('spells', 'Skeletal servant'): [('skeleton servant', 'monsters/undead.yaml')],
            ('spells', 'Summon greater elemental'): [
                ('Greater elemental', 'monsters/elementals.yaml'),
                ('greater ice elemental', 'monsters/elementals.yaml'),
                ('greater fire elemental', 'monsters/elementals.yaml'),
                ('greater wind elemental', 'monsters/elementals.yaml'),
                ('greater lightning elemental', 'monsters/elementals.yaml'),
                ('greater crystal elemental', 'monsters/elementals.yaml'),
            ],
            ('spells', 'Summon cosmic trigon'): [('cosmic trigon', 'monsters/elementals.yaml')],
            ('spells', 'Rile dark spirits'): [('Dark spirit', 'monsters/undead.yaml')],
            ('spells', 'Bind wraith'): [('Bound wraith', 'monsters/undead.yaml')],
            ('spells', 'Spawn spiderlings'): [('Poisoned spiderling', 'monsters/spiders.yaml')],
            ('geomancy-review', 'Bloomguard'): [('Resilient Plant', 'monsters/plants.yaml')],
            ('geomancy-review', 'Geochemical Golem'): [('Geochemical Golem', 'monsters/earth-elementals.yaml')],
        }
        actual = {}
        for section in ('spells', 'geomancy-review'):
            for spell in self.catalog[section]['entries']:
                links = spell['details'].get('summons', [])
                if not links:
                    continue
                targets = []
                for link in links:
                    with self.subTest(section=section, spell=spell['name'], link=link):
                        target = self.monsters[link['entryId']]
                        self.assertEqual(link['monster'], target['name'])
                        targets.append((target['name'], target['source']))
                actual[(section, spell['name'])] = targets
        for spell, targets in expected.items():
            with self.subTest(section=spell[0], spell=spell[1]):
                self.assertIn(spell, actual)
                self.assertEqual(actual[spell], targets)

    def test_printed_spell_profiles_remain_visible_beside_standalone_defaults(self):
        """Archived conversion history must not swallow a spell's different live stats."""
        profiles = [
            ('Mud Servant', 'Mud servant', ['3d4 + casting bonus', '9 + casting bonus',
                                          'Block DC: 10 + casting bonus']),
            ('animated golem', 'Animate arcane golem', ['3d8 + 3 + 1d6 per casting bonus',
                                                       'AC: 14', 'Slam +5']),
            ('summoned arcane elemental', 'Summon elemental', ['HP: 4d8', 'regeneration 3',
                                                              '1d4 per native element']),
            ('cosmic trigon', 'Summon cosmic trigon', ['HP: 88', 'AC: 18', '8d8 radiant',
                                                     '80 ft', 'Heal 4d10']),
            ('Resilient Plant', 'Bloomguard', ['HP: 200', 'AC: 0', 'Regeneration: 20',
                                             '1d3+1 rounds', 'automatically fails all saves']),
            ('raised undead', 'Create undead', ['1d8 + con bonus', '12 + dex',
                                                'constitution save vs the damage taken +10']),
            ('undead warrior', 'Create undead warrior', ['2d8 + 1d6 * casting bonus',
                                                        '4d4 total', '2 reactions']),
            ('shambling undead', 'Raise zombies', ['1d12 + casting bonus', 'AC: 10',
                                                  'extend its lifetime by 1 day']),
            ('skeleton servant', 'Skeletal servant', ['HP: 5d12 +20', 'AC: 16',
                                                      'restore 1 block', 'Has 2 attacks']),
        ]
        for creature, spell, fragments in profiles:
            with self.subTest(creature=creature, spell=spell):
                traits = self.by_name[creature]['details']['traits']
                trait, = [row for row in traits if row['name'] == 'Statistics when created by ' + spell]
                for fragment in fragments:
                    self.assertIn(fragment, trait['description'])

    def test_golem_keeps_all_material_choices_and_their_live_effects(self):
        """Losing nested option IDs or numeric metadata silently disables configured effects."""
        details = self.golem['details']
        expected = [
            ('neodrakite', 'Neodrakite', 300), ('cerithal-stone', 'Cerithal Stone', 200),
            ('lanthara-crystal', 'Lanthara Crystal', 400), ('samarkium-ore', 'Samarkium Ore', 250),
            ('euralite-gem', 'Euralite Gem', 150), ('gadolix-shard', 'Gadolix Shard', 350),
            ('ytriun-metal', 'Ytriun Metal', 300), ('erbion-essence', 'Erbion Essence', 450),
            ('thulmara-dust', 'Thulmara Dust', 200), ('holmara-rock', 'Holmara Rock', 400),
            ('dyspraxium-salt', 'Dyspraxium Salt', 350), ('terbithal-resin', 'Terbithal Resin', 300),
        ]
        self.assertEqual([(option['id'], option['name'], int(option['cost_gp']))
                          for option in details['material_options']],
                         [('tarta-material:' + identity, name, cost) for identity, name, cost in expected])
        references = {entry['name']: entry['details']['source_golem_option']
                      for entry in self.catalog['rules']['entries']
                      if 'source_golem_option' in entry['details']}
        for option in details['material_options']:
            with self.subTest(material=option['name']):
                reference = references[option['name']]
                self.assertEqual(option['effect'], reference['effect'])
                self.assertEqual(option['cost_gp'], reference['cost_gp'])
                self.assertEqual(option.get('effects'), reference.get('effects'))
        policy = details['material_configuration']
        self.assertEqual((int(policy['maxChoices']), int(policy['minimumCostGp'])), (4, 1000))
        self.assertEqual([(int(row['count']), int(row['gp'])) for row in policy['surcharges']],
                         [(3, 400), (4, 2000)])
        self.assertIn('one to four distinct materials', details['material_rules'])
        self.assertIn('same material never stacks with itself', details['material_rules'])
        self.assertEqual((details['ac'], details['hp'], details['speed'], details['block']),
                         ('16 (natural armor)', '80', '30 ft., burrow 30 ft.', '0 pool / +0 check'))

    def test_real_material_preview_preserves_prices_bonuses_and_the_four_choice_limit(self):
        """Exercise the shared reader's actual calculation, not a Python copy of it."""
        script = r"""
const fs = require('node:fs');
require('./web/monster-views.js');
const entry = JSON.parse(fs.readFileSync(0, 'utf8')), before = JSON.stringify(entry);
const view = globalThis.MonsterViews, options = entry.details.material_options;
const policy = entry.details.material_configuration;
const run = names => {
    const result = view.materialConfiguration(options, names, policy);
    return {chosen: result.chosen.map(option => option.id), inactive: result.inactive,
            cost: result.cost, effects: result.effects};
};
const pair = ['tarta-material:lanthara-crystal', 'tarta-material:holmara-rock'];
console.log(JSON.stringify({
    empty: run([]), pair: run(pair),
    triple: run([...pair, 'tarta-material:gadolix-shard']),
    four: run([...pair, 'tarta-material:gadolix-shard', 'tarta-material:dyspraxium-salt']),
    five: run(options.slice(0, 5).map(option => option.id)),
    selection: view.configuredEntry(entry, pair).details.material_selection,
    unchanged: before === JSON.stringify(entry)
}));
"""
        process = subprocess.run(['node', '-e', script], cwd=ROOT, input=json.dumps(self.golem),
                                 text=True, capture_output=True, check=True)
        preview = json.loads(process.stdout)
        self.assertEqual(preview['empty']['cost'], 1000)
        self.assertEqual(preview['empty']['chosen'], [])
        self.assertEqual(preview['empty']['effects'],
                         {'ac': 0, 'meleeAttack': 0, 'meleeBlockDC': 0, 'meleeDamage': 0})
        self.assertEqual([preview[key]['cost'] for key in ('pair', 'triple', 'four', 'five')],
                         [1000, 1550, 3900, 3550])
        self.assertEqual(preview['pair']['effects'],
                         {'ac': 2, 'meleeAttack': 2, 'meleeBlockDC': 2, 'meleeDamage': 2})
        self.assertEqual(preview['pair']['chosen'],
                         ['tarta-material:lanthara-crystal', 'tarta-material:holmara-rock'])
        self.assertEqual(len(preview['five']['chosen']), 4)
        self.assertEqual(preview['five']['inactive'], ['tarta-material:euralite-gem'])
        self.assertEqual(preview['selection'], preview['pair']['chosen'])
        self.assertTrue(preview['unchanged'])

    def test_golem_review_builder_embeds_the_final_canonical_profile_without_granting_a_spell(self):
        review, = [entry for entry in self.catalog['geomancy-review']['entries']
                   if entry['name'] == 'Geochemical Golem']
        details = review['details']
        self.assertEqual(details['review_status'], 'needs-design')
        self.assertNotIn('Geochemical Golem', {entry['name'] for entry in self.catalog['spells']['entries']})
        self.assertEqual(details['review_builder']['target'], {
            'source': 'monsters/earth-elementals.yaml',
            'group': 'Tarta Homebrewery - Summons', 'name': 'Geochemical Golem',
        })
        embedded = details['review_builder']['entry']
        self.assertEqual(embedded, self.golem)
        self.assertIsNot(embedded, self.golem)
        self.assertEqual(details['summons'][0]['entryId'], embedded['entryId'])
        self.assertIsNot(embedded['details']['material_options'], self.golem['details']['material_options'])


if __name__ == '__main__':
    unittest.main()
