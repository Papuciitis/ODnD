"""Mistfolk printed cores, family activation and complete spell resource joins."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

BATCH={'id':'2026-12-06-mistfolk-clans','label':'Mistfolk marsh clans','order':'15'}
EXPECTED={
 'Mistfolk Warrior':(17,66,'2',[19,15,18,13,15,9],450,12,'4 / +6 check'),
 'Mistfolk Cursecaster':(15,85,'4',[17,16,19,18,18,15],1100,14,'3 / +3 check'),
 'Mistfolk Noble':(18,85,'4',[20,16,19,16,18,12],1100,14,'5 / +7 check'),
}
PREPARED={
 '0':['chill touch','minor illusion','thunderclap'],
 '1':['bane','hellish rebuke','witch bolt'],
 '2':['crown of madness','heat metal','phantasmal force'],
 '3':['bestow curse','counterspell','lightning bolt'],
 '4':['blight','phantasmal killer'],
 '5':['contagion','destructive wave'],'6':['eyebite'],
}
class MistfolkBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  p=FIXTURE_ROOT / 'data/monsters/mistfolk.yaml'
  cls.creatures={e['name']:e for e in yaml.safe_load(p.read_text(encoding='utf-8-sig'))['entries']} if p.exists() else {}
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf8'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures);return self.creatures[name]
 def test_printed_cores_skills_passive_and_caster_resources(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,passive,block) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name);o=self.archive[e['reference']]['original_5e']
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr))
    self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual((o['scores'],o['xp'],o['senses']['passive_perception']),(scores,xp,passive))
    self.assertEqual((e['size'],e['type'],e['speed'],int(e['proficiency_bonus']),e['block']),('Medium','humanoid','30 ft.',2,block))
    self.assertIsNone(o['proficiency_bonus']);self.assertIn('d10',o['hp_dice'])
    self.assertEqual(o['skills']['Perception'],passive-8)
    self.assertNotIn('condition_immunities',e)
  e=self.profile('Mistfolk Cursecaster');s=self.archive[e['reference']]['original_5e']['spellcasting']
  self.assertEqual((s['level'],s['save_dc'],s['spell_attack']),(12,14,6))
  self.assertEqual(s['slots_by_level'],{'1':4,'2':4,'3':4,'4':3,'5':2,'6':1})
  self.assertEqual(s['prepared_spells_by_level'],PREPARED)
  self.assertEqual({k:int(v) for k,v in e['spellcasting']['slots'].items()},s['slots_by_level'])
 def test_compiled_unique_family_batch_and_archive_joins(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters');ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name];self.assertEqual(len(matches),1);e=matches[0]
   self.assertEqual((e['source'],e['group']),('monsters/mistfolk.yaml','Mistfolk'))
   self.assertEqual(e['details']['source_addition_batch'],BATCH)
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])))
   ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),3)
 def test_active_inventory_and_names_retain_printed_type(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   e=self.profile(name);r=next(e for e in inv['records'] if e['proposed_name']==name)
   self.assertEqual((r['import_status'],r['addition_batch'],r['family_file']),('added',BATCH['id'],'data/monsters/mistfolk.yaml'))
   self.assertEqual(r['source_type'],'Medium humanoid (fimir), lawful evil')
   n=next(e for e in names['entries'] if e['name']==name)
   self.assertEqual((n['import_status'],n['addition_batch']),('added',BATCH['id']))
 def test_attacks_and_all_seventeen_spell_resources_have_playable_rules(self):
  for name,attacks in {'Mistfolk Warrior':{'Macestaff':6,'Tail':6},'Mistfolk Noble':{'Macestaff':7,'Tail':7},'Mistfolk Cursecaster':{'Staff':5}}.items():
   e=self.profile(name)
   for action,bonus in attacks.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action)
    self.assertIn('+'+str(bonus)+' to hit',text);self.assertIn('Block DC '+str(bonus+8),text)
  e=self.profile('Mistfolk Cursecaster');refs=e['spell_references']+[dict(a,current_rule=a['description']) for field in ('actions','reactions') for a in e.get(field,[]) if 'source_spell' in a];s=e['spellcasting']
  self.assertTrue(s.get('description'))
  self.assertEqual({r['source_spell'] for r in refs},{n for tier in PREPARED.values() for n in tier})
  self.assertEqual(len(refs),17)
  catalog={n:int(k) for k,v in s['spells'].items() for n in v}
  for r in refs:
   with self.subTest(spell=r['source_spell']):
    self.assertTrue(r['current_rule']);self.assertTrue(r['source']);self.assertTrue(r['rule'])
    tier=int(r['level'])
    if tier==0:self.assertIn(r['name'],s['cantrips'])
    else:
     self.assertEqual(catalog[r['name']],tier)
     self.assertGreater(int(s['slots'][str(tier)]),0)
  self.assertEqual((catalog['Enchant: Rage'],catalog['Enchant: Fear'],catalog['Wither'],catalog['Bestow affliction']),(5,5,2,3))
if __name__=='__main__':unittest.main()
