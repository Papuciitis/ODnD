"""Source-number retention and live catalog integration for the hybrid additions."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import re
import unittest
import yaml


# Independent transcription of the fourteen printed source statblocks.
EXPECTED={
 'Alligator-Jawed Frog': ('monstrosities',15,136,'6',[20,12,18,3,12,6],2300,2),
 'Tentacled Crab': ('monstrosities',17,60,'3',[18,14,15,4,12,6],700,None),
 'Terrorhowl Ravager': ('monstrosities',15,52,'3',[18,14,15,8,12,6],700,2),
 'Sand Swimmer': ('monstrosities',11,19,'1',[8,14,10,6,12,8],200,2),
 'Swamp Octopus': ('monstrosities',14,75,'1',[15,15,11,3,10,4],200,2),
 'Hawk-Winged Tiger': ('monstrosities',15,102,'6',[20,14,16,8,16,12],2300,3),
 'Ice-Burrowing Worm': ('monstrosities',15,68,'4',[18,16,16,2,10,4],1100,None),
 'Wolf-Rabbit Pouncer': ('monstrosities',14,37,'2',[14,16,16,6,14,8],450,None),
 'Crab Shark': ('sharks',14,85,'4',[18,12,16,3,12,6],1100,2),
 'Killer Frog': ('monstrosities',15,85,'4',[20,14,18,3,12,5],1100,2),
 'Boulder Ambusher': ('monstrosities',17,136,'6',[22,12,18,3,14,5],2300,4),
 'Thornback Canopy Ape': ('monstrosities',14,68,'3',[16,15,18,6,13,10],700,2),
 'Tendril Whip Ambusher': ('monstrosities',13,45,'1',[14,15,16,3,12,6],200,2),
 'Winged Dragon Hound': ('monstrosities',14,52,'2',[15,16,14,6,13,10],450,2),
}

class WildHybridBatchTests(FixtureTestCase):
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
    self.assertEqual(original['proficiency_bonus'],pb)
    self.assertEqual(len(original['printed_ability_modifiers']),6)
    self.assertEqual(int(e['proficiency_bonus']),pb if pb is not None else 2)

 def test_compiled_profiles_join_evidence_and_unique_batch(self):
  for name in EXPECTED: self.profile(name)
  sections=compile_data()
  entries={e['name']:e for s in sections if s['key']=='monsters' for e in s['entries']}
  ids=[]
  for name in EXPECTED:
   e=entries[name]
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-03-wild-hybrids','label':'Wild hybrids and ambush predators','order':'5'})
   self.assertTrue(e['details']['conversion_notes'])
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),14)

 def test_complete_neutral_profiles_and_current_block(self):
  for name in EXPECTED:
   e=self.profile(name)
   with self.subTest(creature=name):
    for key in ('description','meta','size','type','alignment','cr','ac','hp','speed','block','proficiency_bonus','senses','languages','actions','block_rules'):
     self.assertTrue(e.get(key),key)
    self.assertEqual(e['type'],'monstrosity')
    dex=(int(e['abilities']['dex'])-10)//2
    self.assertEqual(e['block'],str(max(0,dex))+' / '+format(dex,'+d')+' check')
    visible=' '.join(str(e.get(k,'')) for k in ('name','description','traits','actions','bonus_actions','reactions','condition_immunities'))
    self.assertNotRegex(visible.lower(),r'\b(croagator|octocrab|swamptopus|tigerhawk|vyrmix|vermix|boreal worm|wabbit|krag-jaw|whipsnare|wyrmhound|frightened|restrained|exhaustion)\b')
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
   self.assertEqual(record['addition_batch'],'2026-12-03-wild-hybrids')
   self.assertEqual(next(r for r in names['entries'] if r['name']==name)['import_status'],'added')

if __name__=='__main__': unittest.main()
