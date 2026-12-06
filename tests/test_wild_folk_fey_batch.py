"""Twelve printed wild-folk/fey cores, source anomalies and family activation."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

BATCH={'id':'2026-12-06-wild-folk-fey','label':'Wild folk, fey and forest guardians','order':'17'}
EXPECTED={
 'Bog Giant':(13,85,'5',[21,8,19,5,9,6],1800,3,None,'40 ft.','giants','Huge','giant','0 / -1 check'),
 'Bogfolk Ambusher':(14,22,'1',[13,16,14,11,12,10],200,2,2,'30 ft., swim 40 ft.','bogfolk','Medium','humanoid','3 / +3 check'),
 'Alligatorfolk Drowner':(14,32,'1',[17,14,16,12,12,8],200,2,2,'30 ft., swim 30 ft.','crocodilefolk','Medium','humanoid','2 / +2 check'),
 'Squidfolk Trident Warden':(16,45,'1',[18,16,14,14,13,10],200,3,3,'swim 40 ft.','folk-of-the-reef','Medium','humanoid','3 / +3 check'),
 'Faerie Wisp':(15,27,'3',[1,20,12,14,16,18],700,2,None,'0 ft., fly 50 ft. (hover)','fey','Small','fey','5 / +5 check'),
 'Dragonfly Sprite':(15,10,'1',[3,18,12,10,14,16],200,2,None,'10 ft., fly 40 ft. (hover)','fey','Small','fey','4 / +4 check'),
 'Shimmerdust Feybird':(15,30,'2',[3,20,10,10,14,16],450,2,None,'10 ft., fly 60 ft. (hover)','fey','Small','fey','5 / +5 check'),
 'Fey-Blooded Grove Healer':(12,18,'1',[10,14,10,12,15,11],200,2,None,'30 ft.','grovefolk','Medium','humanoid','2 / +2 check'),
 'Woodbound Axe Revenant':(15,97,'6',[18,12,16,10,12,10],2300,3,3,'30 ft.','undead','Medium','undead','2 / +7 check'),
 'Barkskin Grove Guardian':(15,60,'4',[16,16,14,12,14,10],1100,2,2,'40 ft.','fey','Large','fey','3 / +3 check'),
 'Voice-Mimicking Catfolk':(15,82,'5',[16,18,16,10,14,12],1800,2,2,'40 ft., climb 30 ft.','humanoid-horrors','Medium','humanoid','4 / +4 check'),
 'Chitinous Mind Stalker':(15,45,'3',[8,14,18,18,10,6],700,2,2,'10 ft., fly 40 ft. (hover)','aberrations','Small','aberration','2 / +2 check'),
}
class WildFolkFeyBatchTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creatures={}
  for family in {v[8] for v in EXPECTED.values()}:
   p=FIXTURE_ROOT / f'data/monsters/{family}.yaml'
   if p.exists():
    for e in yaml.safe_load(p.read_text(encoding='utf-8-sig'))['entries']:
     if e['name'] in EXPECTED:cls.creatures[e['name']]=e
  cls.archive={e['reference']:e for e in json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf8'))['entries']}
 def profile(self,name):
  self.assertIn(name,self.creatures);return self.creatures[name]
 def test_all_twelve_printed_cores_proficiency_movement_and_block(self):
  self.assertEqual(set(self.creatures),set(EXPECTED))
  for name,(ac,hp,cr,scores,xp,pb,printed_pb,speed,family,size,ctype,block) in EXPECTED.items():
   with self.subTest(name=name):
    e=self.profile(name);o=self.archive[e['reference']]['original_5e']
    self.assertEqual((int(e['ac']),int(e['hp']),str(e['cr'])),(ac,hp,cr));self.assertEqual([int(e['abilities'][k]) for k in ('str','dex','con','int','wis','cha')],scores)
    self.assertEqual((o['scores'],o['xp'],o['proficiency_bonus']),(scores,xp,printed_pb))
    self.assertEqual((e['size'],e['type'],e['speed'],int(e['proficiency_bonus']),e['block']),(size,ctype,speed,pb,block))
 def test_unique_compiled_ownership_batch_and_new_families(self):
  for name in EXPECTED:self.profile(name)
  compiled=next(s['entries'] for s in compile_data() if s['key']=='monsters');ids=[]
  for name in EXPECTED:
   matches=[e for e in compiled if e['name']==name];self.assertEqual(len(matches),1);e=matches[0]
   self.assertEqual(e['source'],f'monsters/{EXPECTED[name][8]}.yaml');self.assertEqual(e['details']['source_addition_batch'],BATCH)
   self.assertEqual(e['details']['original_5e']['scores'],list(map(str,EXPECTED[name][3])));ids.append(e['entryId'])
  self.assertEqual(len(set(ids)),12)
  for family in ('bogfolk','crocodilefolk','grovefolk'):self.assertEqual(sum(e['source']==f'monsters/{family}.yaml' for e in compiled),1)
 def test_inventory_and_names_join_added_source_records(self):
  inv=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf8'))
  names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf8'))
  for name in EXPECTED:
   e=self.profile(name);r=next(e for e in inv['records'] if e['proposed_name']==name);n=next(e for e in names['entries'] if e['name']==name)
   self.assertEqual((r['import_status'],r['addition_batch'],r['family_file']),('added',BATCH['id'],f'data/monsters/{EXPECTED[name][8]}.yaml'))
   self.assertEqual((n['import_status'],n['addition_batch']),('added',BATCH['id']))
   self.assertIn('source_line_range',self.archive[e['reference']]);self.assertEqual(r.get('new_family',False),False)
 def test_attacks_and_source_anomalies_are_not_silently_repaired(self):
  attacks={'Bog Giant':{'Greatclub':8},'Bogfolk Ambusher':{'Claw':5,'Bite':5},'Alligatorfolk Drowner':{'Bite':4,'Claws':4,'Tail Slap':3},'Squidfolk Trident Warden':{'Trident':6,'Tentacle':6},'Faerie Wisp':{'Shock':7},'Dragonfly Sprite':{'Dagger':6},'Shimmerdust Feybird':{'Beak':5},'Fey-Blooded Grove Healer':{'Shortbow':4,'Dagger':4},'Woodbound Axe Revenant':{'Ghostly Axe':7},'Barkskin Grove Guardian':{'Thorny Club':5},'Voice-Mimicking Catfolk':{'Claw':7},'Chitinous Mind Stalker':{'Claws':4}}
  for name,rows in attacks.items():
   e=self.profile(name)
   for action,bonus in rows.items():
    text=next(a['description'] for a in e['actions'] if a['name']==action);self.assertIn('+'+str(bonus)+' to hit',text);self.assertIn('Block DC '+str(bonus+8),text)
  giant=self.archive[self.profile('Bog Giant')['reference']]['original_5e'];self.assertEqual(int(giant['printed_ability_modifiers'][4]),5);self.assertEqual(giant['hp_dice'],'10d10 + 20')
  rev=self.archive[self.profile('Woodbound Axe Revenant')['reference']]['original_5e'];self.assertIsNone(rev['size']);self.assertEqual(rev['size_or_status_printed'],'Unique')
  self.assertEqual(len(self.profile('Woodbound Axe Revenant')['legendary_actions']),3)
 def test_all_three_named_spells_use_existing_compendium_entries(self):
  for name in EXPECTED:self.profile(name)
  refs=[r for name in ('Faerie Wisp','Dragonfly Sprite') for r in self.profile(name)['spell_references']]
  self.assertEqual(sorted(r['source_spell'].lower() for r in refs),['charm person','charm person','faerie fire'])
  self.assertEqual(sorted(r['name'] for r in refs),['Charm','Charm','Faefire'])
  compiled=next(s['entries'] for s in compile_data() if s['key']=='spells')
  for r in refs:self.assertTrue(any(e['name']==r['name'] and e['group']==r['group'] for e in compiled))
  for name,dc in (('Faerie Wisp',14),('Dragonfly Sprite',13)):
   glamour=next(a['description'] for a in self.profile(name)['actions'] if a['name'].startswith(('Glamour','Charm')))
   self.assertIn(f'target makes its own Charisma check against DC {dc}',glamour)
   spells=self.archive[self.profile(name)['reference']]['original_5e']['spellcasting'];self.assertEqual(spells['slots_by_level'],{});self.assertIsNone(spells['level'])
if __name__=='__main__':unittest.main()
