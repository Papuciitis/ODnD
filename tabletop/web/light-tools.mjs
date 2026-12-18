import {effectiveSpatialProfile,normalizeSpatialRangeOverrides,isTorch} from './spatial-sources.mjs';

const copy=value=>structuredClone(value);
const list=value=>Array.isArray(value)?value:[];
const identifier=value=>typeof value==='string' && value.length>0;
const validRange=value=>Number.isFinite(value) && value>0 && value<=999999;
const rangeCopy=range=>range?.mode==='feet' && Number.isFinite(range.feet) && range.feet>=0 && range.feet<=999999?{mode:'feet',feet:range.feet}:null;
const validRevision=value=>Number.isSafeInteger(value) && value>=0;

function capabilityCopy(capability,active,canToggle){
  const range=rangeCopy(capability?.range);
  if(!range || !identifier(capability?.activationId) || !identifier(capability?.kind))return null;
  const bands=list(capability.bands).flatMap(band=>{
    const range=rangeCopy(band?.range);
    return identifier(band?.key) && range?[{key:band.key,range}]:[];
  });
  return {activationId:capability.activationId,label:identifier(capability.sourceName)?capability.sourceName:capability.kind,
    kind:capability.kind,range,active,canToggle,...(isTorch(capability)?{torch:true}:{}),...(bands.length?{bands}:{})};
}
function tokenCopy(token){
  const editable=token?.canEditStats===true,profile=token?.spatialProfile,active=new Set(list(token?.activeSpatialSources));
  const automaticSenses=[],capabilities=[],unresolved=[];
  if(editable && validRevision(token.spatialProfileRevision)){
    let effective;
    try{effective=effectiveSpatialProfile(profile,token.spatialRangeOverrides || {});}catch{effective={};}
    for(const row of list(profile?.unresolved)){
      let canSetRange=false;
      try{canSetRange=identifier(row.activationId) && Object.hasOwn(normalizeSpatialRangeOverrides({[row.activationId]:0},profile),row.activationId);}catch{}
      unresolved.push({...(identifier(row.activationId)?{activationId:row.activationId}:{}),label:row.label,reason:row.reason,
        ...(identifier(row.kind)?{kind:row.kind}:{}),canSetRange,currentRange:canSetRange?token.spatialRangeOverrides?.[row.activationId] ?? null:null});
    }
    for(const sense of list(effective.automaticSenses)){
      const range=rangeCopy(sense?.range);
      if(range && identifier(sense?.kind))automaticSenses.push({kind:sense.kind,label:sense.kind,range});
    }
    for(const source of list(effective.activatableSenses)){
      if(source?.activation!=='manual')continue;
      const capability=capabilityCopy(source,active.has(source.activationId),true);if(capability)capabilities.push(capability);
    }
    for(const source of list(effective.lightSources)){
      if(source?.kind!=='light' || !['manual','automatic'].includes(source.activation))continue;
      const manual=source.activation==='manual',capability=capabilityCopy(source,!manual || active.has(source.activationId),manual);
      if(capability)capabilities.push(capability);
    }
  }
  return {id:token.id,name:token.name,editable,revision:token.spatialProfileRevision,automaticSenses,capabilities,unresolved,
    authority:JSON.stringify([token.ownerId,editable,token.spatialProfileRevision,editable?profile:null,editable?token.spatialRangeOverrides:null,editable?[...active].sort():[]])};
}

/** Copied light controls only. Authoritative view updates and notifications belong to the caller. */
export class LightTools {
  constructor({command,onChange=()=>{}}){
    this.command=command;this.onChange=onChange;this.connected=false;this.pending=null;this.destroyed=false;
    this.epoch=0;this.context=null;this.map=null;this.current=false;this.gm=false;this.tokens=[];this.selectedId=null;
    this.ambient=null;this.lights=[];this.width=0;this.height=0;this.lastEmission=null;
  }
  selectionKey(){const token=this.tokens.find(token=>token.id===this.selectedId);return JSON.stringify([this.selectedId,token?.authority]);}
  setView(view,scope){
    if(this.destroyed)return;
    const scene=view?.scene,context=JSON.stringify([scope?.server,scope?.generation,view?.id,view?.self?.id,view?.self?.role]);
    const map=JSON.stringify([scene?.mapAsset,scene?.width,scene?.height,scene?.gridSize,scene?.distancePerSquare,scene?.distanceUnit,scene?.spatialRevision]);
    const previousSelection=this.selectionKey(),contextChanged=context!==this.context;
    this.current=!!scene && !!view?.self;this.gm=this.current && view.self.role==='dm';
    this.tokens=list(scene?.tokens).filter(token=>identifier(token?.id)).map(tokenCopy);
    if(contextChanged || !this.tokens.some(token=>token.id===this.selectedId))this.selectedId=null;
    if(contextChanged || map!==this.map || previousSelection!==this.selectionKey()){this.epoch++;this.pending=null;}
    this.context=context;this.map=map;this.width=scene?.width;this.height=scene?.height;
    this.ambient=['daylight','darkness','dim','magical'].includes(scene?.ambient)?scene.ambient:null;
    this.lights=list(scene?.lights).filter(light=>identifier(light?.id)).map(light=>({id:light.id,x:light.x,y:light.y,range:light.range}));
    this.emit();
  }
  setConnected(connected){
    if(this.destroyed)return;
    const next=connected===true;if(next!==this.connected){this.connected=next;this.epoch++;this.pending=null;this.emit();}
  }
  selectToken(id){
    if(this.destroyed)return;
    const next=this.tokens.some(token=>token.id===id)?id:null;
    if(next!==this.selectedId){this.selectedId=next;this.epoch++;this.pending=null;this.emit();}
  }
  getState(){
    const token=!this.destroyed && this.tokens.find(token=>token.id===this.selectedId && token.editable);
    return copy({connected:!this.destroyed && this.connected,pending:!this.destroyed && !!this.pending,canManageScene:!this.destroyed && this.current && this.gm,
      ambient:this.ambient,lights:this.lights,selectedToken:token?{id:token.id,name:token.name}:null,
      automaticSenses:token?.automaticSenses || [],capabilities:token?.capabilities || [],unresolved:token?.unresolved || []});
  }
  emit(){
    if(this.destroyed)return;
    const state=this.getState(),signature=JSON.stringify(state);
    if(signature!==this.lastEmission){this.lastEmission=signature;this.onChange(state);}
  }
  requireConnected(){if(!this.connected || !this.current)throw new Error('Connect to a table before changing lights or senses.');}
  requireGM(){this.requireConnected();if(!this.gm)throw new Error('Only the GM can change scene lights.');}
  fields(input,partial){
    if(!input || typeof input!=='object' || Array.isArray(input) || ![Object.prototype,null].includes(Object.getPrototypeOf(input)))throw new TypeError('Provide light coordinates and range.');
    const keys=Reflect.ownKeys(input);
    if(!keys.length || keys.some(key=>!['x','y','range'].includes(key)) || !partial && ['x','y','range'].some(key=>!keys.includes(key)))throw new TypeError('Use only explicit x, y and range fields.');
    for(const key of keys){
      const value=input[key];
      if(key==='range'?!validRange(value):!Number.isFinite(value) || !Number.isFinite(key==='x'?this.width:this.height) || value<0 || value>(key==='x'?this.width:this.height)-1)throw new RangeError('Use in-map coordinates and a positive range in feet up to 999999.');
    }
    return Object.fromEntries(keys.map(key=>[key,input[key]]));
  }
  light(id){if(!this.lights.some(light=>light.id===id))throw new Error('Choose a current scene light.');}
  async activate(activationId,active){
    if(this.destroyed || this.pending)return null;
    this.requireConnected();
    const token=this.tokens.find(token=>token.id===this.selectedId && token.editable);
    if(!token || !validRevision(token.revision))throw new Error('Choose a token you can edit with a current spatial profile.');
    if(typeof active!=='boolean')throw new TypeError('Activation must be true or false.');
    if(!token.capabilities.some(capability=>capability.activationId===activationId && capability.canToggle))throw new Error('Choose a current manual light or sense.');
    return this.submit({type:'spatial.activate',id:token.id,activationId,active,expectedSpatialProfileRevision:token.revision});
  }
  async setRange(activationId,range){
    if(this.destroyed || this.pending)return null;
    this.requireConnected();
    const token=this.tokens.find(token=>token.id===this.selectedId && token.editable);
    if(!token || !validRevision(token.revision) || !token.unresolved.some(row=>row.activationId===activationId && row.canSetRange))throw new Error('Choose a current editable source with an unknown range.');
    if(range!==null && (!Number.isFinite(range) || range<0 || range>999999))throw new RangeError('Enter an explicit range from 0 to 999999 feet, or clear it.');
    return this.submit({type:'spatial.range',id:token.id,activationId,range,expectedSpatialProfileRevision:token.revision});
  }
  async addLight(input){
    if(this.destroyed || this.pending)return null;this.requireGM();
    return this.submit({type:'light.add',...this.fields(input,false)});
  }
  async updateLight(id,input){
    if(this.destroyed || this.pending)return null;this.requireGM();this.light(id);
    return this.submit({type:'light.update',id,...this.fields(input,true)});
  }
  async deleteLight(id){
    if(this.destroyed || this.pending)return null;this.requireGM();this.light(id);
    return this.submit({type:'light.delete',id});
  }
  async setAmbient(ambient){
    if(this.destroyed || this.pending)return null;this.requireGM();
    if(!['daylight','darkness','dim','magical'].includes(ambient))throw new TypeError('Choose a listed ambient light.');
    return this.submit({type:'scene.ambient',ambient});
  }
  async submit(command){
    const request={epoch:this.epoch};this.pending=request;this.emit();
    try{
      const result=await this.command(copy(command));return !this.destroyed && request.epoch===this.epoch?result:null;
    }catch(error){if(!this.destroyed && request.epoch===this.epoch)throw error;return null;}
    finally{if(this.pending===request){this.pending=null;this.emit();}}
  }
  destroy(){
    if(this.destroyed)return;
    this.epoch++;this.pending=null;this.connected=false;this.current=false;this.gm=false;this.tokens=[];this.selectedId=null;this.ambient=null;this.lights=[];
    this.destroyed=true;this.onChange(this.getState());
  }
}
