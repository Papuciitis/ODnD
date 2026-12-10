"""Printed horror cores, current equipment and multi-family catalog joins."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

EXPECTED={
 'Many-Eyed Maw Demon':(14,52,'2',[15,11,14,10,10,6],450,2,'25 ft.','fiends','fiend'),
 'Unstable Flesh Mutant':(13,76,'2',[17,16,18,4,6,2],450,2,'20 ft.','aberrations','aberration'),
 'Madness Chimera':(13,180,'7',[19,7,18,13,16,1],2900,3,'30 ft., fly 30 ft.','monstrosities','monstrosity'),
 'Pike Slime':(16,30,'1',[17,4,15,4,8,1],200,2,'10 ft.','monstrosities','monstrosity'),
 'Tentacled Guardian':(10,16,'1/4',[13,11,12,10,10,11],50,2,'30 ft.','humanoid-horrors','monstrosity'),
 'Shardscale Dragon':(23,337,'20',[25,19,24,6,16,4],25000,6,'50 ft., burrow 30 ft.','dragons','dragon'),
}
ATTACKS={
 'Many-Eyed Maw Demon':{'Tentaclaw':4},'Unstable Flesh Mutant':{'Limb':5},
 'Madness Chimera':{'Claw':7,'Sly Tongue':7,'Tail':7},'Pike Slime':{'Pike':5},
 'Tentacled Guardian':{'Tentacle Spike':3,'Water Jet':2},'Shardscale Dragon':{'Bite':13,'Claw':13,'Tail':13},
}
class MutantHorrorBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={}
  for family in {v[7] for v in EXPECTED.values()}:
   for e in yaml.safe_load((FIXTURE_ROOT / f'data/monsters/{family}.yaml').read_text(encoding='utf-8-sig'))['entries']:
    if e['name'] in EXPECTED:cls.creatures[e['name']]=e
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures)
  return self.creatures[name]
 def test_printed_cores_movement_type_and_unprinted_proficiency(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb,speed,family,ctype) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name)
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual((int(e['proficiency_bonus']),e['speed'],e['type']),(pb,speed,ctype))
    o=self.archive[e['reference']]['original_5e']
    self.assertEqual((o['scores'],o['xp']),(scores,xp))
    self.assertIsNone(o['proficiency_bonus'])
    self.assertEqual(len(o['printed_ability_modifiers']),6)
 def test_compiled_profiles_join_unique_source_and_batch(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters');ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name];self.assertEqual(len(matches),1,name);e=matches[0]
   self.assertEqual(e['source'],f'monsters/{EXPECTED[name][7]}.yaml')
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-06-mutant-horrors','label':'Mutants and deep-dungeon horrors','order':'14'})
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])))
   self.assertTrue(e['details']['conversion_notes']);ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),6)
 def test_inventory_and_names_join_added_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   e=self.profile(name);r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-06-mutant-horrors'))
   self.assertEqual(r['source_type'],e['meta'])
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_printed_attacks_equipment_and_absent_generic_immunities(self):
  for name,attacks in ATTACKS.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text);self.assertIn('Block DC '+str(bonus+8),text)
   self.assertNotIn('damage_immunities',e)
  for name in ('Many-Eyed Maw Demon','Madness Chimera','Tentacled Guardian','Shardscale Dragon'):
   self.assertNotIn('condition_immunities',self.profile(name))
  self.assertEqual(self.profile('Pike Slime')['block'],'1 / +5 check')
  self.assertEqual(self.profile('Madness Chimera')['block'],'0 / -2 check')
  for name,dice in [('Madness Chimera','19d10 + 76'),('Pike Slime','4d10 + 8'),('Shardscale Dragon','25d12 + 175')]:
   self.assertEqual(self.archive[self.profile(name)['reference']]['original_5e']['hp_dice'],dice)
  o=self.archive[self.profile('Shardscale Dragon')['reference']]['original_5e']
  self.assertEqual((o['skills']['Perception'],o['senses']['passive_perception']),(9,13))
  rules=o['ability_and_action_facts'].get('legendary_action_rules',{})
  self.assertEqual(rules.get('budget'),3)
  self.assertTrue(rules.get('timing'))
  self.assertTrue(rules.get('recovery'))
  snapshot=json.loads((FIXTURE_ROOT / 'reference/monsters/source/mutant-horror-source-2026-12-06.json').read_text(encoding='utf8'))
  original=next(r['original_5e'] for r in snapshot['records'] if r['name']=='Shardscale Dragon')
  self.assertEqual(original['ability_and_action_facts']['legendary_action_rules'],rules)
if __name__=='__main__':unittest.main()
