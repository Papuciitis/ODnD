"""Verified undead cores, action distinctions and source/catalog joins."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

EXPECTED={
 'Wheelbound Skeleton':(12,26,'1/2',[8,14,14,6,8,5],100,2),
 'Barrow Wraith':(11,31,'3',[8,13,11,7,11,4],700,2),
 'Spectral Reaper Rider':(11,60,'5',[10,15,12,11,12,6],1800,3),
 'Ghostborne Reliquary':(11,178,'13',[12,12,18,14,16,14],10000,5),
 'Frostbound Famine Specter':(16,119,'14',[18,17,17,9,16,1],11500,5),
 'Deathshriek Bat':(14,247,'13',[25,10,22,5,10,6],10000,5),
 'Winged Feral Vampire':(11,52,'2',[18,13,16,6,13,6],450,2),
 'Vampire Ravager':(11,172,'8',[23,14,21,5,8,3],3900,3),
}
ATTACKS={
 'Wheelbound Skeleton':{'Unarmed Strike':0},'Barrow Wraith':{'Reaping Scythe':3},
 'Spectral Reaper Rider':{'Spirit Scythe':5},'Ghostborne Reliquary':{'Spirit Host':6,'Whip':6},
 'Frostbound Famine Specter':{'Claw':8},'Deathshriek Bat':{'Bite':12,'Claws':12},
 'Winged Feral Vampire':{'Bite':6,'Claws':6},'Vampire Ravager':{'Bite':9,'Claws':9},
}
class BarrowVampireBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={e['name']:e for e in yaml.safe_load((FIXTURE_ROOT / 'data/monsters/undead.yaml').read_text(encoding='utf-8-sig'))['entries'] if e['name'] in EXPECTED}
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures)
  return self.creatures[name]
 def test_printed_cores_and_unprinted_proficiency(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name)
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual(int(e['proficiency_bonus']),pb)
    self.assertEqual(e['type'],'undead')
    o=self.archive[e['reference']]['original_5e']
    self.assertEqual((o['scores'],o['xp']),(scores,xp))
    self.assertIsNone(o['proficiency_bonus'])
    self.assertEqual(len(o['printed_ability_modifiers']),6)
 def test_compiled_profiles_join_unique_source_and_batch(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters')
  ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name]
   self.assertEqual(len(matches),1,name)
   e=matches[0]
   self.assertEqual(e['source'],'monsters/undead.yaml')
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-06-barrow-vampires','label':'Barrow spirits and vampiric horrors','order':'11'})
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])))
   self.assertTrue(e['details']['conversion_notes'])
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),8)
 def test_inventory_and_names_join_added_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   self.profile(name)
   r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-06-barrow-vampires'))
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_attacks_and_creature_specific_source_distinctions(self):
  for name,attacks in ATTACKS.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text)
    self.assertIn('Block DC '+str(bonus+8),text)
  for name in ('Deathshriek Bat','Winged Feral Vampire','Vampire Ravager'):
   self.assertNotIn('damage_immunities',self.profile(name))
   self.assertNotIn('condition_immunities',self.profile(name))
  self.assertNotIn('Regeneration',[t['name'] for t in self.profile('Winged Feral Vampire')['traits']])
  self.assertIn('Regeneration',[t['name'] for t in self.profile('Vampire Ravager')['traits']])
  self.assertNotIn('fly',self.profile('Vampire Ravager')['speed'])
  self.assertNotIn('damage_immunities',self.profile('Wheelbound Skeleton'))
  self.assertNotIn('Poisoned',self.profile('Spectral Reaper Rider')['condition_immunities'])
  self.assertNotIn('Fatigue',self.profile('Spectral Reaper Rider')['condition_immunities'])
  self.assertEqual(self.archive[self.profile('Winged Feral Vampire')['reference']]['original_5e']['hp_dice'],'5d10 + 25')
  self.assertEqual(self.archive[self.profile('Spectral Reaper Rider')['reference']]['original_5e']['hp_dice'],'11d8 + 11')
if __name__=='__main__':unittest.main()
