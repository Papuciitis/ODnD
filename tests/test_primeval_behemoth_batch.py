"""Verified behemoth cores, retained discrepancies and live source/catalog joins."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

EXPECTED={
 'Temple Saurian Titan':(23,390,'24',[30,14,29,4,13,5],62000,7,'60 ft., swim 30 ft.'),
 'Four-Armed Bull Devourer':(14,207,'10',[23,12,20,3,7,1],5900,4,'40 ft.'),
 'Winged Furnace Bull':(16,172,'8',[22,15,20,7,13,6],3900,3,'40 ft., fly 80 ft.'),
 'Serrated-Antler Chimera':(15,161,'5',[20,13,20,12,13,6],1800,3,'30 ft., fly 60 ft.'),
 'Stone-Skulled Behemoth':(22,202,'14',[25,7,24,5,11,5],11500,5,'40 ft.'),
 'Frost Mammoth':(17,212,'10',[25,9,22,6,12,6],5900,4,'40 ft.'),
}
SOURCE_TYPES={
 'Temple Saurian Titan':'Gargantuan monstrosity, unaligned',
 'Four-Armed Bull Devourer':'Huge monstrosity, chaotic evil',
 'Winged Furnace Bull':'Large monstrosity, neutral evil',
 'Serrated-Antler Chimera':'Huge monstrosity, chaotic evil',
 'Stone-Skulled Behemoth':'Huge monstrosity, unaligned',
 'Frost Mammoth':'Huge monstrosity, unaligned',
}
ATTACKS={
 'Temple Saurian Titan':{'Bite':17,'Trample':17},
 'Four-Armed Bull Devourer':{'Claw':9,'Grab':9,'Bite':10},
 'Winged Furnace Bull':{'Gore':9,'Hooves':9},
 'Serrated-Antler Chimera':{'Bite':8,'Claw':8,'Gore':8},
 'Stone-Skulled Behemoth':{'Gore':12,'Stomp':12},
 'Frost Mammoth':{'Gore':11,'Stomp':11,'Frozen Orb (Recharge 5–6)':11},
}
class PrimevalBehemothBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={e['name']:e for e in yaml.safe_load((FIXTURE_ROOT / 'data/monsters/monstrosities.yaml').read_text(encoding='utf-8-sig'))['entries'] if e['name'] in EXPECTED}
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures)
  return self.creatures[name]
 def test_printed_cores_movement_and_unprinted_proficiency(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb,speed) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name)
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual((int(e['proficiency_bonus']),e['speed'],e['type']),(pb,speed,'monstrosity'))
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
   self.assertEqual(e['source'],'monsters/monstrosities.yaml')
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-06-primeval-behemoths','label':'Primeval behemoths and winged hunters','order':'13'})
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])))
   self.assertTrue(e['details']['conversion_notes'])
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),6)
 def test_inventory_and_names_join_added_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   self.profile(name)
   r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-06-primeval-behemoths'))
   self.assertEqual(r['source_type'],SOURCE_TYPES[name])
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_printed_attacks_and_creature_specific_defenses(self):
  for name,attacks in ATTACKS.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text)
    self.assertIn('Block DC '+str(bonus+8),text)
  e=self.profile('Winged Furnace Bull');o=self.archive[e['reference']]['original_5e']
  self.assertEqual((o['size'],o['hp_dice'],o['saves']['CON']),('Large','15d12 + 75',7))
  e=self.profile('Temple Saurian Titan');o=self.archive[e['reference']]['original_5e']
  self.assertEqual((o['skills']['Perception'],o['senses']['passive_perception'],o['skills']['Intimidation']),(8,11,17))
  self.assertEqual(self.profile('Stone-Skulled Behemoth')['block'],'0 / -2 check')
  self.assertEqual(self.profile('Frost Mammoth')['block'],'0 / -1 check')
  for name in ('Stone-Skulled Behemoth','Frost Mammoth'):
   self.assertNotIn('Multiattack',[a['name'] for a in self.profile(name)['actions']])
  self.assertNotIn('damage_immunities',self.profile('Four-Armed Bull Devourer'))
if __name__=='__main__':unittest.main()
