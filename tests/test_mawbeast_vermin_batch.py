"""Printed source retention and catalog integration for fungal mawbeasts and vermin."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json,re
import unittest
import yaml

# Independent visual transcription; fixed values are not recalculated from modifiers.
EXPECTED={
 'Mutant War Rat':('monstrosities',12,290,'12',[24,14,26,3,12,2],8400,4),
 'Acid Spore Beetle':('monstrosities',8,7,'1/8',[8,6,12,4,11,4],25,2),
 'Poison Spore Beetle':('monstrosities',8,7,'1/8',[8,6,12,4,11,4],25,2),
 'Fire-Spitting Crab Spider':('spiders',13,16,'1/4',[13,8,13,4,10,4],50,2),
 'Barb-Spitting Lizard':('monstrosities',15,32,'2',[14,11,13,3,10,5],450,2),
 'Cave Mawbeast':('fungal-mawbeasts',11,13,'1/4',[16,10,11,1,6,1],50,2),
 'Greater Cave Mawbeast':('fungal-mawbeasts',13,38,'1',[18,12,13,2,8,1],200,2),
 'Colossal Cave Mawbeast':('fungal-mawbeasts',16,189,'9',[22,14,18,3,10,1],5000,4),
}
ATTACKS={
 'Mutant War Rat':{'Bite':11,'Claw':11,'Tail':11},
 'Acid Spore Beetle':{'Bite':1},'Poison Spore Beetle':{'Bite':1},
 'Fire-Spitting Crab Spider':{'Claw':3},'Barb-Spitting Lizard':{'Bite':4},
 'Cave Mawbeast':{'Bite':5,'Spit':5},'Greater Cave Mawbeast':{'Bite':6,'Spit':6},
 'Colossal Cave Mawbeast':{'Bite':9,'Spit':9},
}
class MawbeastVerminBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={}
  for stem in ('monstrosities','spiders','fungal-mawbeasts'):
   path=FIXTURE_ROOT / 'data/monsters'/f'{stem}.yaml'
   if path.exists():
    for e in yaml.safe_load(path.read_text(encoding='utf-8-sig'))['entries']:
     if e['name'] in EXPECTED:cls.creatures[e['name']]=(stem,e)
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures)
  return self.creatures[name][1]
 def test_source_cores_and_unprinted_proficiency(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(family,ac,hp,cr,scores,xp,pb) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name)
    self.assertEqual(self.creatures[name][0],family)
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual(int(e['proficiency_bonus']),pb)
    original=self.archive[e['reference']]['original_5e']
    self.assertEqual(original['scores'],scores)
    self.assertEqual(original['xp'],xp)
    self.assertIsNone(original['proficiency_bonus'])
    self.assertEqual(len(original['printed_ability_modifiers']),6)
 def test_compiled_profiles_join_unique_source_and_batch(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters')
  ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name]
   self.assertEqual(len(matches),1,name)
   e=matches[0]
   self.assertEqual(e['source'],'monsters/'+EXPECTED[name][0]+'.yaml')
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-06-mawbeasts-vermin','label':'Fungal mawbeasts and strange vermin','order':'9'})
   self.assertTrue(e['details']['conversion_notes'])
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][4])))
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),8)
 def test_inventory_and_names_join_added_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   self.profile(name)
   r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-06-mawbeasts-vermin'))
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_printed_attack_bonuses_and_small_body_hit_dice_survive(self):
  for name,attacks in ATTACKS.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text)
    self.assertIn('Block DC '+str(bonus+8),text)
  for name in ('Acid Spore Beetle','Poison Spore Beetle'):
   e=self.profile(name)
   self.assertEqual(e['size'],'Small')
   self.assertEqual(self.archive[e['reference']]['original_5e']['hp_dice'],'1d12 + 1')
   self.assertEqual(e['block'],'0 / -2 check')
  e=self.profile('Cave Mawbeast')
  self.assertEqual(self.archive[e['reference']]['original_5e']['hp_dice'],'3d8')
  self.assertEqual(self.profile('Fire-Spitting Crab Spider')['damage_resistances'],'poison')
  self.assertNotIn('condition_immunities',self.profile('Poison Spore Beetle'))
if __name__=='__main__':unittest.main()
