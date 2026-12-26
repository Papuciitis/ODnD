import {GameClient,apiAddress,randomKey,invitation} from './client.mjs';
import {MapBoard} from './board.mjs';
import {TokenTools} from './token-tools.mjs';
import {Slates} from './slates.mjs';
import {campaignBackupJSON,readCampaignBackup} from './campaign-backup.mjs';
import {SavedTablePreview} from './saved-table-preview.mjs';
import {Artwork} from './artwork.mjs';

const $=id=>document.getElementById(id);
for(const id of ['invite-dialog','add-dialog','settings-dialog'])globalThis.PopupDismissal?.bind($(id));
const element=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
const SESSION_KEY='vara.tabletop.sessions.v1';
let tokenTools,slates,tokenPlacement=null,activePreview=null,lobbyGeneration=0,lobbyBusy=null,serverReady=false,serverCheck=0,addingToken=null,addIntent=0,mapIntent=0,importIntent=0;
let view=null,selected=null,online=[],connected=false,serverMode='',loadedAsset='',mapUrl=null,mapGeneration=0,toastTimer,inspectorToken=null;
let appliedViewContext=null;
const pendingWork=new Set();
function read(key,fallback) {try{return JSON.parse(localStorage.getItem(key)) ?? fallback;}catch{return fallback;}}
function write(key,value) {try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
function sessions() {return read(SESSION_KEY,[]).filter(s=>s && /^[a-f0-9]{16}$/.test(s.id) && /^[a-f0-9]{64}$/.test(s.key) && typeof s.server==='string');}
function notify(text,error=false) {clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.toggle('error',error);$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,5500);}
function remember() {
  if(!view)return;
  const list=sessions().filter(s=>!(s.id===view.id && s.server===client.api));
  list.unshift({id:view.id,key:client.key,server:client.api,name:view.name,role:view.self.role,updatedAt:view.savedAt});
  if(!write(SESSION_KEY,list.slice(0,20)))notify('This browser cannot remember game access. Keep your private access link before leaving.',true);
}
function lobbyError(error) {$('lobby-error').textContent=error.message || String(error);$('lobby-error').hidden=false;}
function setTab(join) {
  $('create-form').hidden=join;$('join-form').hidden=!join;
  $('create-tab').setAttribute('aria-selected',String(!join));$('join-tab').setAttribute('aria-selected',String(join));
}
function currentSession(){return {id:client.id,key:client.key,api:client.api,generation:client.generation,actor:view?.self.id};}
function sessionCurrent(session){return client.id===session.id && client.key===session.key && client.api===session.api && client.generation===session.generation && view?.self.id===session.actor;}
function partyMenuContext(){
  const scene=view?.scene;
  return JSON.stringify([client.id,client.key,client.api,client.generation,view?.id,view?.self.id,view?.self.role,
    scene?.mapAsset,scene?.width,scene?.height,scene?.gridSize,scene?.distancePerSquare,scene?.distanceUnit,selected]);
}
function showMapContext(context){
  tokenTools?.showMenu(context);
  const reports=slates?.partyReports,menu=tokenTools?.menu,scene=view?.scene;
  if(!connected || !client.ready || !reports || !scene || !menu || menu.hidden)return;
  const point={x:context.point?.x,y:context.point?.y};
  if(!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x<0 || point.x>=scene.width || point.y<0 || point.y>=scene.height)return;
  const opening=partyMenuContext(),generation=tokenTools.menuGeneration,selection=reports.getSelected();
  const current=()=>connected && client.ready && partyMenuContext()===opening && !menu.hidden && tokenTools.menuGeneration===generation
    && (!context.tokenId || view.scene.tokens.some(token=>token.id===context.tokenId));
  const action=(title,run)=>{const item=element('button','menu-action',title);item.type='button';item.setAttribute('role','menuitem');
    item.onclick=()=>{if(!current())return;run();};menu.append(item);};
  action('Mark for party',()=>{tokenTools.hideMenu();reports.openAdd(point);});
  if(selection?.canEdit)action('Move selected marker here',()=>{
    const now=reports.getSelected();
    if(!now?.canEdit || now.marker.id!==selection.marker.id || !view.scene.tags?.some(marker=>marker.id===selection.marker.id))return;
    tokenTools.hideMenu();reports.openEdit(selection.marker.id,{point});
  });
  menu.style.left=Math.max(8,Math.min(context.x,innerWidth-menu.offsetWidth-8))+'px';
  menu.style.top=Math.max(8,Math.min(context.y,innerHeight-menu.offsetHeight-8))+'px';
}
let unconfirmed=null;
function saveStatus(){
  const status=$('save-status');
  if(unconfirmed && !sessionCurrent(unconfirmed))unconfirmed=null;
  const busy=[...pendingWork].some(sessionCurrent);
  status.disabled=busy || !connected || !unconfirmed;
  status.textContent=busy?'Saving changes…':!connected?'Changes paused until connected':
    unconfirmed?'Save unconfirmed · Refresh':'All changes saved';
  const failed=unconfirmed;
  status.onclick=status.disabled?null:async()=>{
    if(unconfirmed!==failed || !sessionCurrent(failed) || status.disabled)return;
    status.disabled=true;
    try{
      // Re-read the authoritative state. Never replay a possibly applied hit.
      const current=await client.room('view');
      if(unconfirmed!==failed || !sessionCurrent(failed))return;
      receive(current);
      unconfirmed=null;
      status.textContent='Server state loaded';
      status.onclick=null;
    }catch(error){if(sessionCurrent(failed)){notify(error.message,true);saveStatus();}}
  };
}
function beginPending(session){
  pendingWork.add(session);saveStatus();
  return error=>{
    pendingWork.delete(session);
    if(error && sessionCurrent(session) && !(error.status<500))unconfirmed=session;
    saveStatus();
  };
}
function lobbyControls(){for(const id of ['create-game','join-game'])$(id).disabled=!serverReady || lobbyBusy!==null;}
function newLobbyIntent(){lobbyGeneration++;lobbyBusy=null;lobbyControls();return lobbyGeneration;}
function resetAddSubmission(){addingToken=null;addIntent++;$('new-token-form').querySelector('[type="submit"]').disabled=false;}
function showAddDialog(point=null){tokenPlacement=point;addIntent++;$('add-dialog').showModal();}
function status(state) {
  connected=state==='ready';board.enabled=connected;
  if(connected && view){
    board.setScope({server:client.api,room:view.id,actor:view.self.id,generation:client.generation});
    board.visionLayer?.syncExploration?.();
  }
  $('game-status').textContent=connected?(serverMode==='local'?'Local preview connected':'Connected to the table'):state==='blocked'?'Access not verified. Rejoin the game.':state==='offline'?'Reconnecting…':'Connecting…';
  $('game-status-dot').className='status-dot '+(connected?'ready':'offline');
  $('connection-overlay').hidden=connected;
  $('connection-overlay').textContent=state==='blocked'?'Access could not be verified. Return to your tables and rejoin.':state==='connecting'?'Connecting to the table…':'Connection lost. Reconnecting…';
  for(const id of ['add-token','mobile-add-token','apply-grid','reveal-all','conceal-all','remember-terrain','clear-exploration','start-combat','next-turn','end-combat','delete-token'])$(id).disabled=!connected;
  $('token-fields').disabled=!connected || !(view?.self.role==='dm' || view?.scene.tokens.find(token=>token.id===selected)?.ownerId===view?.self.id);
  tokenTools?.setConnected(connected);
  slates?.render(connected);
  if(view)renderCombat();
  saveStatus();
}
const client=new GameClient({onState:receive,onStatus:status});
const artwork=new Artwork(client,async body=>{
  const session=currentSession(),finish=beginPending(session);
  let failure;
  try{
    const next=await client.room('artwork',{body});
    if(sessionCurrent(session))receive(next);
  }catch(error){failure=error;throw error;}
  finally{finish(failure);}
},notify);
const board=new MapBoard($('map-canvas'),{
  onSelect:id=>selectToken(id),
  onMove:(id,x,y)=>{
    const token=view.scene.tokens.find(row=>row.id===id);if(!token)return null;
    const start={x:token.x,y:token.y,z:token.mobility?.z || 0};
    return command({type:'token.move',id,points:[start,{x,y,z:start.z}],expectedStart:start,expectedSpatialRevision:view.scene.spatialRevision,...(board.forceMovement && view.self.role==='dm'?{force:true}:{})});
  },
  onRouteMove:({id,points,expectedSpatialRevision,expectedStart})=>command({type:'token.move',id,points,expectedSpatialRevision,expectedStart,...(board.forceMovement && view?.self.role==='dm'?{force:true}:{})}),
  onWallCommand:action=>command(action),
  onFog:(cells,reveal)=>command({type:'fog.paint',cells,reveal}),
  onError:text=>notify(text,true),
  onContext:context=>showMapContext(context)
});
tokenTools=new TokenTools({
  getView:()=>view,getSelected:()=>selected,getServer:()=>client.api,command,selectToken,board,notify,
  onAdd:point=>showAddDialog(point)
});
// Capture the original server and credentials for the final idle/pagehide
// write. A switch of tables must never send a player's map to the next room.
if(board.visionLayer)board.visionLayer.explorationRequest=()=>{
  if(!client.ready || view?.self.role!=='player')return;
  const session=new GameClient({}),{api,id,key}=client;
  session.setServer(api);
  return body=>session.request(`/api/rooms/${id}/exploration`,{key,body,keepalive:!!body && (body.mask || body.runs || '').length<64000});
};
slates=new Slates({getView:()=>view,getScope:()=>({server:client.api,generation:client.generation}),command,tools:tokenTools,board,selectToken,notify,
  requestEntities:body=>client.room('entities',{body})});
window.addEventListener('pagehide',event=>{if(!event.persisted)slates.destroy();});
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('close',restoreDialogFocus);

async function checkServer() {
  const api=client.api,checking=++serverCheck;serverReady=false;lobbyControls();$('server-dot').className='status-dot';
  $('server-address').value=client.api;
  if(!client.api) {$('server-status').textContent='Start the local preview, or connect a game server.';$('connection-settings').open=true;return false;}
  try {
    const health=await client.request('/api/health');
    if(checking!==serverCheck || client.api!==api)return false;
    if(health.service!=='vara-tabletop')throw new Error('This address is not an ODnD tabletop server.');
    serverMode=health.mode;$('server-dot').className='status-dot ready';
    $('server-status').textContent=serverMode==='local'?'Local preview · games save on this computer':'Game server connected';
    serverReady=true;lobbyControls();return true;
  } catch(error) {if(checking===serverCheck && client.api===api){$('server-dot').className='status-dot offline';$('server-status').textContent=error.message;$('connection-settings').open=true;}return false;}
}
function receive(next,presence) {
  // Ignore an old HTTP response after leaving or switching to a different room.
  if(!client.id || next.id!==client.id)return;
  if(view && next.id===view.id && next.revision<view.revision)return;
  const context=JSON.stringify([client.api,next.id,next.self.id,next.self.role,client.generation]);
  if(view && next.revision===view.revision && (next===view || JSON.stringify(next)===JSON.stringify(view)) && appliedViewContext===context){
    if(presence){online=presence;renderPlayers();}
    if(next.scene.mapAsset!==loadedAsset)loadMap();
    return;
  }
  // Delta application shares untouched branches. A log-only revision
  // should leave the canvas, selection, forms and focus entirely alone.
  if(view && next.scene===view.scene && appliedViewContext===context && next.players===view.players &&
     next.mapBook===view.mapBook && next.artwork===view.artwork && next.name===view.name && next.self===view.self){
    const changed=next.log!==view.log;
    // Keep the accepted revision current even for a hidden GM edit.
    view=next;board.view=next;
    if(changed)renderLog();
    if(presence && presence!==online){online=presence;renderPlayers();}
    return;
  }
  const mapChanged=view && view.scene.mapAsset!==next.scene.mapAsset;
  view=next;if(presence)online=presence;
  if(mapChanged){
    tokenTools.hideMenu?.();slates?.adventure?.cancelPendingDialog();
    if($('add-dialog').open){resetAddSubmission();$('add-dialog').close();}
  }
  if(!next.scene.tokens.some(t=>t.id===selected))selected=next.scene.tokens.find(t=>t.ownerId===next.self.id)?.id || next.scene.tokens[0]?.id || null;
  if(next.scene.mapAsset!==loadedAsset)clearMap();
  board.setScope({server:client.api,room:next.id,actor:next.self.id,generation:client.generation});
  board.selected=selected;board.setView(next);
  $('session-title').textContent=next.name;$('session-role').textContent=next.self.role==='dm'?'DUNGEON MASTER':'PLAYER · '+next.self.name;
  $('view-label').textContent=next.scene.revealMap?(next.self.role==='dm'?'DM view':'Player view')+' · whole terrain revealed':next.self.role==='dm'?'DM view · concealed areas dimmed':'Player view';
  $('map-name').textContent=next.scene.name;
  $('map-dimensions').textContent=`${Math.ceil(next.scene.width/next.scene.gridSize)} × ${Math.ceil(next.scene.height/next.scene.gridSize)} squares`;
  $('token-count').textContent=next.scene.tokens.length;
  for(const el of document.querySelectorAll('[data-dm]'))el.hidden=next.self.role!=='dm';
  $('invite-open').hidden=next.self.role!=='dm';
  $('party-tip').textContent=next.self.role==='dm'?'Drag any token. Use the eye brushes to reveal or conceal areas.':'Drag your own tokens inside revealed areas. Your DM controls the scene.';
  $('board-hint').textContent=next.scene.revealMap?'Whole map revealed · creature sight and movement restrictions still apply':next.self.role==='dm'?'Select or drag a token':!next.scene.tokens.some(token=>token.ownerId===next.self.id && !token.hidden)?'Ask the GM to assign you a token to see the map.':!next.scene.vision?.observers.length && !next.scene.vision?.senses.length?'Your token has no current terrain vision. Check its conditions and senses.':next.scene.rememberTerrain!==false?'Drag your character to move · Dim areas are explored. Unseen areas stay black.':'Drag your character to move';
  if(document.activeElement!==$('grid-size'))$('grid-size').value=next.scene.gridSize;
  $('show-grid').checked=next.scene.showGrid;$('fog-enabled').checked=next.scene.fog.enabled;
  $('reveal-map').checked=next.scene.revealMap===true;
  $('remember-terrain').checked=next.scene.rememberTerrain!==false;
  renderTokens();renderPlayers();renderInspector();renderCombat();renderLog();loadMap();tokenTools.render();
  slates.render(connected);
  artwork.show(next);
  if(client.key)remember();
  appliedViewContext=context;
}
async function enter(next,key) {
  board.setScope(null);board.cancelKeyboardMoves?.(true);slates?.resetSession?.();
  slates?.adventure?.cancelPendingDialog();
  newLobbyIntent();resetAddSubmission();
  activePreview?.hide();activePreview=null;
  client.disconnect();clearMap();client.id=next.id;client.key=key;view=null;selected=null;
  board.templatePreview=null;board.measure=null;board.measureAnchor=null;board.templateAnchor=null;tokenTools.hideMenu();
  $('lobby').hidden=true;$('game').hidden=false;
  for(const id of ['session-heading','game-settings','mobile-tools','mobile-campaign'])$(id).hidden=false;
  receive(next);board.resize();
  history.replaceState(null,'',location.pathname+location.search+'#'+new URLSearchParams({room:next.id,server:client.api}));
  $('session-storage-note').textContent=serverMode==='local'?'Local preview: games are saved on this computer. Keep the preview server running while testing.':'Game state saves on the game server. Guest access is remembered in this browser.';
  client.connect(next.id,key);
}
async function command(action) {
  if(!client.ready){notify('Wait for the table to reconnect before making changes.',true);return null;}
  const session={id:client.id,key:client.key,api:client.api,generation:client.generation,actor:view?.self.id};
  const current=()=>client.id===session.id && client.key===session.key && client.api===session.api && client.generation===session.generation && view?.self.id===session.actor;
  const finish=beginPending(session);
  let failure;
  const expectedMapId=view?.mapBook?.activeId ?? view?.activeMapId;
  try {const next=await client.room('command',{body:{expectedMapId,...action,requestId:crypto.randomUUID()}});
    if(!current() || next.id!==session.id || next.self.id!==session.actor)return null;
    receive(next);return view;}
  catch(error) {failure=error;if(current())notify(error.message,true);return null;}
  finally {finish(failure);}
}
function avatar(token) {const el=element('span','token-avatar '+token.kind,token.name.slice(0,1).toUpperCase());el.style.backgroundColor=token.color;return el;}
function restoreDialogFocus() {
  if(!view || $('game').hidden)return;
  const active=document.activeElement;
  if(active && active!==document.body && active.isConnected && active.getClientRects().length)return;
  const parent=[...document.querySelectorAll('dialog[open]')].at(-1);
  const target=parent?.querySelector('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled])') || parent || board.canvas;
  target.focus({preventScroll:true});
}
function selectToken(id) {if(!view || id!==null && !view.scene.tokens.some(token=>token.id===id))return;selected=id;board.selected=id;board.draw();renderTokens();renderInspector();tokenTools.render();slates?.lightTools?.selectToken(id);slates?.show('data','token');}
function renderTokens() {
  for(const id of ['tokens-list','mobile-tokens']){
    const rows=view.scene.tokens.map(t=>{
      const row=element('button','token-row'+(t.id===selected?' selected':'')+(t.hidden?' token-hidden':''));row.type='button';row.dataset.tokenId=t.id;
      row.setAttribute('aria-pressed',String(t.id===selected));row.append(avatar(t));
      const text=element('span','token-info');text.append(element('strong','',t.name));
      const owner=view.players.find(p=>p.id===t.ownerId)?.name;
      text.append(element('small','',t.hidden?'Hidden from players':owner?'Controlled by '+owner:t.kind==='monster'?'Creature':'DM / unassigned'));
      if(t.canViewStats){text.append(element('span','token-hp-reading',t.hp+' / '+t.maxHp+' HP'));const bar=element('span','hp-mini'),fill=element('i');fill.style.width=100*t.hp/t.maxHp+'%';bar.append(fill);text.append(bar);}
      row.append(text);row.onclick=()=>selectToken(t.id);return row;
    });$(id).replaceChildren(...rows);
  }
}
function renderPlayers() {
  const all=[{id:'dm',name:'Dungeon master'},...view.players];
  $('online-count').textContent=online.length+' online';
  $('players-list').replaceChildren(...all.map(p=>{
    const row=element('div','player-row');row.append(element('i','status-dot'+(online.includes(p.id)?' ready':'')),element('span','',p.name),element('span','player-status',p.id===view.self.id?'You':online.includes(p.id)?'Here':'Away'));
    if(view.self.role==='dm' && p.id!=='dm'){
      const remove=element('button','remove-guest','×');remove.setAttribute('aria-label','Remove guest '+p.name);remove.title='Remove guest; keep their tokens';
      remove.onclick=()=>{if(confirm(`Remove ${p.name} from the guest list? Their tokens remain on the map for reassignment.`))command({type:'player.remove',id:p.id});};row.append(remove);
    }
    return row;
  }));
}
function renderInspector() {
  if(!view)return;
  const token=view.scene.tokens.find(t=>t.id===selected),dm=view.self.role==='dm';
  $('selected-name').textContent=token?.name || 'Choose a token';
  $('selected-position').textContent=token?`Column ${Math.floor(token.x/view.scene.gridSize)+1} · Row ${Math.floor(token.y/view.scene.gridSize)+1}`:'Select one on the map or in the list.';
  $('selected-avatar').textContent=token?.name.slice(0,1).toUpperCase() || 'V';$('selected-avatar').style.backgroundColor=token?.color || '#355d48';
  if(token)$('selected-position').textContent+=' · '+token.sizeCategory+' ('+token.size+' '+(token.size===1?'square':'squares')+')';
  $('token-form').hidden=!token || !(dm || token.ownerId===view.self.id);
  $('player-token-note').hidden=dm || !token;
  $('player-token-note').textContent=token?(token.ownerId===view.self.id?`Your token · ${token.hp ?? '?'} / ${token.maxHp ?? '?'} HP. Drag it on the map, or focus the map and use arrow keys.`:'This token is controlled by the DM or another player.'):'';
  if(!token)return;
  const focusInside=$('token-form').contains(document.activeElement);
  if(!focusInside || inspectorToken!==token.id){
    for(const [id,value] of [['token-name',token.name],['token-hp',token.hp],['token-max-hp',token.maxHp],['token-kind',token.kind],['token-color',token.color]])$(id).value=value;
    $('token-hidden').checked=token.hidden;
  }
  const signature=view.players.map(p=>p.id+':'+p.name).join('|');
  if($('token-owner').dataset.players!==signature){
    const old=$('token-owner').value;$('token-owner').replaceChildren(new Option('DM / unassigned',''),...view.players.map(p=>new Option(p.name,p.id)));
    $('token-owner').dataset.players=signature;if(focusInside)$('token-owner').value=old;
  }
  if(!focusInside || inspectorToken!==token.id)$('token-owner').value=token.ownerId || '';
  $('player-token-note').hidden=true;
  inspectorToken=token.id;$('token-fields').disabled=!connected || !(dm || token.ownerId===view.self.id);
}
const combatRows=new Map();
function renderCombat() {
  const combat=view.scene.combat;
  $('round-label').textContent=combat.active?'Round '+combat.round:'Exploring';
  $('start-combat').hidden=combat.active;$('next-turn').hidden=!combat.active;$('end-combat').hidden=!combat.active;
  const tokens=view.scene.tokens.filter(t=>!t.hidden),byId=new Map(tokens.map(t=>[t.id,t]));
  const entries=[...combat.order.map(id=>byId.get(id)).filter(Boolean),...tokens.filter(t=>!combat.order.includes(t.id))];
  const list=$('initiative-list'),ids=new Set(entries.map(t=>t.id));
  for(const [id,row] of combatRows)if(!ids.has(id)){row.node.remove();combatRows.delete(id);}
  list.querySelector('.empty-note')?.remove();
  entries.forEach((t,index)=>{
    let row=combatRows.get(t.id);
    if(!row){
      const node=element('div','initiative-token'),heading=element('div','initiative-heading'),name=element('span','initiative-name');
      const badge=element('span','initiative-current','Current'),score=element('strong','initiative-score');
      const controls=element('div','initiative-controls'),total=element('input'),bonus=element('input'),roll=element('button','button secondary','Roll d20');
      node.dataset.initiativeId=t.id;total.type=bonus.type='number';total.min=-999;total.max=999;bonus.min=-99;bonus.max=99;
      total.placeholder='—';total.step=bonus.step='1';
      for(const [title,input] of [['Total',total],['Bonus',bonus]]){const label=element('label','',title);label.append(input);controls.append(label);}
      roll.type='button';controls.append(roll);heading.append(avatar(t),name,score,badge);node.append(heading,controls);
      total.onchange=()=>{if(total.checkValidity())command({type:'combat.set',id:t.id,value:total.value===''?null:Number(total.value)});else total.reportValidity();};
      total.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();total.blur();}};
      bonus.oninput=()=>{bonus.dataset.custom='true';};
      roll.onclick=()=>{if(bonus.reportValidity())command({type:'combat.roll',id:t.id,modifier:Number(bonus.value)||0});};
      row={node,heading,name,badge,score,controls,total,bonus,roll};combatRows.set(t.id,row);
    }
    const editable=view.self.role==='dm' || t.ownerId===view.self.id;
    row.node.classList.toggle('active',combat.active && t.id===combat.activeId);row.name.textContent=t.name;
    const icon=row.heading.querySelector('.token-avatar');icon.className='token-avatar '+t.kind;icon.textContent=t.name.slice(0,1).toUpperCase();icon.style.backgroundColor=t.color;
    row.badge.hidden=!combat.active || t.id!==combat.activeId;row.controls.hidden=!editable;row.score.hidden=editable;
    row.score.textContent=t.initiative ?? '—';row.score.title=t.initiative===null?'Waiting for an initiative total':'Initiative total';
    row.total.setAttribute('aria-label','Initiative total for '+t.name);row.bonus.setAttribute('aria-label','Initiative bonus for '+t.name);
    row.roll.setAttribute('aria-label','Roll initiative for '+t.name);
    if(document.activeElement!==row.total)row.total.value=t.initiative ?? '';
    const defaultBonus=String(t.statblock?.initiativeBonus ?? 0);
    if(row.bonus.dataset.default!==defaultBonus){delete row.bonus.dataset.custom;row.bonus.dataset.default=defaultBonus;}
    if(!row.bonus.dataset.custom && document.activeElement!==row.bonus)row.bonus.value=defaultBonus;
    row.total.disabled=row.bonus.disabled=row.roll.disabled=!connected;
    if(list.children[index]!==row.node)list.insertBefore(row.node,list.children[index] || null);
  });
  if(!entries.length)list.append(element('p','empty-note','Add a token to prepare initiative.'));
}
function renderLog() {
  const signature=JSON.stringify(view.log.slice(-15));if($('game-log').dataset.last===signature)return;$('game-log').dataset.last=signature;
  $('game-log').replaceChildren(...view.log.slice(-15).reverse().map(entry=>{
    const el=element('div','log-entry');
    if(entry.kind==='roll'){const heading=element('div','roll-heading');heading.append(element('strong','',entry.name+' · '+entry.formula),element('span','roll-total',entry.total));el.append(heading,element('div','roll-detail','['+entry.rolls.join(', ')+']'+(entry.modifier?' '+(entry.modifier>0?'+':'')+entry.modifier:'')));}
    else if(entry.kind==='chat'){el.classList.add('chat-entry');el.append(element('strong','',entry.name),element('p','',entry.text));}
    else el.textContent=entry.text;
    if(entry.eventId){const open=element('button','text-button','Open event');open.type='button';open.dataset.eventId=entry.eventId;el.append(open);}return el;
  }));
}
function clearMap() {
  mapGeneration++;board.image=null;loadedAsset='';
  if(mapUrl)URL.revokeObjectURL(mapUrl);mapUrl=null;
}
async function loadMap() {
  const asset=view.scene.mapAsset;if(asset===loadedAsset)return;loadedAsset=asset;
  const generation=mapGeneration,current=()=>generation===mapGeneration && loadedAsset===asset;
  try {
    let url='watchtower.svg';
    if(asset!=='sample'){const response=await client.room('assets/'+asset,{raw:true});url=URL.createObjectURL(await response.blob());}
    if(!current()){if(url.startsWith('blob:'))URL.revokeObjectURL(url);return;}
    if(mapUrl)URL.revokeObjectURL(mapUrl);mapUrl=url.startsWith('blob:')?url:null;board.setImage(url);
  } catch(error) {if(current()){loadedAsset='';notify(error.message,true);}}
}
function gameLink(privateAccess=false) {
  const url=new URL(location.href);url.hash=new URLSearchParams({room:view.id,server:client.api,...(privateAccess?{key:client.key}:{})});return url.href;
}
async function copyLink(text,input) {
  try {await navigator.clipboard.writeText(text);notify('Link copied.');}
  catch {input.value=text;input.hidden=false;input.focus();input.select();notify('Select and copy the link from the field.');}
}
function savedTables() {
  newLobbyIntent();
  activePreview?.destroy();activePreview=null;
  const records=sessions();$('saved-section').hidden=!records.length;
  $('saved-games').replaceChildren(...records.map(record=>{
    const name=record.name || 'Saved table',row=element('div','saved-table-row');
    const button=element('button','saved-table'),text=element('span'),actions=element('div','saved-table-actions');
    button.type='button';text.append(element('strong','',name),element('small','',record.role==='dm'?'Dungeon master':'Player'));button.append(text);
    const preview=new SavedTablePreview(record,button,async()=>{
      const generation=newLobbyIntent();preview.open.disabled=true;
      try {
        const opening=new GameClient({});opening.setServer(record.server);
        const health=await opening.request('/api/health');
        if(health.service!=='vara-tabletop')throw new Error('This address is not an ODnD tabletop server.');
        const next=await opening.request(`/api/rooms/${record.id}/view`,{key:record.key});
        if(generation!==lobbyGeneration || !$('game').hidden)return;
        client.setServer(opening.api);serverMode=health.mode;await enter(next,record.key);
      }catch(error){if(generation===lobbyGeneration)lobbyError(error);}
      finally {preview.open.disabled=false;}
    });
    button.onclick=()=>{newLobbyIntent();const wasOpen=activePreview===preview;activePreview?.hide();activePreview=wasOpen?null:preview;if(!wasOpen)preview.show();};
    function forget() {
      const remaining=sessions().filter(saved=>!(saved.id===record.id && saved.server===record.server));
      if(!write(SESSION_KEY,remaining))throw new Error('This browser could not update your saved tables.');
      savedTables();($('saved-games').querySelector('.saved-table') || $('create-tab')).focus();
    }
    if(record.role==='dm') {
      const remove=element('button','text-button danger-text saved-table-delete','Delete table');remove.type='button';
      remove.setAttribute('aria-label',`Delete table: ${name}`);
      remove.onclick=async()=>{
        if(!confirm(`Delete “${name}” permanently? This deletes the table and its map, tokens, notes and log for everyone. Keep a backup if you need them.`))return;
        $('lobby-error').hidden=true;for(const control of row.querySelectorAll('button'))control.disabled=true;
        try {
          const deletion=new GameClient({});deletion.setServer(record.server);
          await deletion.request(`/api/rooms/${record.id}/campaign`,{key:record.key,method:'DELETE'});
          forget();notify('Table deleted.');
        } catch(error) {lobbyError(error);for(const control of row.querySelectorAll('button'))control.disabled=false;}
      };
      actions.append(remove);
    }
    const forgetButton=element('button','text-button saved-table-remove','Remove from list');forgetButton.type='button';
    forgetButton.setAttribute('aria-label',`Remove from list: ${name}`);
    forgetButton.onclick=()=>{
      const access=' Keep your private access link to return as the same '+(record.role==='dm'?'DM.':'player.');
      if(!confirm(`Remove “${name}” from this browser’s saved tables? The table stays on the server.${access}`))return;
      try {forget();} catch(error) {lobbyError(error);}
    };
    actions.append(forgetButton);row.append(button,preview.element,actions);return row;
  }));
}
async function lobbyAction(callback) {
  if(lobbyBusy!==null)return;
  const generation=newLobbyIntent(),current=()=>generation===lobbyGeneration && $('game').hidden;
  $('lobby-error').hidden=true;const name=$('nickname').value.trim();
  if(!name){$('nickname').reportValidity();return;}
  const opening=new GameClient({});opening.setServer(client.api);
  lobbyBusy=generation;lobbyControls();write('vara.tabletop.nickname',name);
  try {const result=await callback(name,opening,current,serverMode);
    if(result && current()){client.setServer(opening.api);serverMode=result.mode;await enter(result.view,result.key);}
  }catch(error){if(current())lobbyError(error);}
  finally {if(lobbyBusy===generation){lobbyBusy=null;lobbyControls();}}
}
$('create-tab').onclick=()=>{newLobbyIntent();setTab(false);};$('join-tab').onclick=()=>{newLobbyIntent();setTab(true);};
$('connect-server').onclick=async()=>{newLobbyIntent();try{client.setServer($('server-address').value);if(await checkServer())write('vara.tabletop.server',client.api);}catch(error){lobbyError(error);}};
$('create-form').onsubmit=event=>{event.preventDefault();lobbyAction(async(name,opening,current,mode)=>({...await opening.request('/api/rooms',{body:{name:$('new-game-name').value,ownerName:name}}),mode}));};
$('join-form').onsubmit=event=>{event.preventDefault();lobbyAction(async(name,opening,current,mode)=>{
  const link=invitation($('join-code').value);if(link.server && link.server!==opening.api){opening.setServer(link.server);const health=await opening.request('/api/health');if(!current())return;if(health.service!=='vara-tabletop')throw new Error('This address is not an ODnD tabletop server.');mode=health.mode;}
  const saved=sessions().find(s=>s.id===link.id && s.server===opening.api),key=link.key || saved?.key || randomKey();
  const next=link.key?await opening.request(`/api/rooms/${link.id}/view`,{key}):await opening.request(`/api/rooms/${link.id}/join`,{body:{key,name}});
  return {view:next,key,mode};
});};
$('token-form').onsubmit=async event=>{
  event.preventDefault();
  const fields={name:$('token-name').value,color:$('token-color').value};
  if(view.self.role==='dm')Object.assign(fields,{kind:$('token-kind').value,ownerId:$('token-owner').value || null,hidden:$('token-hidden').checked});
  await command({type:'token.update',id:selected,...fields});
};
$('delete-token').onclick=()=>tokenTools.removeToken(selected);
for(const id of ['add-token','mobile-add-token'])$(id).onclick=()=>showAddDialog();
$('new-token-form').onsubmit=async event=>{event.preventDefault();if(addingToken || !view)return;
  const operation={intent:addIntent};addingToken=operation;const submit=$('new-token-form').querySelector('[type="submit"]');submit.disabled=true;
  const id=crypto.randomUUID(),kind=$('new-token-kind').value,hp=Number($('new-token-hp').value),s=view.scene;
  const token={id,name:$('new-token-name').value,kind,maxHp:hp,hp,color:kind==='monster'?'#a35450':'#337c89',x:Math.min(325,s.width-25),y:Math.min(525,s.height-25)};
  if(tokenPlacement){token.x=Math.max(0,Math.min(s.width-1,(Math.floor(tokenPlacement.x/s.gridSize)+.5)*s.gridSize));token.y=Math.max(0,Math.min(s.height-1,(Math.floor(tokenPlacement.y/s.gridSize)+.5)*s.gridSize));}
  try{if(await command({type:'token.add',token}) && operation.intent===addIntent && $('add-dialog').open){$('add-dialog').close();selectToken(id);}}
  finally{if(addingToken===operation){addingToken=null;submit.disabled=false;}}
};
board.onToolChange=tool=>{
  board.measure=null;board.measureAnchor=null;board.templateAnchor=null;tokenTools.onTool(tool);
  for(const el of document.querySelectorAll('[data-tool]')){const active=el.dataset.tool===tool;el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active));}board.draw();
};
for(const button of document.querySelectorAll('[data-tool]'))button.onclick=()=>{board.tool=button.dataset.tool;};
$('brush-size').onchange=()=>board.brush=Number($('brush-size').value);
$('zoom-in').onclick=()=>board.zoom(1.25);$('zoom-out').onclick=()=>board.zoom(.8);$('zoom-fit').onclick=()=>board.fit();
$('apply-grid').onclick=()=>{
  const gridSize=Number($('grid-size').value);
  if(!$('grid-size').reportValidity())return;
  if(gridSize!==view.scene.gridSize && !confirm('Resize this grid? This resets painted fog and explored squares on this map for everyone.'))return;
  return command({type:'scene.grid',gridSize});
};
$('show-grid').onchange=()=>command({type:'scene.grid',showGrid:$('show-grid').checked});
$('fog-enabled').onchange=()=>command({type:'fog.set',enabled:$('fog-enabled').checked});
$('reveal-map').onchange=()=>command({type:'fog.reveal-map',enabled:$('reveal-map').checked});
$('remember-terrain').onchange=()=>command({type:'fog.remember-terrain',enabled:$('remember-terrain').checked});
$('clear-exploration').onclick=()=>{if(confirm('Reset explored terrain for everyone on this map? Current sight and manual fog stay unchanged.'))command({type:'fog.reset-exploration'});};
$('reveal-all').onclick=()=>command({type:'fog.all',reveal:true});$('conceal-all').onclick=()=>command({type:'fog.all',reveal:false});
$('start-combat').onclick=()=>command({type:'combat.start'});$('next-turn').onclick=()=>command({type:'combat.next'});$('end-combat').onclick=()=>command({type:'combat.end'});
$('dice-form').onsubmit=event=>{event.preventDefault();command({type:'dice.roll',formula:$('dice-formula').value});};
for(const button of document.querySelectorAll('[data-dice]'))button.onclick=()=>{ $('dice-formula').value=button.dataset.dice;command({type:'dice.roll',formula:button.dataset.dice});};
$('mobile-tools').onclick=()=>{document.body.classList.toggle('panels-open');document.body.classList.remove('campaign-open');$('mobile-tools').setAttribute('aria-expanded',String(document.body.classList.contains('panels-open')));};
$('drawer-close').onclick=()=>document.body.classList.remove('panels-open');
$('invite-open').onclick=()=>{$('invite-link').value=gameLink();$('invite-note').textContent=serverMode==='local'?'Local preview: use another browser window on this computer. Online invitations work after the game server is deployed.':'Players can reopen this invitation whenever your group meets.';$('invite-dialog').showModal();};
$('copy-invite').onclick=()=>copyLink(gameLink(),$('invite-link'));
$('game-settings').onclick=()=>{
  $('rename-game').value=view.name;$('player-access').hidden=view.self.role!=='player';
  $('settings-dialog').showModal();
};
function copyAccessLink(role,button){
  if(view?.self.role!==role)return;
  $('private-link')?.remove();
  const input=element('input');input.id='private-link';input.readOnly=true;input.hidden=true;
  input.setAttribute('aria-label',role==='dm'?'Private DM access link':'Private player access link');button.after(input);
  copyLink(gameLink(true),input);
}
$('copy-dm-link').onclick=()=>copyAccessLink('dm',$('copy-dm-link'));
$('copy-player-link').onclick=()=>{board.flushExploration?.();copyAccessLink('player',$('copy-player-link'));};
$('settings-dialog').addEventListener('close',()=>$('private-link')?.remove());
$('rename-form').onsubmit=async event=>{event.preventDefault();if(await command({type:'room.rename',name:$('rename-game').value}))notify('Game renamed.');};
$('leave-game').onclick=()=>{
  board.setScope(null);board.cancelKeyboardMoves?.(true);slates?.resetSession?.();
  slates?.adventure?.cancelPendingDialog();
  tokenTools.hideMenu();
  resetAddSubmission();
  client.disconnect();clearMap();client.id=null;client.key=null;view=null;selected=null;board.view=null;document.body.classList.remove('panels-open','campaign-open');
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  $('game').hidden=true;$('lobby').hidden=false;for(const id of ['session-heading','game-settings','invite-open','mobile-tools','mobile-campaign'])$(id).hidden=true;
  artwork.show(null);
  history.replaceState(null,'',location.pathname+location.search);setTab(false);$('lobby-error').hidden=true;savedTables();
  checkServer();
};
$('map-blank').onclick=()=>uploadMap(null,true,Number($('battlefield-size').value));
$('map-add').onchange=()=>uploadMap($('map-add'),true);
$('map-upload').onchange=()=>uploadMap($('map-upload'),false);
async function uploadMap(input,add,squares=0){
  const file=input?.files[0];if(!file && !squares)return;
  const expectedMapId=view?.mapBook?.activeId,asset=view?.scene.mapAsset;
  const session=currentSession(),intent=++mapIntent;
  const current=()=>sessionCurrent(session) && intent===mapIntent;
  const uploading=new GameClient({});uploading.setServer(session.api);const finish=beginPending(session);
  let submitted=false,failure;
  try {
    const canvas=document.createElement('canvas');
    if(squares){
      canvas.width=canvas.height=2000;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#80947b';ctx.fillRect(0,0,canvas.width,canvas.height);
    }else{
      if(file.size>25000000)throw new Error('Choose an image smaller than 25 MB.');
      const image=await createImageBitmap(file);
      if(!current() || view.scene.mapAsset!==asset){image.close();return;}
      const factor=Math.min(1,2048/Math.max(image.width,image.height));
      canvas.width=Math.round(image.width*factor);canvas.height=Math.round(image.height*factor);
      if(canvas.width<100 || canvas.height<100){image.close();throw new Error('Choose a map at least 100 pixels wide and tall.');}
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close();
    }
    let dataUrl;for(const quality of [.85,.65,.45]){dataUrl=canvas.toDataURL('image/webp',quality);if(dataUrl.length<1500000)break;}
    if(dataUrl.length>=1500000)throw new Error('This image is too large. Choose a smaller image.');
    if(!add && !confirm('Replace “'+view.scene.name+'”? This clears its walls, lights, traps, markers and exploration. Use Add map to keep it.'))return;
    const name=squares?'Battlefield '+squares+' × '+squares:add?file.name.replace(/\.[^.]+$/,'').slice(0,60):undefined;
    const body={dataUrl,width:canvas.width,height:canvas.height,add,name,expectedMapId};
    if(squares)body.gridSize=canvas.width/squares;
    submitted=true;
    const next=await uploading.request(`/api/rooms/${session.id}/map`,{key:session.key,body});
    if(current() && next.revision>=view.revision){receive(next);notify(squares?'Battlefield added. Zoom in to see the grid.':add?'Map added. Use Fill to trace a room.':'Map uploaded. Use the reveal brush to uncover areas.');}
  }catch(error){
    if(submitted)failure=error;
    if(current())notify(error.message,true);
  }finally{if(input && input.files[0]===file)input.value='';finish(failure);}
}
$('export-campaign').onclick=async()=>{
  const session=currentSession();
  try {
    const backup=await client.room('backup');if(!sessionCurrent(session))return;
    const url=URL.createObjectURL(new Blob([campaignBackupJSON(backup)],{type:'application/json'}));
    const a=element('a');a.href=url;a.download=(backup.name.replace(/[^\p{L}\p{N}-]+/gu,'_') || 'ODnD')+'-campaign.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);notify('Campaign backup download started.');
  }catch(error){if(sessionCurrent(session))notify(error.message,true);}
};
$('import-campaign').onchange=async()=>{
  const file=$('import-campaign').files[0];if(!file)return;
  const session=currentSession(),intent=++importIntent,current=()=>sessionCurrent(session) && intent===importIntent;
  try {
    const backup=await readCampaignBackup(file);if(!current())return;
    const total=backup.mapBook?.maps?.length || 1;
    if(!confirm('Restore “'+backup.name+'” ('+total+(total===1?' map':' maps')+')? This replaces every map and the campaign entity library. Older backups without a library restore an empty one. Reassign tokens after restoring. Private character sheets need separate backups.'))return;
    const next=await client.request(`/api/rooms/${session.id}/import`,{key:session.key,body:backup});
    if(current()){
      slates.compendium.invalidate();
      receive(next);
      if(slates.groups?.get('data')?.active==='compendium')slates.compendium.render(slates.connected);
      notify('Campaign restored. Reassign tokens to your current players.');
    }
  }catch(error){if(current())notify(error.message,true);}finally{if(intent===importIntent)$('import-campaign').value='';}
};
document.addEventListener('keydown',event=>{
  if(/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || document.querySelector('dialog[open]'))return;
  if(event.defaultPrevented)return;
  if(event.key==='Delete' && event.target===$('map-canvas') && view?.self.role==='dm' && board.tool==='select' && !board.wallTools?.mode){event.preventDefault();tokenTools.removeToken(selected);return;}
  if(event.ctrlKey || event.metaKey || event.altKey)return;
  if(event.key.toLowerCase()==='w' && view?.self.role==='dm'){$('map-wall-tool').click();return;}
  const tools={v:'select',h:'pan',m:'measure',r:'reveal',c:'conceal',a:'template',l:'lights'},tool=tools[event.key.toLowerCase()];
  const button=tool && document.querySelector(`[data-tool="${tool}"]`);if(view && button && !button.hidden)button.click();
});
window.addEventListener('online',()=>{if(view && !client.ready){board.cancelKeyboardMoves?.(true);slates?.resetSession?.({preserveDrafts:true});client.connect(view.id,client.key);}});
window.addEventListener('beforeunload',()=>client.disconnect());

async function start() {
  $('nickname').value=read('vara.tabletop.nickname','');savedTables();
  const generation=lobbyGeneration;
  let link;try{if(location.hash.includes('room='))link=invitation(location.href);}catch(error){lobbyError(error);}
  const sameOrigin=/^https?:$/.test(location.protocol)?location.origin:'';
  client.setServer(link?.server || globalThis.VARA_TABLETOP_CONFIG?.apiBase || read('vara.tabletop.server','') || sameOrigin);
  const ready=await checkServer();
  if(link && generation===lobbyGeneration && $('game').hidden){
    setTab(true);$('join-code').value=link.id;
    const saved=sessions().find(s=>s.id===link.id && s.server===client.api),key=link.key || saved?.key;
    if(key && ready){try{const next=await client.request(`/api/rooms/${link.id}/view`,{key});if(generation===lobbyGeneration && $('game').hidden)await enter(next,key);}catch(error){if(generation===lobbyGeneration)lobbyError(error);}}
  }
}
start().catch(lobbyError);
