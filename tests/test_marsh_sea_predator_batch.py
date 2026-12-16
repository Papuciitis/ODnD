"""Printed predator cores, source anomalies and live catalog joins."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

EXPECTED={
 'Tar-Pool Ambusher':(11,22,'1/2',[14,12,12,3,10,4],100,2),
 'Five-Headed Sea Horror':(16,212,'10',[22,14,22,6,13,4],5900,4),
 'Razor-Shell Clam':(18,45,'2',[18,8,15,2,12,5],450,2),
 'Sea Wyrm':(16,147,'6',[19,14,19,6,12,5],2300,3),
 'Caustic Toad Behemoth':(20,348,'19',[26,8,30,7,13,6],22000,6),
 'Venomspitting Grotto Lizard':(13,126,'7',[20,12,18,5,14,9],2900,3),
}
SPEEDS={
 'Tar-Pool Ambusher':'30 ft., swim 15 ft.','Five-Headed Sea Horror':'30 ft., swim 50 ft.',
 'Razor-Shell Clam':'30 ft., swim 15 ft.','Sea Wyrm':'30 ft., swim 75 ft.',
 'Caustic Toad Behemoth':'40 ft.','Venomspitting Grotto Lizard':'50 ft.',
}
ATTACKS={
 'Tar-Pool Ambusher':{'Mouthgrab':4},'Five-Headed Sea Horror':{'Bite':10},
 'Razor-Shell Clam':{'Bite':6,'Shell Slash':6},'Sea Wyrm':{'Bite':7,'Claw':7,'Tail':7},
 'Caustic Toad Behemoth':{'Bite':14,'Claw':14,'Tail':17,'Tongue':14},
 'Venomspitting Grotto Lizard':{'Bite':8,'Tail':8,'Venomspit':4},
}
class MarshSeaPredatorBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={e['name']:e for e in yaml.safe_load((FIXTURE_ROOT / 'data/monsters/monstrosities.yaml').read_text(encoding='utf-8-sig'))['entries'] if e['name'] in EXPECTED}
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
    self.assertEqual(e['type'],'monstrosity')
    self.assertEqual(e['speed'],SPEEDS[name])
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
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-06-marsh-sea-predators','label':'Marsh, sea and grotto predators','order':'12'})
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
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-06-marsh-sea-predators'))
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_printed_attack_anomalies_and_absent_defenses_are_honest(self):
  for name,attacks in ATTACKS.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text)
    self.assertIn('Block DC '+str(bonus+8),text)
   self.assertNotIn('damage_immunities',e)
   self.assertNotIn('condition_immunities',e)
  e=self.profile('Venomspitting Grotto Lizard')
  o=self.archive[e['reference']]['original_5e']
  self.assertIsNone(o['type'])
  self.assertEqual(o['senses']['passive_perception'],12)
  self.assertEqual(o['skills']['Perception'],5)
  e=self.profile('Caustic Toad Behemoth')
  self.assertEqual((e['block'],e['damage_resistances']),('0 / -1 check','acid; poison'))
  self.assertEqual(self.profile('Razor-Shell Clam')['block'],'0 / -1 check')
  self.assertNotIn('Regeneration',[x['name'] for x in self.profile('Sea Wyrm')['traits']])
if __name__=='__main__':unittest.main()
