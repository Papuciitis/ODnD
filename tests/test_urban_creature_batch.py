"""Urban-source additions retain evidence and compile as distinct generic profiles."""
import json
from pathlib import Path
import re
import unittest
import yaml
from odnd.catalog.compiler import compile_data

ROOT = Path(__file__).resolve().parents[1]
# Independent transcription of the eight printed source blocks. The ninth is derived.
EXPECTED = {
    'Rooftop Blooddrinker': ('undead', 15, 102, '6', [15,18,20,9,13,14]),
    'Illusionweaver Tentacle Lurker': ('aberrations', 13, 70, '2', [17,14,15,14,11,5]),
    'Broodforming Ooze': ('oozes', 8, 96, '4', [16,8,18,1,6,1]),
    'Civic Patrol Drone': ('constructs', 13, 15, '1/4', [3,17,10,16,14,8]),
    'Spybeetle Drone': ('constructs', 14, 12, '1/2', [2,18,11,12,16,12]),
    'Emberhoof Warsteed': ('monstrosities', 12, 32, '1', [17,14,15,4,12,8]),
    'Cinderhide Lion': ('monstrosities', 13, 56, '2', [18,15,16,8,11,12]),
    'Firebreathing Siege Mammoth': ('fiends', 13, 132, '7', [22,11,20,5,12,8]),
    'Broodforming Ooze Bud': ('oozes', 8, 48, '2', [16,8,18,1,6,1]),
}

class UrbanCreatureBatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.catalog = {}
        for path in (ROOT/'data/monsters').glob('*.yaml'):
            document = yaml.safe_load(path.read_text(encoding='utf-8-sig'))
            for collection in document if isinstance(document,list) else [document]:
                if collection.get('section') == 'monsters':
                    for entry in collection.get('entries',[]):
                        cls.catalog.setdefault(entry['name'],[]).append((path.stem,entry))
        archive = json.loads((ROOT/'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))
        cls.evidence = {record['reference']:record for record in archive['entries']}

    def profile(self,name):
        found=self.catalog.get(name,[])
        self.assertEqual(len(found),1,f'{name}: expected one canonical profile')
        return found[0][1]

    def test_source_values_and_drone_columns_remain_distinct(self):
        for name,(family,ac,hp,cr,scores) in EXPECTED.items():
            with self.subTest(creature=name):
                entry=self.profile(name)
                self.assertEqual(self.catalog[name][0][0],family)
                self.assertEqual(int(entry['ac']),ac)
                self.assertEqual(int(entry['hp']),hp)
                self.assertEqual(str(entry['cr']),cr)
                self.assertEqual([int(entry['abilities'][a]) for a in ['str','dex','con','int','wis','cha']],scores)
        patrol=self.profile('Civic Patrol Drone')
        spy=self.profile('Spybeetle Drone')
        self.assertIn('Perception +8',patrol['skills'])
        self.assertIn('Perception +6',spy['skills'])
        self.assertIn('Stealth +7',spy['skills'])

    def test_compiled_profiles_join_evidence_and_resolve_current_creature_links(self):
        for name in EXPECTED:
            self.profile(name)
        sections=compile_data(ROOT/'data')
        creatures={e['name']:e for s in sections if s['key']=='monsters' for e in s['entries']}
        ids=[]
        for name in EXPECTED:
            entry=creatures[name]
            self.assertEqual(entry['details']['source_addition_batch'],{'id':'2026-12-03-urban-creatures','label':'Urban hunters and strange menageries','order':'3'})
            self.assertTrue(entry['details']['conversion_notes'])
            ids.append(entry['entryId'])
        self.assertEqual(len(set(ids)),9)
        parent=creatures['Broodforming Ooze']
        self.assertEqual([(r['name'],r['entryId']) for r in parent['relatedEntries']], [('Broodforming Ooze Bud',creatures['Broodforming Ooze Bud']['entryId'])])
        self.assertIn('Biogenic Ooze',self.evidence[self.profile('Broodforming Ooze')['reference']]['original_name'])

    def test_visible_combat_profiles_use_current_rules_and_neutral_names(self):
        for name in EXPECTED:
            entry=self.profile(name)
            for key in ['description','meta','size','type','alignment','cr','ac','hp','speed','block','proficiency_bonus','senses','languages','actions','block_rules']:
                self.assertTrue(entry.get(key),f'{name}: missing {key}')
            visible=' '.join(str(entry.get(k,'')) for k in ['name','group','description','traits','actions','bonus_actions','reactions','condition_immunities','languages'])
            self.assertNotRegex(visible.lower(),r'\b(ravnica|rakdos|dimir|azorius|simic|hightower|benthid|biogenic|frightened|restrained|exhaustion|unconscious)\b')
            for action in entry['actions']:
                text=action['description']
                hit=re.search(r'(?:Melee|Ranged)(?: spell)? attack: ([+-]\d+) to hit',text)
                if hit:
                    self.assertIn('Block DC '+str(int(hit[1])+8),text)
                    self.assertIn('Unblocked strike:',text)

    def test_source_panels_preserve_printed_modifiers_separately_from_scores(self):
        # Source errors are facts in the evidence; playable modifiers derive from scores.
        expected = {
            'Rooftop Blooddrinker': (['+2','+4','+5','+0','+1','+2'], 2300),
            'Illusionweaver Tentacle Lurker': (['+3','+2','+2','+2','+0','-2'], 450),
            'Broodforming Ooze': (['+3','-1','+4','-5','-2','-5'], 1100),
            'Civic Patrol Drone': (['-4','+3','+0','+3','+2','-1'], 50),
            'Spybeetle Drone': (['-4','+4','+0','+1','+3','+1'], 100),
            'Emberhoof Warsteed': (['+3','+2','+3','-3','+1','-1'], 200),
            'Cinderhide Lion': (['+4','+2','+3','-1','+0','+1'], 450),
            'Firebreathing Siege Mammoth': (['+6','+0','+5','-3','+1','-1'], 2900),
        }
        sections=compile_data(ROOT/'data')
        creatures={e['name']:e for s in sections if s['key']=='monsters' for e in s['entries']}
        for name,(modifiers,xp) in expected.items():
            with self.subTest(creature=name):
                original=creatures[name]['details']['original_5e']
                self.assertEqual(original.get('printed_ability_modifiers'),modifiers)
                self.assertEqual(original.get('xp'),str(xp))
        self.assertEqual(creatures['Illusionweaver Tentacle Lurker']['details']['abilities']['cha'],'5')

if __name__=='__main__':
    unittest.main()
