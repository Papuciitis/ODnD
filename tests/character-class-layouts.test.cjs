'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('./helpers/context.cjs');

function build(classes, classOrder, catalog = []) {
  const context = vm.createContext();
  const scripts = ['entry-order', 'character-state', 'character-effects', 'character-equipment',
    'character-casting', 'character-prerequisites', 'character-automation', 'character-feats', 'character-rules',
    'character-builder'];
  for (const script of scripts) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../web', script + '.js'), 'utf8'), context);
  }
  const rules = context.CharacterRules.create({classes}, catalog);
  const character = rules.enable(context.CharacterState.normalizeCharacter({level:classOrder.length}));
  character.build.classId = classOrder[0];
  character.build.classOrder = classOrder;
  const derive = () => rules.derive(character);
  const choose = (group, option) => { character.build.choices[group] = option ? [option] : []; };
  return {derive, choose, character, rules, context};
}

function localClass(id, name, features) {
  return {id, name, hitDie:'d8', saves:[], proficiencies:{}, archetypeLevels:[], features};
}

const feature = (id, name, level, choices = []) => ({id, name, level, details:'Local rule.', choices});

function pairedFeature(id, name, level, optionalGate) {
  const pair = {pairedSet:id, ...(optionalGate ? {optionalSet:id, optionalGate} : {})};
  return feature(id, name, level, [
    {...pair, id:id + '-cost', label:'Obligation', count:1, options:[
      {id:id + '-debt', name:'Pledge', effects:{speed:-5}}
    ]},
    {...pair, id:id + '-benefit', label:'Allowance', count:1, options:[
      {id:id + '-gift', name:'Endowment', grantsFeat:1, featRestriction:'no-ability-increase',
        effects:{hpFlat:5}, choiceGrants:[{groupId:'supplemental', count:1}]}
    ]}
  ]);
}

function pairedBuild(optionalGate) {
  const catalog = [{key:'feats', entries:[
    {entryId:'eligible', name:'Eligible feat', details:{description:'Gain a token.'}, automation:{repeatLimit:1, abilityIncrease:false}},
    {entryId:'ability', name:'Ability feat', details:{description:'Increase an ability score by 1.'}, automation:{repeatLimit:1, abilityIncrease:true}},
    {entryId:'unmet', name:'Unmet feat', details:{description:'Gain a token.', requirements:'Strength 30'}, automation:{repeatLimit:1, abilityIncrease:false}}
  ]}];
  const features = [
    pairedFeature('regular', 'Founding covenant', 1),
    feature('earlier', 'Earlier training', 1, [{id:'supplemental', label:'Techniques', count:0,
      options:[{id:'supplement', name:'Travel training'}]}])
  ];
  if (optionalGate) features.push(pairedFeature('extra', 'Ability score improvement', 2, optionalGate));
  return build([localClass('local', 'Covenant keeper', features)], ['local','local'], catalog);
}

test('a renamed pair activates both effects and its choice grant only after both selections', () => {
  const {choose, derive} = pairedBuild();
  const base = derive();
  choose('regular-cost', 'regular-debt');
  assert.equal(derive().speed, base.speed);
  choose('regular-cost');
  choose('regular-benefit', 'regular-gift');
  let d = derive();
  assert.equal(d.hpMaximum, base.hpMaximum);
  assert.equal(d.choices.find(group => group.id === 'supplemental').count, 0);

  choose('regular-cost', 'regular-debt');
  d = derive();
  assert.equal(d.speed, base.speed - 5);
  assert.equal(d.hpMaximum, base.hpMaximum + 5);
  assert.equal(d.choices.find(group => group.id === 'supplemental').count, 1);
});

test('a renamed optional pair uses its own gate and restricts the reward feat picker', () => {
  const {choose, derive} = pairedBuild({label:'Renew the covenant', option:'Accept a new oath', details:'Record the oath here.'});
  choose('regular-cost', 'regular-debt');
  choose('regular-benefit', 'regular-gift');
  const base = derive();
  const gate = base.choices.find(group => group.optional);
  assert.equal(gate.label, 'Renew the covenant');
  assert.equal(gate.options[0].name, 'Accept a new oath');
  assert.equal(gate.options[0].details, 'Record the oath here.');
  assert.ok(base.choices.some(group => group.label === 'Ability score improvement'));

  choose(gate.id, gate.options[0].id);
  choose('extra-benefit', 'extra-gift');
  let d = derive();
  assert.equal(d.hpMaximum, base.hpMaximum);
  assert.ok(!d.choices.some(group => group.kind === 'feat' && group.featureId === 'extra'));

  choose('extra-cost', 'extra-debt');
  d = derive();
  const picker = d.choices.find(group => group.kind === 'feat' && group.featureId === 'extra');
  assert.ok(picker);
  assert.deepEqual(Array.from(picker.options, option => option.name), ['Eligible feat']);
  choose(picker.id, 'eligible');
  assert.ok(derive().features.some(item => item.entryId === 'eligible'));

  choose(gate.id);
  d = derive();
  assert.equal(d.hpMaximum, base.hpMaximum);
  assert.equal(d.speed, base.speed);
  assert.ok(!d.choices.some(group => group.id === picker.id));
  assert.ok(!d.features.some(item => item.entryId === 'eligible'));
});

test('class alternatives reach their own ASI or bonus at the correct class level', () => {
  const milestone = id => feature(id, 'Ability score improvement', 2, [{id:id + '-bonus', label:'Bonus technique', count:1,
    options:[{id:id + '-technique', name:'Standard technique'}]}]);
  const second = {...milestone('second-asi'), grantsFeat:1};
  const classes = [
    localClass('first', 'Trickster', [milestone('first-asi')]),
    localClass('second', 'Wayfarer', [second, feature('second-training', 'Trail techniques', 2, [
      {id:'training', label:'Trail techniques', count:1, bonusAlternative:'Wayfarer',
        options:[{id:'training-start', name:'Trail signs'}, {id:'training-extra', name:'Terrain reading'}]},
      {id:'focus', label:'Focus techniques', count:1, asiAlternative:2,
        options:[{id:'focus-start', name:'Center'}, {id:'focus-extra', name:'Balance'}]}
    ])])
  ];
  const {derive, choose, character} = build(classes, ['first','first','second','second']);
  character.level = 3;
  assert.ok(!derive().choices.some(group => group.id === 'training'));
  character.level = 4;
  const byId = id => derive().choices.find(group => group.id === id);
  assert.ok(!byId('first-asi:asi').options.some(option => option.choiceGrants));
  assert.ok(!byId('first-asi-bonus').options.some(option => option.choiceGrants));
  assert.ok(!byId('second-asi:granted-feat').options.some(option => option.choiceGrants));
  const improvement = byId('second-asi:asi');
  const bonus = byId('second-asi-bonus');
  assert.equal(improvement.level, 4);
  choose(improvement.id, improvement.options.find(option => option.name === '+2 Strength').id);
  choose(bonus.id, bonus.options.find(option => option.choiceGrants?.some(grant => grant.groupId === 'training')).id);
  assert.equal(byId('training').count, 2);
  assert.equal(derive().abilities.str, character.abilities.str + 2);
  choose(improvement.id, improvement.options.find(option => option.choiceGrants?.some(grant => grant.groupId === 'focus')).id);
  assert.equal(byId('focus').count, 3);
  assert.equal(byId('training').count, 2);
});

test('withdrawing one choice grant leaves the other owner’s saved effect and level intact', () => {
  const route = id => [{id, label:'Route', count:1, options:[
    {id:id + '-grant', name:'Study another technique', choiceGrants:[{groupId:'techniques', count:1}]}
  ]}];
  const choices = [{id:'techniques', label:'Techniques', count:1, options:[
    {id:'ordinary', name:'Ordinary technique', effects:{hpFlat:2}},
    {id:'earlier', name:'Earlier technique', effects:{hpFlat:3}},
    {id:'later', name:'Later technique', effects:{hpFlat:5}},
    {id:'replacement', name:'Replacement technique', effects:{hpFlat:9}},
    {id:'native-next', name:'Later ordinary technique', effects:{hpFlat:11}}
  ], countByLevel:[{level:5,count:2}]}];
  const local = localClass('local', 'Guide', [feature('training', 'Training', 1, choices),
    feature('earlier-milestone', 'Earlier route', 2, route('early')),
    feature('later-milestone', 'Later route', 4, route('late'))]);
  const {choose, character, rules, context} = build([local], ['local','local','local','local']);
  const hp = rules.derive(character).hpMaximum;
  choose('early','early-grant');
  choose('late','late-grant');
  character.build.choices.techniques = ['ordinary','earlier','later'];
  let saved = rules.reconcile(character);
  saved.build.choices.early = [];

  function verify(expected, bonus) {
    const derived = rules.derive(saved);
    const group = derived.choices.find(group => group.id === 'techniques');
    const picks = Array.from(group.selectedSlots, (id, index) => id ? [id,group.slotOrigins[index].level] : null).filter(Boolean);
    assert.deepEqual(picks, expected);
    assert.equal(derived.hpMaximum, hp + bonus);
  }
  verify([['ordinary',1],['later',4]],7);

  const ui = context.CharacterBuilder.create({rules, show:()=>{}, onFinish:value=>{saved=value;}});
  ui.start(saved);
  ui.handleAction('builder-remove-choice',{dataset:{choiceId:'techniques',choiceSlot:'1'}});
  ui.handleAction('builder-choose-option',{dataset:{choiceId:'techniques',optionId:'replacement'}});
  ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});
  ui.handleAction('builder-finish',{});
  verify([['ordinary',1],['replacement',4]],11);

  saved.build.choices.early = ['early-grant'];
  verify([['ordinary',1],['earlier',2],['replacement',4]],14);
  saved.level = 5;
  saved.build.classOrder.push('local');
  const higherHp = rules.derive(saved).hpMaximum;
  const higherGroup = rules.derive(saved).choices.find(group => group.id === 'techniques');
  assert.equal(higherGroup.count,4);
  assert.deepEqual(Array.from(higherGroup.selectedSlots),['ordinary','','earlier','replacement']);
  ui.start(saved);
  ui.handleAction('builder-choose-option',{dataset:{choiceId:'techniques',optionId:'native-next'}});
  ui.handleAction('builder-step',{dataset:{builderStep:'Review'}});
  ui.handleAction('builder-finish',{});
  assert.equal(rules.derive(saved).hpMaximum,higherHp+11);
});
