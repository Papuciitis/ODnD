import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {campaignBackupJSON} from '../tabletop/web/campaign-backup.mjs';
const source=await fs.readFile(new URL('../tabletop/web/app.mjs',import.meta.url),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function fixture(){
  const notifications=[],requests=[],confirmations=[],input={files:[{}],value:'backup.json'},scope={
    client:{id:'first',key:'key',api:'https://first.example',generation:1},view:{id:'first',self:{id:'dm'},scene:{mapAsset:'old-asset'}},
    loadedAsset:'',mapUrl:null,mapGeneration:0,importIntent:0,board:{setImage:()=>assert.fail('A stale request must not replace the map.')},
    notify:message=>notifications.push(message),receive:()=>assert.fail('A stale import must not replace the scene.'),
    confirm:message=>{confirmations.push(message);return true;},$ :()=>input,
    URL:{createObjectURL:()=> 'blob:old-map',revokeObjectURL:()=>{}}};
  scope.client.request=(...args)=>{requests.push(args);return Promise.resolve({});};
  vm.createContext(scope);vm.runInContext(source.slice(source.indexOf('function currentSession('),source.indexOf('function saveStatus(')),scope);
  return {scope,notifications,requests,confirmations,input};
}

function exportFixture(){
  const h=fixture(),downloads=[],blobs=[],revoked=[],timers=[];
  Object.assign(h.scope,{Blob,campaignBackupJSON,setTimeout:callback=>timers.push(callback),
    document:{body:{append(){}}},element:()=>({click(){downloads.push({url:this.href,name:this.download});},remove(){}}),
    URL:{createObjectURL:blob=>{blobs.push(blob);return 'blob:campaign-backup';},revokeObjectURL:url=>revoked.push(url)}});
  vm.runInContext(source.slice(source.indexOf("$('export-campaign').onclick="),source.indexOf("$('import-campaign').onchange=")),h.scope);
  return {...h,downloads,blobs,revoked,timers};
}
function abandonExport(scope,transition){
  if(transition==='Back'){scope.client.id=null;scope.client.key=null;scope.client.generation++;scope.view=null;}
  if(transition==='switch'){scope.client.id='second';scope.client.key='second-key';scope.client.generation++;scope.view={id:'second',self:{id:'other-dm'}};}
  if(transition==='reopen')scope.client.generation++;
  if(transition==='actor')scope.view.self={id:'other-dm'};
  if(transition==='server')scope.client.api='https://second.example';
  if(transition==='key')scope.client.key='replacement-key';
}
for(const transition of ['Back','switch','reopen','actor','server','key'])for(const result of ['success','failure'])
  test(`an export ${result} after ${transition} cannot download or notify in the replacement session`,async()=>{
    const h=exportFixture(),response=deferred();h.scope.client.room=()=>response.promise;
    const exporting=h.input.onclick();abandonExport(h.scope,transition);
    if(result==='success')response.resolve({name:'Abandoned table'});else response.reject(new Error('Abandoned export failed'));
    await exporting;
    assert.deepEqual(h.downloads,[]);assert.deepEqual(h.blobs,[]);assert.deepEqual(h.notifications,[]);assert.deepEqual(h.timers,[]);
  });

test('an active export downloads its own backup, reports completion and releases its URL',async()=>{
  const h=exportFixture(),backup={name:'Current table',format:'vara-tabletop',scene:{tokens:[]}};
  h.scope.client.room=async route=>{assert.equal(route,'backup');return backup;};
  await h.input.onclick();
  assert.deepEqual(h.downloads,[{url:'blob:campaign-backup',name:'Current_table-campaign.json'}]);
  assert.equal(await h.blobs[0].text(),campaignBackupJSON(backup));
  assert.deepEqual(h.notifications,['Campaign backup download started.']);
  assert.equal(h.timers.length,1);h.timers[0]();assert.deepEqual(h.revoked,['blob:campaign-backup']);
});

test('an active export failure still reports its server error without creating a download',async()=>{
  const h=exportFixture();h.scope.client.room=async()=>{throw new Error('Current export failed');};
  await h.input.onclick();assert.deepEqual(h.notifications,['Current export failed']);assert.deepEqual(h.downloads,[]);assert.deepEqual(h.blobs,[]);
});
test('a map fetch failure from an abandoned scene does not reset or notify the replacement map',async()=>{
  const h=fixture(),response=deferred();h.scope.client.room=()=>response.promise;
  vm.runInContext(source.slice(source.indexOf('async function loadMap('),source.indexOf('function gameLink(')),h.scope);
  const loading=h.scope.loadMap();h.scope.mapGeneration++;h.scope.client.generation++;h.scope.view={id:'second',self:{id:'dm'},scene:{mapAsset:'sample'}};h.scope.loadedAsset='sample';
  response.reject(new Error('Old map failed'));await loading;
  assert.equal(h.scope.loadedAsset,'sample');assert.deepEqual(h.notifications,[]);
});
test('a backup file finishing after Back does not prompt or submit to a different server',async()=>{
  const h=fixture(),reading=deferred();h.scope.readCampaignBackup=()=>reading.promise;
  vm.runInContext(source.slice(source.indexOf("$('import-campaign').onchange="),source.indexOf("document.addEventListener('keydown'")),h.scope);
  const importing=h.input.onchange();h.scope.client.api='https://second.example';h.scope.client.generation++;h.scope.view=null;
  reading.resolve({name:'Old backup'});await importing;
  assert.deepEqual(h.confirmations,[]);assert.deepEqual(h.requests,[]);assert.deepEqual(h.notifications,[]);
});
test('active map failures still permit retry and show their error',async()=>{
  const h=fixture();h.scope.client.room=async()=>{throw new Error('Current map failed');};
  vm.runInContext(source.slice(source.indexOf('async function loadMap('),source.indexOf('function gameLink(')),h.scope);
  await h.scope.loadMap();assert.equal(h.scope.loadedAsset,'');assert.deepEqual(h.notifications,['Current map failed']);
});
test('an active backup import still confirms, submits and applies its result',async()=>{
  const h=fixture(),received=[],resets=[];h.scope.slates={compendium:{invalidate:()=>resets.push(true)}};h.scope.readCampaignBackup=async()=>({name:'Current backup'});h.scope.receive=value=>received.push(value);
  vm.runInContext(source.slice(source.indexOf("$('import-campaign').onchange="),source.indexOf("document.addEventListener('keydown'")),h.scope);
  await h.input.onchange();assert.equal(h.confirmations.length,1);assert.equal(h.requests.length,1);assert.equal(received.length,1);
  assert.match(h.notifications[0],/Campaign restored/);
  assert.match(h.confirmations[0],/every map.*campaign entity library.*older backups.*empty/i);
  assert.deepEqual(resets,[true]);
});

test('a scene replacement clears the prior image and owned blob before the new scene draws',()=>{
  const h=fixture(),oldImage={},revoked=[];h.scope.board.image=oldImage;h.scope.mapUrl='blob:previous-map';h.scope.loadedAsset='old-asset';
  h.scope.URL.revokeObjectURL=url=>revoked.push(url);
  h.scope.view={id:'first',revision:1,self:{id:'dm'},scene:{mapAsset:'old-asset'}};
  h.scope.client.id='first';h.scope.selected=null;
  const exits=[];
  h.scope.tokenTools={hideMenu:()=>exits.push('menu')};
  h.scope.slates={adventure:{cancelPendingDialog:()=>exits.push('event')}};
  h.scope.board.setScope=()=>{};
  h.scope.board.setView=()=>{assert.equal(h.scope.board.image,null);assert.equal(h.scope.mapUrl,null);assert.deepEqual(revoked,['blob:previous-map']);};
  // Stop after the real receive boundary has assigned the board's new scene.
  h.scope.$=id=>{if(id==='add-dialog')return {open:false};throw new Error('scene assigned');};
  const helperStart=source.indexOf('function clearMap(');
  if(helperStart!==-1)vm.runInContext(source.slice(helperStart,source.indexOf('async function loadMap(')),h.scope);
  vm.runInContext(source.slice(source.indexOf('function receive('),source.indexOf('async function enter(')),h.scope);
  assert.throws(()=>h.scope.receive({id:'first',revision:2,self:{id:'dm'},scene:{mapAsset:'new-asset',tokens:[]}}),/scene assigned/);
  assert.deepEqual(exits,['menu','event']);
});

test('an abandoned map blob is revoked without replacing the new scene image',async()=>{
  const h=fixture(),response=deferred(),revoked=[];h.scope.URL.revokeObjectURL=url=>revoked.push(url);
  h.scope.client.room=()=>response.promise;
  vm.runInContext(source.slice(source.indexOf('async function loadMap('),source.indexOf('function gameLink(')),h.scope);
  const loading=h.scope.loadMap();h.scope.mapGeneration++;h.scope.client.generation++;h.scope.loadedAsset='new-asset';
  response.resolve({blob:async()=>({})});await loading;
  assert.deepEqual(revoked,['blob:old-map']);assert.deepEqual(h.notifications,[]);
});

test('a current asset load survives the initial socket connection and reconnect',async()=>{
  const h=fixture(),response=deferred(),images=[];h.scope.board.setImage=url=>images.push(url);h.scope.client.room=()=>response.promise;
  vm.runInContext(source.slice(source.indexOf('async function loadMap('),source.indexOf('function gameLink(')),h.scope);
  const loading=h.scope.loadMap();h.scope.client.generation+=2;response.resolve({blob:async()=>({})});await loading;
  assert.deepEqual(images,['blob:old-map']);assert.equal(h.scope.mapUrl,'blob:old-map');assert.deepEqual(h.notifications,[]);
});
