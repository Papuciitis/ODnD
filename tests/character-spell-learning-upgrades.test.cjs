'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),vm=require('./helpers/context.cjs');
const root=path.resolve(__dirname,'..');

function compiledLearningSpell(){
 const interpreters=['.venv/Scripts/python.exe','.venv/bin/python'].map(file=>path.join(root,file));
 const python=process.env.VARA_TEST_PYTHON || interpreters.find(file=>fs.existsSync(file)) || 'python3';
 const script=`
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import yaml
from tests.fixture_data import compile_fixture_data
from odnd.character.character_rules import compile_character_rules

spell = {'name': 'Fixture ember', 'id': 'fixture_ember', 'group': 'arcane', 'lvl': 2, 'types': [],
    'effect': 'Conjure a small ember.', 'upgrades': {
        'meta': {'name': 'Ember variants', 'id': 'variants',
            'desc': 'As there are many variations, pick one upgrade when learning this spell:'},
        'items': [{'name': 'Brighter ember', 'id': 'bright', 'desc': 'The ember shines brightly.', 'type': 'solo'},
            {'name': 'Cooler ember', 'id': 'cool', 'desc': 'The ember glows blue.', 'type': 'solo'}]}}
with TemporaryDirectory() as directory:
    source = Path(directory)
    (source / 'spells.yaml').write_text(yaml.safe_dump({'section': 'spells', 'entries': [spell]}), encoding='utf-8')
    catalog = compile_fixture_data(source)
    print(json.dumps([compile_character_rules(catalog), catalog]))
`;
 return JSON.parse(execFileSync(python,['-c',script],{cwd:root,encoding:'utf8'}));
}

test('a spell learned later grants its one learning upgrade only while known',()=>{
 const [metadata,catalog]=compiledLearningSpell(),context=vm.createContext({crypto:require('node:crypto').webcrypto});
 for(const name of ['entry-order','character-state','character-effects','character-equipment','character-casting','character-prerequisites','character-automation','character-feats','character-rules'])vm.runInContext(fs.readFileSync(path.join(root,'web',name+'.js'),'utf8'),context);
 const rules=context.CharacterRules.create(metadata,catalog),c=rules.enable(context.CharacterState.normalizeCharacter({level:6}));
 const profile=metadata.spellProgressions[0],entry=catalog.find(section=>section.key==='spells').entries[0];
 let derived=rules.derive(c);
 assert.ok(!derived.choices.some(group=>group.spellEntryId===entry.entryId));
 assert.ok(!derived.spellProgressions.some(item=>item.entryId===entry.entryId));
 c.spells.push({id:'learned-ember',entryId:entry.entryId,name:entry.name});
 derived=rules.derive(c);
 let group=derived.choices.find(group=>group.spellEntryId===entry.entryId);
 assert.ok(group,'learning a spell exposes its native variants');
 assert.equal(group.count,1,'learning at a later level still grants exactly one choice');
 c.build.choices[group.id]=[profile.options[0].id];
 c.level=12;
 group=rules.derive(c).choices.find(item=>item.id===group.id);
 assert.equal(group.count,1,'later levels grant no additional learning choices');
 assert.deepEqual(Array.from(group.selected),[profile.options[0].id]);
 c.spells=[];
 derived=rules.derive(c);
 assert.ok(!derived.choices.some(item=>item.spellEntryId===entry.entryId));
 assert.ok(!derived.spellProgressions.some(item=>item.entryId===entry.entryId));
});
