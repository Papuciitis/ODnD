export const senseLabels=Object.freeze({
  darkvision:'Darkvision',darksight:'Darksight',truesight:'Truesight',lowlight:'Low-light vision',
  aurasight:'Aura vision',blindsight:'Blindsight',echosight:'Echosight',tremorsense:'Tremorsense',
  lifesight:'Lifesight',heatvision:'Heat vision',scent:'Scent',bloodsense:'Blood sense',
  movement:'Movement detection',woodsense:'Woodsense',websense:'Web sense',etherealsight:'Ethereal sight',
  mistsight:'Mist-sight','see-invisible':'See invisibility',
  electrolocation:'Electrolocation',undeadsense:'Dead-air sense',metalsense:'Metal detection',weakness:'Scent of weakness'
});
export const traitLabels=Object.freeze({
  aura:'Magical aura',living:'Living',warm:'Warm',scented:'Scented',blood:'Has blood',
  moving:'Moving',web:'On a connected web',vegetation:'On connected vegetation',
  underwater:'Underwater',mist:'Obscured by mist',undead:'Undead',metal:'Metal present',wounded:'Wounded'
});
export function targetTraits(token){
  const type=token.movementProfile?.traits?.creatureType || '';
  const living=!/\b(?:undead|construct)\b/i.test(type);
  return {aura:false,living,warm:living,scented:living,blood:living,moving:false,web:false,vegetation:false,
    underwater:token.mobility?.mode==='swim',mist:false,undead:/\bundead\b/i.test(type),metal:false,
    wounded:token.hp<token.maxHp,...token.senseTraits};
}
export const isTorch=source=>source.kind==='light' && source.sourceType==='inventory' && source.activation==='manual' &&
  source.binding?.entryId==='["items","light arms","Torch"]';
const senses=new Set(Object.keys(senseLabels));
const visual=new Set(['darkvision','darksight','truesight','blindsight','echosight']);
const reveals=row=>visual.has(row.kind) && !row.constraints?.imprecise;
const operations=new Set(['grant','extend','gain-or-extend']);
const sourceTypes=new Set(['inventory','spell','feature','condition']);
const capabilityKeys=['id','activationId','kind','range','operation','activation','sourceName','sourceType','binding','constraints','bands','revealsTerrain'];
const own=(value,key)=>Object.hasOwn(value,key);
function object(value,label){
  if(!value || Object.prototype.toString.call(value)!=='[object Object]')throw new TypeError(label+' must be an object.');
  return value;
}
function keys(value,allowed,label){
  object(value,label);
  if(Reflect.ownKeys(value).some(key=>!allowed.includes(key)))throw new TypeError(label+' contains an unknown field.');
}
function text(value,label,max=2048){
  if(typeof value!=='string' || !value.trim() || /[\u0000-\u001f]/.test(value))throw new TypeError(label+' must be a nonempty string without control characters.');
  if(value.length>max)throw new RangeError(label+' is too long.');
  return value;
}
function list(value,label,max){
  if(!Array.isArray(value))throw new TypeError(label+' must be an array.');
  if(value.length>max)throw new RangeError(label+' has too many entries.');
  return Array.from(value);
}
function feet(value){
  if(typeof value!=='number' || !Number.isFinite(value))throw new TypeError('Spatial range must be a finite number.');
  if(value<0 || value>999999)throw new RangeError('Spatial range must be from 0 to 999999 feet.');
  return value;
}
function range(value,unresolved=false){
  keys(value,['mode','feet'],'Spatial range');
  if(value.mode==='feet')return {mode:'feet',feet:feet(value.feet)};
  if(unresolved && ['unknown','unbounded'].includes(value.mode) && !own(value,'feet'))return {mode:value.mode};
  throw new TypeError('Spatial range needs a supported mode and its explicit feet.');
}
function constraints(value){
  keys(value,['hearing','grounded','imprecise','underwater'],'Spatial constraints');
  const result={};
  for(const key of ['hearing','grounded','imprecise','underwater'])if(own(value,key)){
    if(value[key]!==true)throw new TypeError('Spatial constraints must be explicitly true.');
    result[key]=true;
  }
  return result;
}
function bands(value,outer){
  let previous=-1;const seen=new Set();
  return list(value,'Light bands',16).map(row=>{
    keys(row,['key','range'],'Light band');
    const key=text(row.key,'Light band key',80),r=range(row.range);
    if(seen.has(key) || r.feet<=previous || outer.mode==='feet' && r.feet>outer.feet)throw new RangeError('Light bands need unique keys and increasing finite bounds within the light range.');
    seen.add(key);previous=r.feet;return {key,range:r};
  });
}
function capability(raw,{unresolved=false}={}){
  keys(raw,unresolved?[...capabilityKeys,'label','reason']:capabilityKeys,'Spatial capability');
  const kind=text(raw.kind,'Spatial kind',80);
  if(!unresolved && kind!=='light' && !senses.has(kind))throw new TypeError('Unsupported spatial sense.');
  if(!operations.has(raw.operation) || !['automatic','manual'].includes(raw.activation) || !sourceTypes.has(raw.sourceType))throw new TypeError('Spatial capability needs a supported operation, activation and source type.');
  if(own(raw,'revealsTerrain') && typeof raw.revealsTerrain!=='boolean')throw new TypeError('Terrain revelation must be boolean.');
  const result={id:text(raw.id,'Spatial record ID'),activationId:text(raw.activationId,'Spatial activation ID'),kind,range:range(raw.range,unresolved),operation:raw.operation,activation:raw.activation,sourceName:text(raw.sourceName,'Spatial source name',160),sourceType:raw.sourceType};
  if(own(raw,'binding')){
    keys(raw.binding,['id','entryId'],'Spatial inventory binding');
    result.binding={id:text(raw.binding.id,'Spatial binding ID'),entryId:text(raw.binding.entryId,'Spatial binding entry ID')};
  }
  if(own(raw,'constraints'))result.constraints=constraints(raw.constraints);
  if(own(raw,'bands')){
    if(kind!=='light')throw new TypeError('Only lights can have bands.');
    result.bands=bands(raw.bands,result.range);
  }
  result.revealsTerrain=!unresolved && reveals(result);
  return result;
}
const groupKey=row=>JSON.stringify([row.kind,row.constraints || {}]);
function combinedFeet(rows){
  const grants=rows.filter(row=>row.operation==='grant'),additions=rows.filter(row=>row.operation!=='grant');
  if(!grants.length && !rows.some(row=>row.operation==='gain-or-extend'))return null;
  return feet((grants.length?Math.max(...grants.map(row=>row.range.feet)):0)+additions.reduce((sum,row)=>sum+row.range.feet,0));
}
function automatic(raw){
  keys(raw,['kind','range','constraints','revealsTerrain','terms'],'Automatic spatial sense');
  if(!senses.has(raw.kind))throw new TypeError('Unsupported automatic spatial sense.');
  if(own(raw,'revealsTerrain') && typeof raw.revealsTerrain!=='boolean')throw new TypeError('Terrain revelation must be boolean.');
  const result={kind:raw.kind,range:range(raw.range),...(own(raw,'constraints')?{constraints:constraints(raw.constraints)}:{}),revealsTerrain:reveals(raw)};
  if(own(raw,'terms')){
    result.terms=list(raw.terms,'Automatic spatial terms',64).map(row=>{
      keys(row,['id','operation','range'],'Automatic spatial term');
      if(!operations.has(row.operation))throw new TypeError('Unsupported automatic spatial operation.');
      return {id:text(row.id,'Automatic spatial record ID'),operation:row.operation,range:range(row.range)};
    });
    if(!result.terms.length || combinedFeet(result.terms)!==result.range.feet)throw new RangeError('Automatic spatial terms must agree with the combined range and contain a base.');
  }else result.terms=[{id:JSON.stringify(['tabletop-implicit-grant',result.kind,result.constraints || {}]),operation:'grant',range:{...result.range}}];
  return result;
}
function note(raw){
  keys(raw,[...capabilityKeys,'label','reason'],'Unresolved spatial source');
  const detail=own(raw,'id')?capability(raw,{unresolved:true}):{};
  if(!own(raw,'id') && Object.keys(raw).some(key=>!['label','reason'].includes(key)))throw new TypeError('Typed unresolved sources need a complete record identity.');
  return {...detail,label:text(raw.label,'Unresolved spatial label',240),reason:text(raw.reason,'Unresolved spatial reason',80)};
}
function sizeCheck(profile){
  if(new TextEncoder().encode(JSON.stringify(profile)).byteLength>48*1024)throw new RangeError('Spatial profile exceeds 48 KiB.');
  return profile;
}

/** Strict private profile boundary. No activation decisions or source-gate inference. */
export function normalizeSpatialProfile(raw={}){
  keys(raw,['normalVision','automaticSenses','activatableSenses','lightSources','unresolved'],'Spatial profile');
  if(own(raw,'normalVision') && typeof raw.normalVision!=='boolean')throw new TypeError('Ordinary vision must be boolean.');
  const profile={normalVision:raw.normalVision ?? true,
    automaticSenses:list(raw.automaticSenses ?? (own(raw,'automaticSenses')?null:[]),'Automatic spatial senses',64).map(automatic),
    activatableSenses:list(raw.activatableSenses ?? (own(raw,'activatableSenses')?null:[]),'Activatable spatial senses',64).map(row=>{
      const result=capability(row);if(!senses.has(result.kind) || result.activation!=='manual')throw new TypeError('Activatable senses must be manual known senses.');return result;
    }),
    lightSources:list(raw.lightSources ?? (own(raw,'lightSources')?null:[]),'Spatial lights',64).map(row=>{
      const result=capability(row);if(result.kind!=='light')throw new TypeError('Spatial lights must have light kind.');return result;
    }),
    unresolved:list(raw.unresolved ?? (own(raw,'unresolved')?null:[]),'Unresolved spatial sources',48).map(note)};
  if(profile.automaticSenses.length+profile.activatableSenses.length+profile.lightSources.length>64)throw new RangeError('Spatial profile has more than 64 finite capabilities.');
  const ids=new Set(),groups=new Set();let terms=0;
  const record=id=>{if(ids.has(id))throw new TypeError('Duplicate spatial record identity.');ids.add(id);};
  for(const row of profile.automaticSenses){
    const key=groupKey(row);if(groups.has(key))throw new TypeError('Duplicate automatic spatial group.');groups.add(key);
    for(const term of row.terms || []){terms++;record(term.id);}
  }
  if(terms>64)throw new RangeError('Spatial profile has more than 64 automatic terms.');
  for(const row of [...profile.activatableSenses,...profile.lightSources,...profile.unresolved])if(row.id)record(row.id);
  return sizeCheck(profile);
}

function projectCapability(raw){
  return Object.fromEntries(capabilityKeys.filter(key=>own(raw,key)).map(key=>[key,raw[key]]));
}
/** Delegate all availability, equipped-item and selection gates to CharacterVision. */
export function characterSpatialProfile(character,derived,catalog=[],metadata={}){
  if(typeof globalThis.CharacterVision?.derive!=='function')throw new Error('Load CharacterVision before deriving a tabletop spatial profile.');
  const source=globalThis.CharacterVision.derive(character,derived,catalog,metadata);
  return normalizeSpatialProfile({normalVision:source.normalVision!==false,automaticSenses:source.automaticSenses.map(row=>({kind:row.kind,range:row.range,...(row.constraints?{constraints:row.constraints}:{}),terms:row.sources.map(term=>({id:term.id,operation:term.operation,range:term.range}))})),
    activatableSenses:source.activatableSenses.map(projectCapability),lightSources:source.lightSources.map(projectCapability),
    unresolved:source.unresolved.map(row=>({...projectCapability(row),label:String(row.sourceName || row.kind).slice(0,160),reason:row.reason}))});
}

function clauses(text){
  const parts=[];let start=0,depth=0;
  for(let i=0;i<text.length;i++){
    if(text[i]==='(')depth++;else if(text[i]===')')depth=Math.max(0,depth-1);
    else if(!depth && /[,;]/.test(text[i])){parts.push(text.slice(start,i).trim());start=i+1;}
  }
  parts.push(text.slice(start).trim());return parts.filter(Boolean);
}
// Some statblocks put the range in an explicitly named sense trait. Only
// read those traits' sensing clauses, never numbers in attacks or spell lists.
const senseTraits=new Map([
  ['Ethereal Sight',['etherealsight',/see into the Border Ethereal.*?within (\d+) ft/i]],
  ['Dead-Air Sense',['undeadsense',/location of undead within (\d+) ft/i]],
  ['Cloudvision',['mistsight',/^Within (\d+) ft.*sight ignores fog/i]],
  ['Pit Senses',['heatvision',/body heat within (\d+) ft/i]],
  ['Heat Vision',['heatvision',/heat-emitting creatures.*?within (\d+) ft/i]],
  ['Metal Detection',['metalsense',/metal within (\d+) feet/i,{imprecise:true}]],
  ['Ground Sense',['movement',/moving on the same ground within (\d+) ft/i,{grounded:true}]],
  ['Detect Magic',['aurasight',/^Senses magic within (\d+) ft/i]],
  ['Scent of Weakness',['weakness',/below its maximum HP within (\d+) ft/i]]
]);
export function monsterSpatialProfile(entry){
  const details=entry?.details || entry,raw=details?.senses===undefined?'':details.senses;
  if(typeof raw!=='string')throw new TypeError('Monster senses must be an explicit string.');
  if(raw.length>12000)throw new RangeError('Monster senses text is too long.');
  const names=/\b(darkvision|darksight|true[- ]?sight|blindsight|echosight|echolocation|electrolocation|tremorsense|lifesight|aura[- ]?(?:sight|vision)|heat vision|infravision|low[- ]light vision|blood (?:sense|scent)|scent|movement detection|woodsense|web sense|ethereal sight|mist[- ]?sight|sees invisible creatures within|perfect vision in darkness)\b/i;
  const parts=clauses(raw).flatMap(part=>part.split(/\s+and\s+(?!connected ground\b)/i));
  const result={normalVision:!parts.some(part=>/^blind\b|\bblind\s+beyond\b/i.test(part)),automaticSenses:[],activatableSenses:[],unresolved:[]},groups=new Map();
  const grant=(kind,value,c={})=>{
    if(!Number.isFinite(value) || value<0 || value>999999)return;
    const row={kind,range:{mode:'feet',feet:value},...(Object.keys(c).length?{constraints:c}:{})},key=groupKey(row);
    if(!groups.has(key) || groups.get(key).range.feet<value)groups.set(key,row);
  };
  for(const trait of Array.isArray(details?.traits)?details.traits:[]){
    const name=trait?.name,description=trait?.description;
    if(typeof description!=='string')continue;
    const spec=senseTraits.get(name),distance=spec?.[1].exec(description)?.[1];
    if(distance && +distance<=999999)grant(spec[0],+distance,spec[2]);
    if((name==='Web Sense' || name==='Web Sense and Walker') && /touching a web/i.test(description) && !/web sense/i.test(raw))parts.push('Web sense');
    if((name==='Shadow Sight' || name==="Death's Sight") && /magical darkness doesn't impede .*darkvision/i.test(description)){
      const feet=/\bdarkvision (\d+) ft/i.exec(raw)?.[1];if(feet)grant('darksight',+feet);
    }
    if(name==='Eagle Eye' && /dim light does not impose/i.test(description)){
      const miles=/sight to (\d+) mile/i.exec(raw)?.[1];if(miles)grant('lowlight',+miles*5280);
    }
    if(name==='Tremorsense' && /stationary.*root itself/i.test(description)){
      const feet=/sense creatures up to (\d+) ft/i.exec(description)?.[1],id='monster-rooted-tremorsense';
      if(feet)result.activatableSenses.push({id,activationId:id,kind:'tremorsense',range:{mode:'feet',feet:+feet},constraints:{grounded:true},
        operation:'grant',activation:'manual',sourceName:'Rooted tremorsense',sourceType:'feature'});
    }
  }
  const hasTraitSense=kind=>[...groups.values()].some(row=>row.kind===kind);
  for(const clause of parts){
    const match=names.exec(clause);
    const label=clause.slice(0,240);
    if(!match || /\b(?:no|not|without)\s*$/i.test(clause.slice(0,match.index))){
      if(/^(?:passive\s+perception\b|none$|blind$)/i.test(clause) || hasTraitSense('lowlight') && /^sight to \d+ mile/i.test(clause))continue;
      result.unresolved.push({label,reason:'unsupported-or-limited-sense'});
      continue;
    }
    const word=match[1].toLowerCase().replace(/[- ]/g,'');
    const kind=({auravision:'aurasight',echolocation:'echosight',infravision:'heatvision',lowlightvision:'lowlight',
      movementdetection:'movement',seesinvisiblecreatureswithin:'see-invisible',bloodscent:'bloodsense',perfectvisionindarkness:'darkvision'})[word] || word;
    const after=clause.slice(match.index+match[0].length),printed=/^\s*(Infinity|NaN|[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)\s*(ft|feet|miles?)\b/i.exec(after);
    const value=printed?Number(printed[1])*(/^mile/i.test(printed[2])?5280:1):NaN;
    const c={};
    if(kind==='echosight' || /requires?\s+hearing|hearing[- ]based|hearing only/i.test(clause))c.hearing=true;
    if(kind==='tremorsense' || /ground\s+contact|grounded/i.test(clause))c.grounded=true;
    if(kind==='scent' || /imprecise/i.test(clause))c.imprecise=true;
    if(kind==='electrolocation' || /underwater/i.test(clause))c.underwater=true;
    if(printed && Number.isFinite(value) && value>=0 && value<=999999){
      if(kind!=='bloodsense' || !hasTraitSense('weakness'))grant(kind,value,c);
    }else{
      const mode=/unlimited|unbounded|infinite/i.test(clause)?'unbounded':'unknown',id=JSON.stringify(['monster-senses',kind,clause]);
      result.unresolved.push({id,activationId:id,kind,range:{mode},operation:'grant',activation:'automatic',sourceName:'Monster senses',sourceType:'feature',...(Object.keys(c).length?{constraints:c}:{}),label,reason:printed?'invalid-range':mode+'-range'});
    }
  }
  result.automaticSenses=[...groups.values()];return normalizeSpatialProfile(result);
}

const resolvable=row=>row.id && (senses.has(row.kind) || row.kind==='light') && ['unknown','unbounded'].includes(row.range?.mode) && ['unknown-range','unbounded-range'].includes(row.reason);
function overrideMap(raw,profile){
  object(raw,'Spatial range overrides');
  const entries=Reflect.ownKeys(raw);
  if(entries.length>48)throw new RangeError('Spatial range overrides have more than 48 entries.');
  const eligible=new Set(profile.unresolved.filter(resolvable).map(row=>row.activationId)),result=[];
  for(const key of entries){
    text(key,'Spatial range override ID');const value=feet(raw[key]);
    if(eligible.has(key))result.push([key,value]);
  }
  return Object.fromEntries(result);
}
/** Old source/gate bindings disappear; malformed stale entries still fail validation. */
export function normalizeSpatialRangeOverrides(raw={},profile){
  return overrideMap(raw,normalizeSpatialProfile(profile));
}

function combine(rows){
  const groups=new Map(),seen=new Set();
  for(const row of rows){
    const key=groupKey(row);
    if(!groups.has(key))groups.set(key,{kind:row.kind,...(row.constraints?{constraints:row.constraints}:{}),terms:[]});
    const group=groups.get(key);
    for(const term of row.terms || [{id:row.id,operation:row.operation,range:row.range}]){
      if(seen.has(term.id))continue;
      seen.add(term.id);group.terms.push({id:term.id,operation:term.operation,range:{...term.range}});
    }
  }
  return [...groups.values()].flatMap(row=>{
    const value=combinedFeet(row.terms);
    return value===null?[]:[{kind:row.kind,range:{mode:'feet',feet:value},...(row.constraints?{constraints:{...row.constraints}}:{}),revealsTerrain:reveals(row),terms:row.terms}];
  });
}
function resolvedOperands(profile,overrides){
  const automatic=[...profile.automaticSenses],manual=[...profile.activatableSenses],lights=[...profile.lightSources],pending=[],unresolved=[];
  for(const row of profile.unresolved){
    let finite;
    if(resolvable(row) && own(overrides,row.activationId)){
      const {label,reason,...claim}=row;
      finite=capability({...claim,range:{mode:'feet',feet:overrides[row.activationId]}});
    }else if(row.reason==='extension-without-base' && senses.has(row.kind) && row.range.mode==='feet' && row.operation==='extend' && row.activation==='automatic')finite=row;
    if(!finite){unresolved.push(row);continue;}
    if(finite.kind==='light')lights.push(finite);
    else if(finite.activation==='manual')manual.push(finite);
    else {automatic.push(finite);pending.push({row,finite});}
  }
  return {automatic,manual,lights,pending,unresolved};
}
/** Resolve typed ranges, retaining source operands for subsequent manual composition. */
export function effectiveSpatialProfile(raw,rangeOverrides={}){
  const profile=normalizeSpatialProfile(raw),overrides=overrideMap(rangeOverrides,profile),parts=resolvedOperands(profile,overrides),automaticSenses=combine(parts.automatic),groups=new Set(automaticSenses.map(groupKey));
  for(const {row,finite} of parts.pending)if(!groups.has(groupKey(finite))){
    const {revealsTerrain,...claim}=finite;
    parts.unresolved.push({...claim,label:row.label,reason:'extension-without-base'});
  }
  return normalizeSpatialProfile({normalVision:profile.normalVision,automaticSenses,activatableSenses:parts.manual,lightSources:parts.lights,unresolved:parts.unresolved});
}
/** Only explicit manual selections join the existing automatic source arithmetic. */
export function activeSpatialSenses(raw,activeSpatialSources=[],rangeOverrides={}){
  const profile=normalizeSpatialProfile(raw),overrides=overrideMap(rangeOverrides,profile),selected=new Set(list(activeSpatialSources,'Active spatial sources',64).map(id=>text(id,'Active spatial source ID'))),parts=resolvedOperands(profile,overrides);
  return combine([...parts.automatic,...parts.manual.filter(row=>selected.has(row.activationId))]).map(({terms,...row})=>row);
}
