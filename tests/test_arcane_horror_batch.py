"""Printed arcane-horror cores, canonical spawn joins and source-state preservation."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

EXPECTED={
 'Cyclopean Mage-Hunter':(13,161,'9',[22,11,20,5,7,2],5000,4,'40 ft.','minotaurs','monstrosity','0 / +0 check'),
 'Mutation Vortex Beast':(14,207,'12',[20,12,21,8,12,6],8400,4,'30 ft.','aberrations','aberration','1 / +1 check'),
 'Prismatic Ooze':(7,379,'15',[18,5,22,8,18,4],13000,5,'20 ft., climb 20 ft., swim 20 ft.','oozes','ooze','0 / -3 check'),
}
BATCH={'id':'2026-12-06-arcane-horrors','label':'Arcane predators and mutation horrors','order':'16'}
class ArcaneHorrorBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={}
  for family in {v[7] for v in EXPECTED.values()}:
   for e in yaml.safe_load((FIXTURE_ROOT / f'data/monsters/{family}.yaml').read_text(encoding='utf-8-sig'))['entries']:
    if e['name'] in EXPECTED:cls.creatures[e['name']]=e
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf8'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures);return self.creatures[name]
 def test_printed_cores_speeds_defenses_and_passives(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb,speed,family,ctype,block) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name);o=self.archive[e['reference']]['original_5e']
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual((e['size'],e['type'],e['speed'],int(e['proficiency_bonus']),e['block']),('Huge',ctype,speed,pb,block))
    self.assertEqual((o['scores'],o['xp']),(scores,xp));self.assertIsNone(o['proficiency_bonus'])
    self.assertEqual(len(o['printed_ability_modifiers']),6)
  ooze=self.profile('Prismatic Ooze');o=self.archive[ooze['reference']]['original_5e']
  self.assertEqual((o['hp_dice'],o['saves'],o['senses']['passive_perception']),('23d20 + 138',{'INT':4,'WIS':9,'CHA':2},14))
  self.assertEqual(o['damage_immunities'],['acid']);self.assertEqual(o['condition_immunities'],[])
  self.assertNotIn('condition_immunities',ooze)
  for name in ('Cyclopean Mage-Hunter','Mutation Vortex Beast'):
   e=self.profile(name);self.assertEqual({s.strip() for s in e['condition_immunities'].split(',')},{'Charmed','Shaken','Afraid','Terrified'})
 def test_compiled_unique_family_batch_and_existing_spawn_link(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters');ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name];self.assertEqual(len(matches),1);e=matches[0]
   self.assertEqual(e['source'],f'monsters/{EXPECTED[name][7]}.yaml');self.assertEqual(e['details']['source_addition_batch'],BATCH)
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])));ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),3)
  self.assertEqual(len([e for e in compiled if e['name']=='Unstable Flesh Mutant']),1)
  native=self.profile('Mutation Vortex Beast')['summons'];self.assertEqual(native,[{'monster':'Unstable Flesh Mutant','label':'Unstable Flesh Mutant'}])
  self.assertEqual(self.profile('Mutation Vortex Beast')['summon_label'],'Spawnchange replacement')
 def test_inventory_and_names_join_added_profiles_without_retyping(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   e=self.profile(name);r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added',BATCH['id']));self.assertEqual(r['source_type'],e['meta'])
   n=next(e for e in names['entries'] if e['name']==name);self.assertEqual((n['import_status'],n['addition_batch']),('added',BATCH['id']))
 def test_printed_attacks_and_random_legendary_source_rules(self):
  for name,attacks in {'Cyclopean Mage-Hunter':{'Claw':9,'Rune-inscribed Rock':9,'Stomp':9},'Mutation Vortex Beast':{'Claw':9},'Prismatic Ooze':{'Pseudopod':9}}.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text);self.assertIn('Block DC '+str(bonus+8),text)
  e=self.profile('Mutation Vortex Beast');o=self.archive[e['reference']]['original_5e'];rules=o['ability_and_action_facts']['legendary_action_rules']
  self.assertEqual(rules['budget'],2);self.assertTrue(rules['timing']);self.assertTrue(rules['recovery'])
  self.assertEqual(rules['selection']['option_count'],6);self.assertIsNone(rules['selection']['printed_die'])
  original=o['ability_and_action_facts']['legendary_actions'];self.assertEqual(len(original),6)
  self.assertTrue(all(a['printed_cost'] is None for a in original));self.assertEqual(len(e['legendary_actions']),6)
  snapshot=json.loads((FIXTURE_ROOT / 'reference/monsters/source/arcane-horror-source-2026-12-06.json').read_text(encoding='utf8'))
  self.assertEqual(next(r['original_5e'] for r in snapshot['records'] if r['name']=='Mutation Vortex Beast')['ability_and_action_facts']['legendary_action_rules'],rules)
if __name__=='__main__':unittest.main()
