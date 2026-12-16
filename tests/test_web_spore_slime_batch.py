"""Source-number retention and live catalog integration for the plants, oozes and spiders."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import re
import unittest
import yaml


# Independent transcription of the sixteen printed source statblocks.
EXPECTED={
 'Dragon-Mawed Thorn Plant': ('plants',15,161,'9',[20,10,17,2,6,6],5000,2),
 'Dread Willow': ('plants',17,105,'4',[20,8,21,2,6,6],1100,2),
 'Fungal Creeper': ('plants',12,27,'1/2',[10,14,12,3,10,3],100,2),
 'Fleshdrinker Tree': ('plants',16,136,'6',[23,8,18,2,14,5],2300,2),
 'Forest Trapper': ('plants',13,27,'1/2',[14,12,12,5,12,6],100,2),
 'Adaptive Ooze': ('oozes',7,90,'6',[15,5,16,6,5,1],2300,None),
 'Bloodfed Ooze': ('oozes',7,55,'4',[15,5,16,1,5,1],1100,None),
 'Water Pudding': ('oozes',8,45,'3',[16,15,15,1,6,1],700,2),
 'Jelly Walker': ('oozes',13,58,'2',[15,10,15,6,11,7],450,2),
 'Static Ooze': ('oozes',12,45,'2',[14,8,16,1,10,3],450,2),
 'Skull-Headed Crawler': ('spiders',14,33,'2',[14,16,12,8,11,8],450,2),
 'Giant Black Widow Spider': ('spiders',13,45,'2',[12,16,16,2,12,3],450,2),
 'Giant Brown Recluse Spider': ('spiders',13,33,'2',[12,16,12,1,10,2],450,2),
 'Giant Goliath Spider': ('spiders',14,85,'3',[18,14,14,2,12,4],700,2),
 'Giant Huntsman Spider': ('spiders',14,75,'3',[16,17,15,2,12,3],700,2),
 'Giant Trapdoor Spider': ('spiders',14,60,'2',[15,14,12,2,12,4],450,2),
}

class WebSporeSlimeBatchTests(FixtureTestCase):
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
   self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-03-webs-spores-slime','label':'Webs, spores and living slime','order':'6'})
   self.assertTrue(e['details']['conversion_notes'])
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),16)

 def test_complete_neutral_profiles_and_current_block(self):
  for name in EXPECTED:
   e=self.profile(name)
   with self.subTest(creature=name):
    for key in ('description','meta','size','type','alignment','cr','ac','hp','speed','block','proficiency_bonus','senses','languages','actions','block_rules'):
     self.assertTrue(e.get(key),key)
    self.assertEqual(e['type'], 'plant' if EXPECTED[name][0]=='plants' else 'ooze' if EXPECTED[name][0]=='oozes' else 'monstrosity' if name=='Skull-Headed Crawler' else 'beast')
    dex=(int(e['abilities']['dex'])-10)//2
    self.assertEqual(e['block'],str(max(0,dex))+' / '+format(dex,'+d')+' check')
    visible=' '.join(str(e.get(k,'')) for k in ('name','description','traits','actions','bonus_actions','reactions','condition_immunities'))
    self.assertNotRegex(visible.lower(),r'\b(dragontrap|bloodspawn|death crawler|copycat ooze|frightened|restrained|exhaustion)\b')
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
   self.assertEqual(record['addition_batch'],'2026-12-03-webs-spores-slime')
   self.assertEqual(next(r for r in names['entries'] if r['name']==name)['import_status'],'added')

if __name__=='__main__': unittest.main()
