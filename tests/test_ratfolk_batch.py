"""Ratfolk source statistics and live catalog/provenance integration."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

# Independent visual transcription; fixed values are not recomputed from modifiers.
EXPECTED={
 'Ratfolk Assassin':(18,110,'11',[12,24,14,13,15,11],7200,4),
 'Ratfolk Night Scout':(15,22,'1',[11,18,12,11,13,8],200,2),
 'Ratfolk Infiltrator':(16,31,'2',[11,20,12,11,13,9],450,2),
 'Ratfolk Longrifle Sharpshooter':(14,22,'1',[11,16,12,10,12,7],200,2),
 'Ratfolk Poison Grenadier':(15,33,'2',[11,15,15,11,13,9],450,2),
 'Ratfolk Heavy Infantry':(17,45,'2',[16,16,14,11,14,8],450,2),
 'Ratfolk Warlord':(19,161,'13',[18,21,18,19,18,16],10000,5),
 'Ratfolk Foot Soldier':(15,18,'1/2',[11,15,12,9,11,6],100,2),
 'Enslaved Ratfolk Laborer':(12,10,'1/4',[9,14,10,7,10,5],50,2),
 'Ratfolk Hellfire Crew':(14,45,'4',[11,16,12,9,11,6],1100,2),
 'Ratfolk Rotary Gun Crew':(14,45,'4',[11,16,12,9,11,6],1100,2),
 'Ratfolk Poison Mortar Crew':(15,65,'4',[11,15,16,11,13,8],1100,2),
}
class RatfolkBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  path=FIXTURE_ROOT / 'data/monsters/ratfolk.yaml'
  cls.creatures={e['name']:e for e in yaml.safe_load(path.read_text(encoding='utf-8-sig'))['entries']} if path.exists() else {}
  cls.provenance={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures)
  return self.creatures[name]
 def test_source_numeric_cores_and_unprinted_proficiency(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name)
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual(int(e['proficiency_bonus']),pb)
    self.assertEqual(e['speed'],'40 ft.')
    original=self.provenance[e['reference']]['original_5e']
    self.assertEqual(original['scores'],scores)
    self.assertEqual(original['xp'],xp)
    self.assertIsNone(original['proficiency_bonus'])
    self.assertEqual(len(original['printed_ability_modifiers']),6)
 def test_catalog_joins_source_and_batch_without_duplicate_ids(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters')
  ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name]
   self.assertEqual(len(matches),1,name)
   e=matches[0]
   self.assertEqual(e['source'],'monsters/ratfolk.yaml')
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-05-ratfolk','label':'Ratfolk warbands and weapon crews','order':'8'})
   self.assertTrue(e['details']['conversion_notes'])
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])))
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),12)
 def test_inventory_and_names_join_the_added_profiles(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   self.profile(name)
   r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch']),('added','2026-12-05-ratfolk'))
   self.assertEqual(next(e for e in names['entries'] if e['name']==name)['import_status'],'added')
 def test_printed_anomalies_survive_source_panels(self):
  for name in EXPECTED:self.profile(name)
  war=self.provenance[self.creatures['Ratfolk Warlord']['reference']]['original_5e']
  self.assertEqual(war['saves'],{'dex':9,'wis':8})
  self.assertEqual(war['skills'],{'deception':8,'insight':8,'perception':8})
  self.assertIn('14',str(war['senses']))
  self.assertEqual(war['hp_dice'],'17d10 + 68')
  mortar=self.creatures['Ratfolk Poison Mortar Crew']
  self.assertIn('+5 to hit',next(a['description'] for a in mortar['actions'] if a['name']=='Dagger'))
  self.assertIn('1d4 + 3',next(a['description'] for a in mortar['actions'] if a['name']=='Dagger'))
if __name__=='__main__':unittest.main()
