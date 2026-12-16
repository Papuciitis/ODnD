"""Source-number retention and live catalog integration for the ogre and troll additions."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import re
import unittest
import yaml


# Independent transcription of the eleven printed source statblocks.
EXPECTED={
 'Storm Ogre': ('ogres',17,195,'12',[24,14,20,13,17,8],8400,4),
 'Elder Storm Ogre': ('ogres',19,351,'20',[30,14,26,15,19,9],25000,6),
 'Ratborn Ogre': ('ogres',13,162,'8',[24,14,22,5,11,3],3900,3),
 'Ratborn Ogre with Crushing Gauntlets': ('ogres',18,162,'11',[26,14,22,8,11,3],7200,4),
 'Ratborn Ogre with Lightning Gauntlets': ('ogres',18,162,'10',[24,14,22,8,11,3],5900,4),
 'Ratborn Ogre with Drill Fists': ('ogres',16,162,'10',[24,14,22,8,11,3],5900,4),
 'Ratborn Ogre with Rotary Cannons': ('ogres',13,162,'11',[24,14,22,8,11,3],7200,4),
 'Ratborn Ogre with Poison Launchers': ('ogres',13,162,'11',[24,14,22,8,11,3],7200,4),
 'Ratborn Ogre with Flame Projectors': ('ogres',13,162,'11',[24,14,22,8,11,3],7200,4),
 'Stonehide Troll': ('trolls',17,84,'6',[18,13,20,7,9,7],2300,3),
 'Bilefen Troll': ('trolls',15,84,'6',[18,13,20,7,9,7],2300,3),
}

class OgreTrollBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.catalog={}
  for path in (FIXTURE_ROOT / 'data/monsters').glob('*.yaml'):
   doc=yaml.safe_load(path.read_text(encoding='utf-8-sig'))
   for col in doc if isinstance(doc,list) else [doc]:
    if col.get('section')=='monsters':
     for e in col.get('entries',[]): cls.catalog.setdefault(e['name'],[]).append((path.stem,e))
  archive=json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))
  cls.archive={e['reference']:e for e in archive['entries']}

 def profile(self,name):
  found=self.catalog.get(name,[])
  self.assertEqual(len(found),1,name)
  self.assertEqual(found[0][0],EXPECTED[name][0])
  return found[0][1]

 def test_printed_core_and_original_proficiency_are_preserved(self):
  for name,(family,ac,hp,cr,scores,xp,pb) in EXPECTED.items():
   with self.subTest(creature=name):
    e=self.profile(name)
    self.assertEqual(int(re.match(r'\d+',e['ac'])[0]),ac)
    self.assertEqual(int(re.match(r'\d+',e['hp'])[0]),hp)
    self.assertEqual(str(e['cr']),cr)
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    original=self.archive[e['reference']]['original_5e']
    self.assertEqual(original['scores'],scores)
    self.assertEqual(original['xp'],xp)
    self.assertIsNone(original['proficiency_bonus'])
    self.assertEqual(len(original['printed_ability_modifiers']),6)
    self.assertEqual(int(e['proficiency_bonus']),pb)

 def test_compiled_profiles_join_evidence_and_unique_batch(self):
  for name in EXPECTED: self.profile(name)
  sections=compile_data()
  entries={e['name']:e for s in sections if s['key']=='monsters' for e in s['entries']}
  ids=[]
  for name in EXPECTED:
   e=entries[name]
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-03-ogres-trolls','label':'Storm ogres, armed brutes and trolls','order':'7'})
   self.assertTrue(e['details']['conversion_notes'])
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),11)

 def test_complete_neutral_profiles_and_current_block(self):
  for name in EXPECTED:
   e=self.profile(name)
   with self.subTest(creature=name):
    for key in ('description','meta','size','type','alignment','cr','ac','hp','speed','block','proficiency_bonus','senses','languages','actions','block_rules'):
     self.assertTrue(e.get(key),key)
    self.assertEqual(e['type'],'giant' if EXPECTED[name][0]=='trolls' else 'monstrosity')
    dex=(int(e['abilities']['dex'])-10)//2
    expected_block={'Ratborn Ogre with Crushing Gauntlets':'4 / +12 check','Ratborn Ogre with Lightning Gauntlets':'4 / +11 check','Ratborn Ogre with Drill Fists':'3 / +11 check'}.get(name,str(max(0,dex))+' / '+format(dex,'+d')+' check')
    self.assertEqual(e['block'],expected_block)
    visible=' '.join(str(e.get(k,'')) for k in ('name','description','traits','actions','bonus_actions','reactions','condition_immunities'))
    self.assertNotRegex(visible.lower(),r'\b(dragon ogre|shaggoth|skaven|queekish|warpplate|warpstone|stormfiend|doomflayer|ratling|warpfire|frightened|restrained|exhaustion)\b')
    for action in e.get('actions',[])+e.get('bonus_actions',[]):
     text=action['description']
     hit=re.search(r'(?:Melee|Ranged) attack: ([+-]\d+) to hit',text)
     if hit:
      self.assertIn('Block DC '+str(int(hit[1])+8),text)
      self.assertIn('Unblocked strike:',text)

 def test_inventory_and_names_mark_integrated_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   self.profile(name)
   record=next(r for r in inv['records'] if r['proposed_name']==name)
   self.assertEqual(record['import_status'],'added')
   self.assertEqual(record['addition_batch'],'2026-12-03-ogres-trolls')
   self.assertEqual(next(r for r in names['entries'] if r['name']==name)['import_status'],'added')

 def test_variant_evidence_identifies_base_and_only_printed_overrides(self):
  for name in EXPECTED:
   e=self.profile(name)
   history=self.archive[e['reference']]
   if 'with ' in name:
    self.assertEqual(history['original_variant']['base_source_name'],'Rat Ogre')
    self.assertEqual(history['original_5e']['scores'][3],8)
    self.assertIsNone(history['original_5e']['printed_ability_modifiers'][3])
    self.assertEqual(history['original_5e']['hp'],162)
   elif EXPECTED[name][0]=='trolls':
    self.assertEqual(history['original_donor']['name'],'Troll')
    self.assertTrue(history['source_donor']['url'].startswith('https://media.wizards.com/'))
    self.assertEqual(history['original_5e']['hp'],84)

if __name__=='__main__': unittest.main()
