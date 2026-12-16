"""Independent source transcription and catalog checks for the wild-beast additions."""

from tests.fixture_data import FixtureTestCase, compile_fixture_data as compile_data, FIXTURE_ROOT
import json
import re
import unittest
import yaml


# Fixed printed values, including source arithmetic errors; do not derive HP from dice.
EXPECTED = {
    'Black-Eyed Hound': (13,27,'1',[14,15,12,12,12,6],200),
    'Sawtooth Crow': (14,22,'1',[8,18,14,3,12,6],200),
    'Ghost Beetle': (14,8,'1/8',[10,10,12,1,7,3],25),
    'Moor Hound': (13,16,'1',[12,15,12,3,14,5],200),
    'Polar Ape': (14,45,'3',[16,14,16,6,12,7],700),
    'Water-Running Steed': (12,19,'3',[18,15,14,10,12,8],700),
    'Giant Anaconda': (15,85,'3',[20,14,15,2,12,6],700),
    'Giant Pit Viper': (14,60,'2',[16,16,14,2,12,6],450),
    'Giant Python': (15,90,'4',[22,14,15,2,12,6],1100),
    'Giant Rattlesnake': (14,65,'2',[16,16,14,2,12,6],450),
    'Giant Spitting Cobra': (14,45,'1',[16,14,14,2,12,6],200),
    'Striped Musk Bear': (12,45,'2',[16,12,16,2,12,7],450),
    'Swarm of Famine Rats': (12,36,'1',[6,14,13,2,10,3],200),
}

class WildBeastBatchTests(FixtureTestCase):
    @classmethod
    def setUpClass(cls):
        cls.entries=[]
        for path in (FIXTURE_ROOT / 'data/monsters').glob('*.yaml'):
            doc=yaml.safe_load(path.read_text(encoding='utf-8-sig'))
            for col in doc if isinstance(doc,list) else [doc]:
                if col.get('section')=='monsters':
                    cls.entries.extend((path.stem,e) for e in col.get('entries',[]))
        archive=json.loads((FIXTURE_ROOT / 'reference/monsters/provenance.json').read_text(encoding='utf-8-sig'))
        cls.archive={e['reference']:e for e in archive['entries']}

    def profile(self,name):
        found=[(f,e) for f,e in self.entries if e['name']==name]
        self.assertEqual(len(found),1,name)
        self.assertEqual(found[0][0],'beasts')
        return found[0][1]

    def test_printed_core_and_original_evidence_are_preserved(self):
        for name,(ac,hp,cr,scores,xp) in EXPECTED.items():
            with self.subTest(creature=name):
                e=self.profile(name)
                self.assertEqual(int(re.match(r'\d+',e['ac'])[0]),ac)
                self.assertEqual(int(re.match(r'\d+',e['hp'])[0]),hp)
                self.assertEqual(str(e['cr']),cr)
                self.assertEqual([int(e['abilities'][a]) for a in ('str','dex','con','int','wis','cha')],scores)
                original=self.archive[e['reference']]['original_5e']
                self.assertEqual(original['xp'],xp)
                self.assertEqual(original['scores'],scores)
                self.assertEqual(len(original['printed_ability_modifiers']),6)
        self.assertEqual(self.profile('Moor Hound')['senses'],'passive Perception 15')

    def test_catalog_batch_and_evidence_join(self):
        for name in EXPECTED:
            self.profile(name)
        compiled=compile_data()
        entries={e['name']:e for s in compiled if s['key']=='monsters' for e in s['entries']}
        ids=[]
        for name in EXPECTED:
            e=entries[name]
            self.assertEqual(e['details']['source_addition_batch'],{'id':'2026-12-03-wild-beasts','label':'Wild beasts and venomous predators','order':'4'})
            self.assertTrue(e['details']['conversion_notes'])
            ids.append(e['entryId'])
        self.assertEqual(len(set(ids)),13)

    def test_current_block_math_and_complete_neutral_profiles(self):
        for name in EXPECTED:
            e=self.profile(name)
            with self.subTest(creature=name):
                for key in ('description','size','type','alignment','cr','ac','hp','speed','block','proficiency_bonus','senses','languages','actions','block_rules'):
                    self.assertTrue(e.get(key),key)
                self.assertEqual(e['type'],'beast')
                dex=(int(e['abilities']['dex'])-10)//2
                self.assertEqual(e['block'],str(max(0,dex))+' / '+format(dex,'+d')+' check')
                visible=' '.join(str(e.get(k,'')) for k in ('name','description','traits','actions','bonus_actions','condition_immunities'))
                self.assertNotRegex(visible.lower(),r'\b(bloodcrow|velocimare|skunkbear|frightened|restrained|unconscious|petrified)\b')
                for action in e.get('actions',[])+e.get('bonus_actions',[]):
                    text=action['description']
                    hit=re.search(r'(?:Melee|Ranged) attack: ([+-]\d+) to hit',text)
                    if hit:
                        self.assertIn('Block DC '+str(int(hit[1])+8),text)
                        self.assertIn('Unblocked strike:',text)

    def test_naming_and_inventory_mark_only_integrated_profiles(self):
        inventory=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-inventory-2026-12-03.json').read_text(encoding='utf-8'))
        names=json.loads((FIXTURE_ROOT / 'reference/monsters/source/creature-source-names-2026-12-03.json').read_text(encoding='utf-8'))
        for name in EXPECTED:
            self.profile(name)
            record=next(r for r in inventory['records'] if r['proposed_name']==name)
            self.assertEqual(record['import_status'],'added')
            mapped=next(r for r in names['entries'] if r['name']==name)
            self.assertEqual(mapped['import_status'],'added')

if __name__=='__main__':
    unittest.main()
