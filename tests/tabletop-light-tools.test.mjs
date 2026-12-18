import test from 'node:test';
import assert from 'node:assert/strict';

const {LightTools}=await import('../tabletop/web/light-tools.mjs').catch(error=>{
  if(error.code!=='ERR_MODULE_NOT_FOUND')throw error;
  return {};
});

const scope={server:'https://synthetic.invalid',generation:1};
const feet=value=>({mode:'feet',feet:value});
const capability=(activationId,kind,range,extra={})=>({id:`record:${activationId}`,kind,range:feet(range),operation:'grant',activation:'manual',
  activationId,sourceName:'Synthetic source',sourceType:'inventory',binding:{id:'private-item',entryId:'private-template'},...extra});
function view(){
  const profile={automaticSenses:[{kind:'darkvision',range:feet(60),revealsTerrain:true,terms:[{id:'secret',operation:'grant',range:feet(60)}]}],
    activatableSenses:[capability('sense:active','truesight',30,{sourceName:'Source sight'})],
    lightSources:[capability('light:manual','light',20,{sourceName:'Carried torch'}),capability('light:auto','light',10,{sourceName:'Automatic glow',activation:'automatic'})],
    unresolved:[{label:'Unbounded secret',reason:'unsupported'}],normalVision:true};
  return {id:'room-a',revision:1,self:{id:'player-a',role:'player'},log:[],scene:{mapAsset:'map-a',width:1000,height:800,gridSize:50,distancePerSquare:5,distanceUnit:'ft',spatialRevision:1,
    ambient:'darkness',lights:[{id:'free-a',x:10,y:20,range:30,ownerSourceId:'private-scene-source'}],tokens:[
      {id:'own',name:'Owned token',ownerId:'player-a',canEditStats:true,hp:10,spatialProfileRevision:3,spatialProfile:profile,activeSpatialSources:['sense:active']},
      {id:'other',name:'Another player',ownerId:'player-b',canEditStats:false,spatialProfileRevision:9,spatialProfile:profile,activeSpatialSources:['light:manual']},
      {id:'gm',name:'Unowned GM token',ownerId:null,canEditStats:false,spatialProfileRevision:0,spatialProfile:profile,activeSpatialSources:[]}
    ]}};
}
function fixture({dispatch}={}){
  assert.equal(typeof LightTools,'function','The light control adapter is not implemented.');
  const commands=[],changes=[],tools=new LightTools({command:async command=>{commands.push(structuredClone(command));return dispatch?dispatch(command):{accepted:true};},onChange:state=>changes.push(state)});
  const current=view();tools.setView(current,scope);tools.setConnected(true);tools.selectToken('own');
  return {tools,current,commands,changes};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};

// Break: leaking a selected non-owner's profile or deriving editing authority from GM role exposes another player's sources.
test('only an editable selected token exposes its own eligible controls',async()=>{
  const {tools,current,commands}=fixture();
  assert.deepEqual(tools.getState().selectedToken,{id:'own',name:'Owned token'});
  assert.deepEqual(tools.getState().automaticSenses,[{kind:'darkvision',label:'darkvision',range:feet(60)}]);
  assert.deepEqual(tools.getState().capabilities,[
    {activationId:'sense:active',label:'Source sight',kind:'truesight',range:feet(30),active:true,canToggle:true},
    {activationId:'light:manual',label:'Carried torch',kind:'light',range:feet(20),active:false,canToggle:true},
    {activationId:'light:auto',label:'Automatic glow',kind:'light',range:feet(10),active:true,canToggle:false}
  ]);
  tools.selectToken('other');assert.equal(tools.getState().selectedToken,null);assert.deepEqual(tools.getState().capabilities,[]);assert.deepEqual(tools.getState().automaticSenses,[]);
  await assert.rejects(tools.activate('light:manual',true));assert.deepEqual(commands,[]);
  const gm=structuredClone(current);gm.self={id:'dm',role:'dm'};gm.scene.tokens.find(token=>token.id==='gm').canEditStats=true;
  tools.setView(gm,scope);tools.selectToken('other');assert.deepEqual(tools.getState().capabilities,[]);
  tools.selectToken('gm');await tools.activate('light:manual',true);assert.equal(commands[0].id,'gm');
});

// Break: sending cap.id or an old profile revision makes activation target the wrong tier or bypass profile CAS.
test('manual light and sense activation submit the stable selection and current profile revision',async()=>{
  const {tools,current,commands}=fixture();
  assert.deepEqual(await tools.activate('light:manual',true),{accepted:true});
  await tools.activate('sense:active',false);
  assert.deepEqual(commands,[
    {type:'spatial.activate',id:'own',activationId:'light:manual',active:true,expectedSpatialProfileRevision:3},
    {type:'spatial.activate',id:'own',activationId:'sense:active',active:false,expectedSpatialProfileRevision:3}
  ]);
  const tier=structuredClone(current);const own=tier.scene.tokens[0];own.spatialProfileRevision=4;
  own.spatialProfile.lightSources[0]={...own.spatialProfile.lightSources[0],id:'new-tier-record',range:feet(40),bands:[{key:'bright',range:feet(20)},{key:'dim',range:feet(40)}]};
  tools.setView(tier,scope);await tools.activate('light:manual',true);
  assert.equal(commands[2].expectedSpatialProfileRevision,4);assert.equal(commands[2].activationId,'light:manual');
  assert.deepEqual(tools.getState().capabilities[1].bands,[{key:'bright',range:feet(20)},{key:'dim',range:feet(40)}]);
});

// Break: a client-manufactured selector, automatic source or loosely typed boolean sends an unintended activation.
test('unknown, automatic and malformed activation requests fail without a command',async()=>{
  const {tools,current,commands}=fixture();
  for(const [id,active] of [['missing',true],['record:light:manual',true],['light:auto',false],['darkvision',true],['light:manual','true'],['light:manual',1],['light:manual',null]])await assert.rejects(tools.activate(id,active));
  for(const revision of [-1,1.5,Number.MAX_SAFE_INTEGER+1,undefined]){
    const changed=structuredClone(current);changed.scene.tokens[0].spatialProfileRevision=revision;tools.setView(changed,scope);
    await assert.rejects(tools.activate('light:manual',true));
  }
  assert.deepEqual(commands,[]);
});

// Break: returning a command response as state or aliasing a profile lets callers invent authoritative activation.
test('snapshots are narrow copied state and command responses never replace setView',async()=>{
  const response=view();response.scene.ambient='daylight';response.scene.tokens[0].activeSpatialSources=['light:manual'];
  const {tools,current,changes}=fixture({dispatch:()=>response}),before=structuredClone(current);
  const state=tools.getState();state.lights[0].x=666;state.capabilities[0].range.feet=999;state.automaticSenses[0].range.feet=999;
  changes.at(-1).selectedToken.name='Changed copy';changes.at(-1).capabilities[1].label='Changed copy';
  current.scene.tokens[0].spatialProfile.lightSources[0].range.feet=777;
  const result=await tools.activate('light:manual',true);assert.equal(result,response);
  assert.equal(tools.getState().ambient,'darkness');assert.equal(tools.getState().capabilities[1].active,false);assert.equal(tools.getState().capabilities[1].range.feet,20);
  assert.equal(tools.getState().lights[0].x,10);assert.equal(tools.getState().selectedToken.name,'Owned token');
  assert.deepEqual(Object.keys(tools.getState()).sort(),['ambient','automaticSenses','canManageScene','capabilities','connected','lights','pending','selectedToken','unresolved']);
  assert.deepEqual(tools.getState().lights,[{id:'free-a',x:10,y:20,range:30}]);
  const output=JSON.stringify(changes);for(const privateField of ['binding','private-source','private-item','private-template','private-entry','sourceType','ownerSourceId'])assert.equal(output.includes(privateField),false,privateField);
  assert.deepEqual(before.scene.tokens[0].activeSpatialSources,['sense:active']);
});

// Break: allowing scene light commands for a player or while offline bypasses the intended GM/connection gate.
test('scene management is GM-only and all commands require a connected current view',async()=>{
  const {tools,current,commands}=fixture();
  for(const action of [()=>tools.addLight({x:1,y:2,range:20}),()=>tools.updateLight('free-a',{range:20}),()=>tools.deleteLight('free-a'),()=>tools.setAmbient('daylight')])await assert.rejects(action());
  const gm=structuredClone(current);gm.self={id:'dm',role:'dm'};tools.setView(gm,scope);tools.setConnected(false);
  for(const action of [()=>tools.addLight({x:1,y:2,range:20}),()=>tools.updateLight('free-a',{range:20}),()=>tools.deleteLight('free-a'),()=>tools.setAmbient('daylight')])await assert.rejects(action());
  tools.setView(current,scope);tools.selectToken('own');await assert.rejects(tools.activate('light:manual',true));
  tools.setConnected(true);tools.setView(null,scope);await assert.rejects(tools.setAmbient('daylight'));assert.deepEqual(commands,[]);
});

// Break: nested fields, default ranges or coordinate conversion alters the exact explicit GM light command.
test('GM free light commands flatten explicit feet and current map coordinates literally',async()=>{
  const {tools,current,commands}=fixture(),gm=structuredClone(current);gm.self={id:'dm',role:'dm'};tools.setView(gm,scope);
  assert.equal(tools.getState().canManageScene,true);
  await tools.addLight({x:0,y:799,range:20});await tools.updateLight('free-a',{x:999,y:0,range:999999});
  await tools.updateLight('free-a',{range:15});await tools.deleteLight('free-a');await tools.setAmbient('daylight');await tools.setAmbient('darkness');
  assert.deepEqual(commands,[{type:'light.add',x:0,y:799,range:20},{type:'light.update',id:'free-a',x:999,y:0,range:999999},
    {type:'light.update',id:'free-a',range:15},{type:'light.delete',id:'free-a'},{type:'scene.ambient',ambient:'daylight'},{type:'scene.ambient',ambient:'darkness'}]);
  assert.deepEqual(tools.getState().lights,[{id:'free-a',x:10,y:20,range:30}]);assert.equal(tools.getState().ambient,'darkness');
});

// Break: accepting unknown/private fields or absent/nonfinite/range coordinates lets accidental form data become a server command.
test('invalid free light fields, bounds, identifiers and ambient values fail locally',async()=>{
  const {tools,current,commands}=fixture(),gm=structuredClone(current);gm.self={id:'dm',role:'dm'};tools.setView(gm,scope);
  for(const fields of [{x:1,y:2},{x:1,y:2,range:0},{x:1,y:2,range:-1},{x:1,y:2,range:1000000},{x:1,y:2,range:NaN},
    {x:1,y:2,range:Infinity},{x:-1,y:2,range:20},{x:1000,y:2,range:20},{x:1,y:800,range:20},{x:1,y:Infinity,range:20},
    {x:1,y:2,range:20,binding:{id:'secret'}},{x:1,y:2,range:20,id:'client-id'},null,[]])await assert.rejects(tools.addLight(fields));
  for(const fields of [{},{x:1000},{y:-1},{range:0},{range:'20'},{ownerId:'dm'},{range:20,sourceId:'private'},null,[]])await assert.rejects(tools.updateLight('free-a',fields));
  for(const id of ['missing','',null]){await assert.rejects(tools.updateLight(id,{range:20}));await assert.rejects(tools.deleteLight(id));}
  for(const ambient of ['dusk','',null,true,{}])await assert.rejects(tools.setAmbient(ambient));assert.deepEqual(commands,[]);
});

// Break: a held request in an abandoned table must not block a valid action in the replacement table.
test('a held table A request releases pending on replacement so table B can submit immediately',async()=>{
  const a=deferred(),b=deferred(),{tools,current,commands}=fixture({dispatch:command=>command.id==='own'?a.promise:b.promise});
  const first=tools.activate('light:manual',true);assert.equal(tools.getState().pending,true);assert.equal(tools.getState().capabilities[1].active,false);
  assert.equal(await tools.activate('light:manual',true),null,'Duplicate actions stay suppressed in the same context.');
  const replacement=structuredClone(current);replacement.id='room-b';replacement.scene.tokens[0].id='own-b';
  tools.setView(replacement,{...scope,generation:2});tools.selectToken('own-b');
  assert.equal(tools.getState().pending,false,'An abandoned request must not lock replacement controls.');
  const second=tools.activate('sense:active',false);assert.equal(tools.getState().pending,true);assert.deepEqual(commands.map(command=>command.id),['own','own-b']);
  b.resolve({currentRoom:true});assert.deepEqual(await second,{currentRoom:true});assert.equal(tools.getState().pending,false);
  a.resolve({oldRoom:true});assert.equal(await first,null);assert.equal(tools.getState().pending,false);
});

// Break: an old request's finally callback must not unlock a newer pending request.
test('old table A success or failure cannot release table B pending or suppress its current error',async()=>{
  for(const outcome of ['success','failure']){
    const a=deferred(),b=deferred(),{tools,current,commands}=fixture({dispatch:command=>command.id==='own'?a.promise:b.promise});
    const first=tools.activate('light:manual',true),replacement=structuredClone(current);replacement.id='room-b';replacement.scene.tokens[0].id='own-b';
    tools.setView(replacement,{...scope,generation:2});tools.selectToken('own-b');const second=tools.activate('light:manual',true);
    if(outcome==='success')a.resolve({oldRoom:true});else a.reject(new Error('Abandoned A failure'));
    assert.equal(await first,null);assert.equal(tools.getState().pending,true,'Only the current request owns its pending lock.');
    assert.equal(await tools.activate('light:manual',true),null);assert.equal(commands.length,2);
    b.reject(new Error('Current B failure'));await assert.rejects(second,/Current B failure/);assert.equal(tools.getState().pending,false);
  }
});

// Break: using room revision or the whole view as request ownership makes HP/chat suppress a current error.
test('HP and chat retain selection and keep current success and errors observable',async()=>{
  for(const outcome of ['success','failure']){
    const gate=deferred(),{tools,current}=fixture({dispatch:()=>gate.promise}),pending=tools.activate('light:manual',true);
    const next=structuredClone(current);next.revision++;next.scene.tokens[0].hp=4;next.log.push({id:'chat',text:'Unrelated chat'});tools.setView(next,scope);
    assert.equal(tools.getState().selectedToken.id,'own');assert.equal(tools.getState().pending,true);
    if(outcome==='success'){gate.resolve({accepted:true});assert.deepEqual(await pending,{accepted:true});}
    else {gate.reject(new Error('Current failure'));await assert.rejects(pending,/Current failure/);}
    assert.equal(tools.getState().pending,false);
  }
});

const replacements=[
  ['room',value=>{value.id='room-b';}],['actor',value=>{value.self.id='player-replacement';}],['role',value=>{value.self.role='dm';}],
  ['map',value=>{value.scene.mapAsset='map-b';}],['bounds',value=>{value.scene.width=900;}],['grid',value=>{value.scene.gridSize=25;}],
  ['profile revision',value=>{value.scene.tokens[0].spatialProfileRevision++;}],['range',value=>{value.scene.tokens[0].spatialProfile.lightSources[0].range.feet=40;}],
  ['source removal',value=>{value.scene.tokens[0].spatialProfile.lightSources=[];}],['active selection',value=>{value.scene.tokens[0].activeSpatialSources=['light:manual'];}],
  ['owner',value=>{value.scene.tokens[0].ownerId='player-b';}],['authority',value=>{value.scene.tokens[0].canEditStats=false;}],
  ['token removal',value=>{value.scene.tokens=value.scene.tokens.slice(1);}]
];

// Break: a delayed action result/error surviving a session or source boundary affects the replacement controls.
test('scope, actor, role, map, ownership and profile changes abandon old completion effects',async()=>{
  for(const [name,replace] of replacements)for(const outcome of ['success','failure']){
    const gate=deferred(),{tools,current,commands}=fixture({dispatch:()=>gate.promise}),pending=tools.activate('light:manual',true);
    const next=structuredClone(current);replace(next);tools.setView(next,scope);
    if(outcome==='success')gate.resolve({privateOldResponse:true});else gate.reject(new Error('Abandoned failure'));
    assert.equal(await pending,null,`${name} ${outcome}`);assert.equal(commands.length,1);assert.equal(tools.getState().pending,false);
  }
  for(const [name,nextScope] of [['server',{...scope,server:'https://other.invalid'}],['generation',{...scope,generation:2}]]){
    const gate=deferred(),{tools,current}=fixture({dispatch:()=>gate.promise}),pending=tools.activate('light:manual',true);tools.setView(current,nextScope);
    gate.reject(new Error('Abandoned failure'));assert.equal(await pending,null,name);
  }
});

// Break: selecting another token then returning, disconnect/reconnect or clearing the view revives old ownership.
test('selection and connection boundaries cannot be undone before an old request settles',async()=>{
  for(const abandon of [tools=>{tools.selectToken('other');tools.selectToken('own');},tools=>{tools.selectToken(null);tools.selectToken('own');},
    tools=>{tools.setConnected(false);tools.setConnected(true);},tools=>{tools.setView(null,scope);tools.setView(view(),scope);}]){
    const gate=deferred(),{tools}=fixture({dispatch:()=>gate.promise}),pending=tools.activate('light:manual',true);abandon(tools);
    gate.resolve({oldResponse:true});assert.equal(await pending,null);assert.equal(tools.getState().pending,false);
  }
});

// Break: late settlement after destroy emits another state or allows the disposed controller to submit new commands.
test('destroy clears copied controls and permanently suppresses delayed callbacks',async()=>{
  const gate=deferred(),{tools,current,commands,changes}=fixture({dispatch:()=>gate.promise}),pending=tools.activate('light:manual',true);
  tools.destroy();assert.deepEqual(tools.getState(),{connected:false,pending:false,canManageScene:false,ambient:null,lights:[],selectedToken:null,automaticSenses:[],capabilities:[],unresolved:[]});
  const count=changes.length;tools.setView(current,scope);tools.setConnected(true);tools.selectToken('own');
  assert.equal(await tools.activate('light:manual',true),null);assert.equal(await tools.addLight({x:1,y:2,range:20}),null);
  gate.reject(new Error('Disposed failure'));assert.equal(await pending,null);assert.equal(changes.length,count);assert.equal(commands.length,1);
});

test('unknown declared range controls expose copied eligibility and effective manual availability without activation',async()=>{
  const {tools,current}=fixture(),own=current.scene.tokens[0],source={...capability('range:manual','truesight',30),range:{mode:'unknown'},label:'Unknown temporary sight',reason:'unknown-range'};
  own.spatialProfile.unresolved=[source,{label:'Unsupported private limitation',reason:'unsupported'}];
  own.spatialRangeOverrides={'range:manual':30};tools.setView(current,scope);
  const state=tools.getState();assert.deepEqual(state.unresolved,[
    {activationId:'range:manual',label:'Unknown temporary sight',kind:'truesight',reason:'unknown-range',canSetRange:true,currentRange:30},
    {label:'Unsupported private limitation',reason:'unsupported',canSetRange:false,currentRange:null}
  ]);
  const effective=state.capabilities.find(row=>row.activationId==='range:manual');assert.equal(effective.range.feet,30);assert.equal(effective.active,false);
  state.unresolved[0].currentRange=999;assert.equal(tools.getState().unresolved[0].currentRange,30);
  tools.selectToken('other');assert.deepEqual(tools.getState().unresolved,[]);
});

test('explicit range entry and clear submit only eligible source IDs and current CAS, including zero feet',async()=>{
  const {tools,current,commands}=fixture(),own=current.scene.tokens[0];
  own.spatialProfile.unresolved=[{...capability('range:manual','truesight',30),range:{mode:'unknown'},label:'Unknown sight',reason:'unknown-range'}];tools.setView(current,scope);
  for(const range of [30,0,null])await tools.setRange('range:manual',range);
  assert.deepEqual(commands,[30,0,null].map(range=>({type:'spatial.range',id:'own',activationId:'range:manual',range,expectedSpatialProfileRevision:3})));
  for(const range of [undefined,-1,Infinity,NaN,'30',1000000])await assert.rejects(tools.setRange('range:manual',range));
  for(const id of ['light:manual','missing'])await assert.rejects(tools.setRange(id,30));
  tools.setConnected(false);await assert.rejects(tools.setRange('range:manual',30));assert.equal(commands.length,3);
});

test('a range request abandons late errors after selection or explicit override changes',async()=>{
  for(const transition of ['selection','override']){
    const gate=deferred(),{tools,current}=fixture({dispatch:()=>gate.promise}),own=current.scene.tokens[0];
    own.spatialProfile.unresolved=[{...capability('range:manual','truesight',30),range:{mode:'unknown'},label:'Unknown sight',reason:'unknown-range'}];tools.setView(current,scope);
    const pending=tools.setRange('range:manual',30);
    if(transition==='selection')tools.selectToken('other');else {own.spatialRangeOverrides={'range:manual':60};tools.setView(current,scope);}
    gate.reject(new Error('Abandoned range failure'));assert.equal(await pending,null);assert.equal(tools.getState().pending,false);
  }
});
