"""The Cursecaster uses only current catalog spells; original evidence stays intact."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import unittest
import yaml

class CursecasterCompendiumTests(FixtureTestCase):
 @classmethod
 def setUpClass(cls):
  cls.creature=next(e for e in yaml.safe_load((FIXTURE_ROOT / 'data/monsters/mistfolk.yaml').read_text(encoding='utf8'))['entries'] if e['name']=='Mistfolk Cursecaster')
  cls.spells={(e['name'],e['group']):e for e in next(s['entries'] for s in compile_data() if s['key']=='spells')}
 def test_all_seventeen_preparations_join_current_unmodified_spell_rules(self):
  e=self.creature;refs=e['spell_references'];self.assertEqual(len(refs),17)
  self.assertEqual([a['name'] for a in e['actions']],['Staff']);self.assertFalse(e.get('reactions'))
  for r in refs:
   with self.subTest(spell=r['name']):
    self.assertIn((r['name'],r['group']),self.spells);s=self.spells[(r['name'],r['group'])]
    self.assertEqual(r['current_rule'],s['details']);self.assertEqual(str(r['level']),str(s['details']['lvl']))
  self.assertEqual({r['name'] for r in refs if r['level']=='0'},{'minor necromancy','minor illusion','Devitalize'})
 def test_original_preparations_and_current_slot_prices_remain_distinct(self):
  e=self.creature;archive=json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf8'))['entries'];o=next(r for r in archive if r['reference']==e['reference'])['original_5e']
  snapshot=json.loads((FIXTURE_ROOT / 'reference/monsters/source/mistfolk-source-2026-12-06.json').read_text(encoding='utf8'))['records'];self.assertEqual(o,next(r['original_5e'] for r in snapshot if r['name']==e['name']))
  self.assertEqual({k:int(v) for k,v in e['spellcasting']['slots'].items()},o['spellcasting']['slots_by_level'])
  listed={name:int(level) for level,names in e['spellcasting']['spells'].items() for name in names}
  for r in e['spell_references']:
   if int(r['level']):self.assertEqual(listed[r['name']],int(r['level']))
  self.assertIn('material',self.spells[('Black speck','Occult spells')]['details']['components'].lower())
if __name__=='__main__':unittest.main()
