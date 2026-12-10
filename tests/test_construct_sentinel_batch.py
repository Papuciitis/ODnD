"""Printed construct statistics, donor inheritance and live catalog integration."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

# Independent visual transcription; fixed values are not recalculated from bonuses.
EXPECTED={
 'Crystal Golem':(17,178,'10',[22,9,20,3,11,1],5900,4),
 'Drowned-Soul Mud Construct':(14,137,'8',[20,5,22,4,12,1],3900,3),
 'Funerary Titan':(23,507,'25',[26,14,28,6,20,1],75000,8),
 'Scythewing Sphinx':(23,425,'26',[28,14,26,6,14,1],90000,8),
 'Serpentine Tomb Sentinel':(17,157,'7',[21,19,21,14,16,9],2900,3),
 'Burrowing Tomb Scorpion':(20,212,'15',[25,19,22,6,14,1],13000,5),
 'Soulbound War Statue':(17,147,'8',[23,15,21,6,14,1],3900,3),
}
ATTACKS={
 'Crystal Golem':{'Slam':10},'Drowned-Soul Mud Construct':{'Slam':8},
 'Funerary Titan':{'Thunderstaff':16,'Solar Ray':12,'Stomp':16},
 'Scythewing Sphinx':{'Scytheclaw':17,'Stinger':17,'Stomp':17},
 'Serpentine Tomb Sentinel':{'Glaive':7},'Burrowing Tomb Scorpion':{'Claw':12,'Sting':12},
 'Soulbound War Statue':{'Greatbow':8,'Greatsword':8},
}
class ConstructSentinelBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={e['name']:e for e in yaml.safe_load((FIXTURE_ROOT / 'data/monsters/constructs.yaml').read_text(encoding='utf-8-sig'))['entries'] if e['name'] in EXPECTED}
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures)
  return self.creatures[name]
 def test_source_cores_and_unprinted_proficiency(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name)
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual(int(e['proficiency_bonus']),pb)
    self.assertEqual(e['type'],'construct')
    o=self.archive[e['reference']]['original_5e']
    self.assertEqual(o['scores'],scores)
    self.assertEqual(o['xp'],xp)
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
   self.assertEqual(e['source'],'monsters/constructs.yaml')
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-06-construct-sentinels','label':'Tomb sentinels and living constructs','order':'10'})
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])))
   self.assertTrue(e['details']['conversion_notes'])
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),7)
 def test_inventory_and_names_join_added_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   self.profile(name)
   r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-06-construct-sentinels'))
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_inheritance_attacks_and_absent_generic_immunities_are_honest(self):
  for name,attacks in ATTACKS.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text)
    self.assertIn('Block DC '+str(bonus+8),text)
  e=self.profile('Crystal Golem');history=self.archive[e['reference']]
  self.assertEqual(history['original_donor']['name'],'Stone Golem')
  self.assertTrue(history['source_donor']['url'].startswith('https://media.wizards.com/'))
  self.assertEqual(history['original_variant']['replace_action']['remove'],'Slow')
  self.assertNotIn('Slow',[a['name'] for a in e['actions']])
  self.assertIn('adamantine',e['damage_immunities'])
  self.assertEqual(e['damage_resistances'],'force')
  self.assertNotIn('condition_immunities',self.profile('Soulbound War Statue'))
  self.assertNotIn('Paralyzed',self.profile('Drowned-Soul Mud Construct')['condition_immunities'])
  self.assertNotIn('Multiattack',[a['name'] for a in self.profile('Burrowing Tomb Scorpion')['actions']])
  self.assertNotIn('Multiattack',[a['name'] for a in self.profile('Funerary Titan')['actions']])
if __name__=='__main__':unittest.main()
