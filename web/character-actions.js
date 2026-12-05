"use strict";

// Source-owned resources and atomic paid-roll benefits. No rule names select behavior.
(() => {
  const clone=value=>JSON.parse(JSON.stringify(value));
  const snapshots=new WeakMap();
  const whole=(value,label,min=0)=>{
    if(!Number.isSafeInteger(value) || value<min || value>1000000)throw new Error(label+' must be a whole number from '+min+' to 1000000.');
    return value;
  };
  function characterSignature(character) {
    const snapshot=clone(character);delete snapshot.updatedAt;
    // Missing zero entries and reconciliation's explicit zero entries are equivalent.
    if(snapshot.build){
      const spent=snapshot.build.actions?.spent || {};
      snapshot.build.actions={spent:Object.fromEntries(Object.entries(spent).filter(([,value])=>value!==0).sort(([a],[b])=>a.localeCompare(b)))};
    }
    return JSON.stringify(snapshot);
  }
  const definitions=derived=>({resources:derived.featPlan?.resources || [],actions:derived.featPlan?.actions || []});
  const spentAt=(character,id)=>whole(character.build?.actions?.spent?.[id] ?? 0,'Spent action resource');
  function requireFresh(character,plan) {
    const saved=snapshots.get(plan);
    if(!saved || saved.character!==characterSignature(character) || saved.definitions!==JSON.stringify(definitions(saved.derived)))throw new Error('Character or action sources changed. Recalculate actions before adjusting this snapshot.');
    return saved;
  }
  function derive(character,derived={}) {
    const rows=definitions(derived),pools=[],actions=[],ids=new Set();
    if(character.build?.enabled) {
      for(const row of rows.resources){
        const id=row.id || row.source+':resource:'+row.key;
        if(ids.has(id))throw new Error('Duplicate active action resource.');ids.add(id);
        const max=whole(row.maximum ?? row.max,'Action resource maximum'),spent=spentAt(character,id);
        pools.push({...clone(row),id,max,maximum:max,spent,current:Math.max(0,max-spent)});
      }
      ids.clear();
      for(const row of rows.actions){
        const id=row.id || row.source+':action:'+row.key;
        if(ids.has(id))throw new Error('Duplicate active action.');ids.add(id);actions.push({...clone(row),id});
      }
    }
    const sourceSignature=characterSignature(character),plan={pools,actions,sourceSignature};
    snapshots.set(plan,{character:sourceSignature,definitions:JSON.stringify(rows),derived,pools:clone(pools),actions:clone(actions)});
    return plan;
  }
  function reconcile(character,plan) {
    const saved=requireFresh(character,plan),result=clone(character);
    if(!result.build || !saved.pools.length && !result.build.actions)return result;
    const ledger=result.build.actions ||= {spent:{}};ledger.spent ||= {};
    for(const [id,value] of Object.entries(ledger.spent))whole(value,'Spent action resource '+id);
    for(const pool of saved.pools)ledger.spent[pool.id] ??= 0;
    return result;
  }
  function preview(character,plan,actionId,options={}) {
    const saved=requireFresh(character,plan),action=saved.actions.find(row=>row.id===actionId);
    if(!action)throw new Error('That action is no longer active.');
    const outcome=globalThis.CharacterChecks.match(action.roll.match,options.context || {});
    if(outcome.state==='pending')throw new Error('Resolve the action context before using it: '+outcome.fields.join(', ')+'.');
    if(outcome.state!=='true')throw new Error('That action does not apply to this roll.');
    const costs=new Map();
    for(const cost of action.costs || []){
      const amount=whole(cost.amount,'Action cost',1),resource=cost.resource || {};let poolId,kind,label,current;
      if(resource.kind==='restDice'){
        poolId='restDice';kind='restDice';label='Rest dice';current=whole(character.restDice?.current ?? 0,'Available rest dice');
      }else if(resource.kind==='declared'){
        poolId=action.source+':resource:'+resource.key;
        const pool=saved.pools.find(row=>row.id===poolId && row.source===action.source);
        if(!pool)throw new Error('That action resource is no longer active.');
        kind='declared';label=pool.label || pool.key;current=Math.max(0,pool.maximum-spentAt(character,poolId));
      }else throw new Error('Unsupported action cost resource.');
      const existing=costs.get(poolId);costs.set(poolId,{poolId,kind,label,current,amount:whole(amount+(existing?.amount || 0),'Total action cost',1)});
    }
    for(const cost of costs.values())if(cost.amount>cost.current)throw new Error('Not enough available '+cost.label+'.');
    const benefit={...clone(action.roll),source:action.source,sourceName:action.sourceName || action.label,label:action.label};
    return {action:clone(action),costs:[...costs.values()],benefit};
  }
  function execute(character,plan,actionId,options={}) {
    const quote=preview(character,plan,actionId,options);let result=reconcile(character,plan);
    for(const cost of quote.costs){
      if(cost.kind==='restDice')result=globalThis.CharacterState.resourceDelta(result,'restDice',-cost.amount);
      else result.build.actions.spent[cost.poolId]=spentAt(result,cost.poolId)+cost.amount;
    }
    return {character:result,receipt:{actionId,label:quote.action.label,source:quote.action.source,costs:clone(quote.costs)},benefit:quote.benefit};
  }
  function change(character,plan,poolId,delta) {
    if(!Number.isSafeInteger(delta) || Math.abs(delta)>1000000)throw new Error('Action resource changes must be whole integers.');
    const saved=requireFresh(character,plan),pool=saved.pools.find(row=>row.id===poolId);
    if(!pool)throw new Error('That action resource is no longer active.');
    const current=Math.max(0,pool.maximum-spentAt(character,poolId));
    if(delta<0 && -delta>current)throw new Error('Not enough available '+(pool.label || pool.key)+'.');
    const result=reconcile(character,plan);
    result.build.actions.spent[poolId]=Math.max(0,spentAt(character,poolId)-(delta>0?Math.min(delta,pool.maximum-current):delta));
    return result;
  }
  function rest(character,plan,kind) {
    if(!['short','long'].includes(kind))throw new Error('Choose a short or long rest.');
    const saved=requireFresh(character,plan),result=reconcile(character,plan);
    for(const pool of saved.pools)if((pool.restoreOn || []).includes(kind))result.build.actions.spent[pool.id]=0;
    return result;
  }
  globalThis.CharacterActions=Object.freeze({derive,reconcile,preview,execute,change,rest});
})();
