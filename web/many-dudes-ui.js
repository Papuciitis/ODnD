"use strict";

(() => {
  const clone=value=>JSON.parse(JSON.stringify(value));
  const recipe=entry=>entry?.details?.builder_recipe;
  const identity=entry=>entry?.details?.id||entry?._monsterEditorKey;
  function fingerprint(entry){
    const normalize=value=>Array.isArray(value)?value.map(normalize):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(key=>[key,normalize(value[key])])):value;
    const details=Object.fromEntries(Object.entries(entry.details).filter(([key])=>!["id","builder_recipe"].includes(key)));
    const value=JSON.stringify(normalize({name:entry.name,group:entry.group,details}));
    let hash=2166136261;for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16);
  }
  const route=entry=>"#"+new URLSearchParams({section:"monsters",entry:entry.name,...(entry.entryId?{entryId:entry.entryId}:{})});
  function mount(entry,helpers) {
    const {el}=helpers,def=entry.details.builder,storageKey="vara.many-dudes."+def.id+".v1";
    const host=el("section","many-dudes-builder"),intro=el("div","many-dudes-intro");
    intro.append(el("p","eyebrow","Many Dudes · Prototype"),el("p","",entry.details.description));
    const ruleLink=el("a","text-link","Read dwarf ancestry");ruleLink.href="#"+new URLSearchParams({section:"races",entry:def.race});intro.append(ruleLink);
    host.append(intro);
    const status=el("p","many-dudes-status","Loading dwarf rules and equipment…");status.setAttribute("role","status");host.append(status);
    let catalog,selection,result,original,loadMessage="",manualConflict=false,draftStorageError="";
    const controls=el("div","many-dudes-controls"),preview=el("section","many-dudes-preview"),layout=el("div","many-dudes-layout");
    preview.setAttribute("aria-label","Live creature sheet");layout.append(controls,preview);host.append(layout);
    const savedHost=el("section","many-dudes-saved");host.append(savedHost);
    const button=(title,action,kind="")=>{const b=el("button",kind,title);b.type="button";b.addEventListener("click",action);return b;};
    function remember(){
      try{globalThis.localStorage.setItem(storageKey,JSON.stringify({selection,originalId:identity(original)}));draftStorageError="";}
      catch(_){draftStorageError="Draft could not be stored in this browser. Export creature YAML before closing the page.";status.textContent=draftStorageError;}
    }
    function textList(values,className="") {const ul=el("ul",className);for(const value of values)ul.append(el("li","",value));return ul;}
    function disclosure(title,...content){const d=el("details","many-dudes-explanation");d.append(el("summary","",title),...content);return d;}
    const nameLabel=el("label","many-dudes-field"),name=el("input");name.id="dude-name";name.maxLength=300;nameLabel.append(el("span","","Creature name"),name);
    const fields=el("div","many-dudes-fields"),actions=el("div","many-dudes-actions"),estimateHost=el("section","many-dudes-estimate");
    estimateHost.setAttribute("aria-label","Approximate challenge rating");
    const saveButton=button("Save creature",()=>save(false),"monster-primary");saveButton.setAttribute("data-action","save-dude");
    const copyButton=button("Save as new creature",()=>save(true));copyButton.setAttribute("data-action","save-copy-dude");
    const exportButton=button("Export creature YAML",()=>{
      try{
        const value=clone(result.entry);if(original)value.details.id=original.details.id;
        const yaml=globalThis.MonsterEditor.stringifyYaml({section:"monsters",entries:[{name:value.name,group:value.group,...value.details}]});
        const blob=new Blob([yaml],{type:"text/yaml;charset=utf-8"}),url=URL.createObjectURL(blob),a=el("a");
        a.href=url;a.download=(value.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"dwarf")+".yaml";
        a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        status.textContent="Exported this resolved creature. Import its YAML through Monster manual → Tools in the destination browser or tabletop compendium.";
      }catch(error){status.textContent=error.message;}
    });exportButton.setAttribute("data-action","export-dude");
    actions.append(saveButton,copyButton,exportButton);
    name.addEventListener("input",()=>{selection.name=name.value;update(false);});
    function field(title,id,rows,value,changed) {
      const label=el("label","many-dudes-field"),select=el("select");select.id=id;
      for(const row of rows){const o=el("option","",row.name);o.value=row.id;select.append(o);}select.value=value;
      select.addEventListener("change",()=>changed(select.value));label.append(el("span","",title),select);return label;
    }
    function appendSource(host,row){
      if(!row.source)return;
      const source=el(/^https?:\/\//i.test(row.url)?"a":"span","text-link",row.source);
      if(source.localName==="a"){source.href=row.url;source.target="_blank";source.rel="noopener noreferrer";}
      host.append(source);
    }
    function redrawFields(choices) {
      const activeId=document.activeElement?.id;fields.replaceChildren();
      for(const [key,title,rows]of[["tier","Tier",choices.tiers],["role","Archetype",choices.roles],["weapon","Weapon",choices.weapons],["armor","Armor",choices.armors],["shield","Shield",choices.shields]]){
        fields.append(field(title,"dude-"+key,rows,selection[key],value=>{
          if(key==="role"&&value!==selection.role){delete selection.magic;delete selection.features;}
          selection[key]=value;update(true);
        }));
      }
      const tier=choices.tiers.find(row=>row.id===selection.tier),role=choices.roles.find(row=>row.id===selection.role);
      fields.append(el("p","many-dudes-hint",tier.description+" "+role.description));
      if(choices.magicLimit>0){
        const magic=el("fieldset","many-dudes-choice-group many-dudes-magic");
        magic.append(el("legend","","Magic choices · "+selection.magic.length+" / "+choices.magicLimit));
        magic.append(el("p","many-dudes-hint","Choose the effects this creature knows. Each leveled effect spends one shared slot of exactly its listed level; unselected effects and other spell modes are unavailable."));
        const slots=Object.entries(choices.baseline.spellSlots||{}).sort(([a],[b])=>Number(a)-Number(b)),remaining=result.breakdown.magic?.slotsRemaining;
        magic.append(el("p","many-dudes-hint many-dudes-slots",slots.length
          ?"Shared spell slots: "+slots.map(([level,count])=>"Level "+level+": "+count+" slot"+(Number(count)===1?"":"s")+(remaining&&remaining[level]!==undefined?" ("+remaining[level]+" left after the comparison)":"")).join(" · ")+"."
          :"This archetype has no spell slots; its powers use their listed source limits."));
        for(const row of choices.magic){
          const label=el("label","many-dudes-check"),input=el("input");input.type="checkbox";input.id="dude-magic-"+row.id;input.checked=selection.magic.includes(row.id);
          input.disabled=!input.checked&&selection.magic.length>=choices.magicLimit;
          input.addEventListener("change",()=>{selection.magic=input.checked?[...selection.magic,row.id]:selection.magic.filter(id=>id!==row.id);update(true);});
          const action=({action:"Action",reaction:"Reaction",bonus:"Bonus action","full-round":"Full-round action"})[row.action]||row.action;
          const cost=Number(row.level)>0?"one shared level "+row.level+" slot":"no spell slot";
          const text=el("span");text.append(el("strong","",row.name),el("span","many-dudes-hint",action+" · "+cost+" · "+(row.spell?"Spell: "+row.spell:"Archetype power")),el("span","many-dudes-hint",row.description));
          appendSource(text,row);
          label.append(input,text);magic.append(label);
        }
        fields.append(magic);
        const selected=choices.magic.filter(row=>selection.magic.includes(row.id));
        if(selected.some(row=>row.kind==="heal"))fields.append(field("Comparison action plan","dude-routine",[
          {id:"offense",name:"Offense — use actions for damage"},
          {id:"recovery",name:"Recovery — use the first action to heal"}
        ],selection.routine,value=>{selection.routine=value;update(true);}));
        if(selected.some(row=>row.area))fields.append(field("Enemy targets in each damage area","dude-area-targets",Array.from({length:6},(_,i)=>({id:String(i+1),name:String(i+1)})),String(selection.areaTargets),value=>{selection.areaTargets=Number(value);update(true);}));
        if(selected.some(row=>row.kind==="ward"&&row.action==="reaction"&&row.spell==="Shield")){
          const label=el("label","many-dudes-check"),input=el("input");input.type="checkbox";input.id="dude-use-shield";input.checked=selection.useShield;
          input.addEventListener("change",()=>{selection.useShield=input.checked;update(true);});
          label.append(input,el("span","","Reserve one Shield reaction and its shared slot in the comparison"));fields.append(label);
        }
      }
      const boosts=el("fieldset","many-dudes-choice-group");boosts.append(el("legend","","Ability boosts · "+selection.abilityBoosts.filter(Boolean).length+" / "+choices.boostSlots+" slots"));
      boosts.append(el("p","many-dudes-hint","Each slot adds +"+choices.boostAmount+" to one score, up to "+choices.boostMaximum+". Slots may be left unspent; repeated picks stack up to the cap."));
      selection.abilityBoosts.forEach((value,i)=>boosts.append(field("Boost "+(i+1),"dude-boost-"+i,[{id:"",name:"Unspent"},...choices.boostCodes.map(code=>({id:code,name:code.toUpperCase()+" +"+choices.boostAmount}))],value,next=>{selection.abilityBoosts[i]=next;update(true);})));
      boosts.append(el("p","many-dudes-hint",choices.boostCodes.map(code=>code.toUpperCase()+" "+result.entry.details.abilities[code]).join(" · ")));fields.append(boosts);
      const ancestry=el("fieldset","many-dudes-choice-group");ancestry.append(el("legend","","Two dwarf traits"));
      selection.ancestry.forEach((value,i)=>ancestry.append(field("Trait "+(i+1),"dude-ancestry-"+i,choices.ancestry.filter(row=>row.id===value||!selection.ancestry.includes(row.id)),value,next=>{selection.ancestry[i]=next;update(true);})));
      fields.append(ancestry);
      const signatures=el("fieldset","many-dudes-choice-group");signatures.append(el("legend","","Signatures · up to "+choices.featureLimit));
      if(!choices.features.length)signatures.append(el("p","many-dudes-hint","No signatures are available for this archetype, tier and weapon."));
      for(const row of choices.features){
        const label=el("label","many-dudes-check"),input=el("input");input.type="checkbox";input.id="dude-feature-"+row.id;input.checked=selection.features.includes(row.id);
        input.disabled=!input.checked&&selection.features.length>=choices.featureLimit;
        input.addEventListener("change",()=>{selection.features=input.checked?[...selection.features,row.id]:selection.features.filter(id=>id!==row.id);update(true);});
        const text=el("span");text.append(el("strong","",row.name),el("span","many-dudes-hint",row.description));appendSource(text,row);label.append(input,text);signatures.append(label);
      }
      fields.append(signatures);
      const restLabel=el("label","many-dudes-check"),rest=el("input");rest.type="checkbox";rest.id="dude-rested";rest.checked=selection.rested;
      rest.addEventListener("change",()=>{selection.rested=rest.checked;update(true);});restLabel.append(rest,el("span","","Rest dice available (for Dwarven sturdiness)"));fields.append(restLabel);
      if(activeId)document.getElementById(activeId)?.focus();
    }
    function update(redraw) {
      try{
        const resolved=globalThis.ManyDudes.resolve(def,selection,catalog),estimate=globalThis.CreatureCR.estimate(resolved.facts);
        result={...resolved,estimate};selection=clone(resolved.selection);
        result.entry.details.cr=estimate.rating??"unrated";
        result.entry.details.cr_estimate="Prototype estimate "+(estimate.rating===null?"unavailable":"CR "+estimate.rating+" (range "+estimate.range.join("–")+")")+"; "+estimate.confidence+" confidence."+(estimate.extrapolated?" Extrapolated beyond the comparison table.":"")+" Offensive CR "+(estimate.offense??"unavailable")+", defensive CR "+(estimate.defense??"unavailable")+". This is not a party encounter rating.";
        result.entry.details.notes.push(...estimate.assumptions,...estimate.warnings);
        if(redraw)redrawFields(globalThis.ManyDudes.options(def,selection));
        const live=el("p","many-dudes-live-summary","AC "+result.entry.details.ac+" · HP "+result.facts.hp+" · Block "+result.entry.details.block+" · Estimated CR "+(estimate.rating??"unavailable"));
        live.setAttribute("aria-live","polite");live.setAttribute("aria-atomic","true");
        preview.replaceChildren(live,globalThis.MonsterEditor.preview(result.entry));
        renderEstimate();saveButton.textContent=original?"Update saved creature":"Save creature";copyButton.hidden=!original;
        if(resolved.notes.some(note=>/unavailable|removed|repaired|changed to/.test(note)))status.textContent=resolved.notes.filter(note=>/unavailable|removed|repaired|changed to/.test(note)).join(" ");
        remember();
      }catch(error){status.textContent="Cannot build this creature: "+error.message;result=null;}
      saveButton.disabled=!result||!name.value.trim()||manualConflict;copyButton.disabled=!result||!name.value.trim();exportButton.disabled=copyButton.disabled;
      if(manualConflict)status.textContent="This creature has freeform edits made outside the builder. Its current sheet is protected. Rename this draft and Save as new creature, or export its YAML for review.";
      return Boolean(result)&&!draftStorageError&&!manualConflict;
    }
    function renderEstimate(){
      const e=result.estimate,m=e.metrics,n=value=>Number.isFinite(value)?Number(value.toFixed(1)):"—";
      estimateHost.replaceChildren(el("h2","","Estimated CR"),el("p","many-dudes-cr",e.rating===null?"Estimate unavailable":"≈ "+e.rating),
        el("p","",e.range?"Comparison range "+e.range.join("–")+" · "+e.confidence+" confidence":"No reliable overall label for this configuration."),
        el("p","","Offense "+(e.offense??"unrated")+" · Defense "+(e.defense??"unrated")),
        el("p","many-dudes-comparison-metrics","Comparison damage "+n(m.adjustedDpr)+" per round · Equivalent HP "+n(m.effectiveHp)),
        el("p","many-dudes-hint","Experimental comparison. Party size, allies and encounter conditions need a separate judgment."));
      if(e.extrapolated)estimateHost.append(el("p","many-dudes-hint","Extrapolated beyond the comparison table · low confidence. The estimate continues the upper trend; it needs high-level playtesting."));
      const signatureImpact=el("div","many-dudes-signature-impact"),chosen=globalThis.ManyDudes.options(def,selection).features.filter(row=>selection.features.includes(row.id));
      signatureImpact.append(el("h3","","Signature contribution"),el("p","many-dudes-hint","CR uses rounded bands, so smaller numeric changes can leave the same rating."));
      const effects=[];
      for(const feature of chosen){
        if(!["spell-damage","weapon-rider","resistance"].includes(feature.kind)){
          effects.push(feature.name+" — situational effect; not assigned a numeric CR bonus. Review its combat conditions at the table.");continue;
        }
        const without=globalThis.ManyDudes.resolve(def,{...selection,features:selection.features.filter(id=>id!==feature.id)},catalog);
        const alternate=globalThis.CreatureCR.estimate(without.facts),damage=m.adjustedDpr-alternate.metrics.adjustedDpr,hp=m.effectiveHp-alternate.metrics.effectiveHp;
        if(!Number.isFinite(damage)||!Number.isFinite(hp)){
          effects.push(feature.name+" — numeric contribution unavailable; check the damage and durability assumptions.");continue;
        }
        if(Math.abs(damage)<1e-8&&Math.abs(hp)<1e-8){
          effects.push(feature.name+" — no numeric change in the chosen three-round routine. "+(feature.kind==="resistance"?"Resistance against the party's damage types remains situational.":"Its damage bonus matters only when the matching attack or spell is used."));continue;
        }
        const delta=value=>(value>=0?"+":"")+n(value);
        effects.push(feature.name+" — comparison damage "+delta(damage)+" per round; equivalent HP "+delta(hp)+" versus this build without it. "+(e.rating===alternate.rating?"Same CR after rounding.":"Estimated CR "+e.rating+" with it, "+alternate.rating+" without it.")+(feature.kind==="resistance"?" Only its effect on modeled self-damage is included; other resistance benefits remain situational.":""));
      }
      signatureImpact.append(effects.length?textList(effects):el("p","many-dudes-hint","No signatures selected."));estimateHost.append(signatureImpact);
      estimateHost.append(disclosure("Damage, durability & assumptions",
        el("p","","Three-round raw damage: "+result.facts.rounds.map(n).join(" / ")+"; average "+n(m.rawDpr)+" per round."),
        el("p","","Accuracy-adjusted comparison damage: "+n(m.adjustedDpr)+". Equivalent HP: "+n(m.effectiveHp)+". Expected successful Blocks: "+n(m.expectedBlocks)+". Expected self-damage: "+n(m.selfDamage??result.breakdown.magic?.selfDamage??0)+" HP across three rounds."),
        textList([...result.breakdown.routine,...e.assumptions,...e.warnings])));
      const b=result.breakdown;
      const source=b.baseline,link=el("a","text-link",source.source);
      if(/^https?:\/\//i.test(source.url)){link.href=source.url;link.target="_blank";link.rel="noopener noreferrer";}
      const evidence=disclosure("Starting statblock & adaptations",el("p","",source.name+" · source CR "+source.cr+" (reference only) · source HP "+source.hp),link,
        el("p","","Printed scores: "+Object.entries(source.abilities).map(([code,value])=>code.toUpperCase()+" "+value).join(" · ")+"."),
        el("p","",source.ancestryNote),el("p","","Current equipment, selected traits and selected magic replace the source options. Each selected spell effect uses its current rules and the shared source slot supply; selected archetype powers retain their cited limits. Other source powers and higher-level spells are not automatically granted. Changing tiers changes the starting statblock and can lower individual scores. The resulting CR is recalculated; tiers do not mean equal threat across archetypes."));
      evidence.classList.add("many-dudes-benchmark");preview.append(evidence);
      preview.append(disclosure("How this sheet was calculated",textList([
        b.tier+" "+b.role+"; trait-scaling level "+b.level+", source proficiency +"+b.proficiency+".",
        "Ability boosts: "+b.abilityBoosts.used+" of "+b.abilityBoosts.slots+" slots used, +"+b.abilityBoosts.amount+" each; maximum score "+b.abilityBoosts.maximum+".",
        "HP: "+b.hp.hitDice+"d"+b.hp.hitDie+", Constitution "+b.hp.constitution+", Fortitude "+b.hp.fortitude+" → "+b.hp.total+".",
        "AC: base "+b.ac.base+", Dexterity after Bulk "+b.ac.dexterity+", Strength penalty −"+b.ac.strengthPenalty+", shield +"+b.ac.shield+", Ironbeard +"+b.ac.ironbeard+" → "+b.ac.total+".",
        "Rest dice: "+b.restDice.remaining+" of "+b.restDice.maximum+" assumed available. Speed: "+b.speed.base+" − "+b.speed.penalty+" = "+b.speed.total+" ft.",...result.notes])));
    }
    function renderSaved(){
      const monsters=catalog.monsters.filter(row=>recipe(row)?.builderId===def.id);
      savedHost.replaceChildren(el("h2","","Your saved dwarves"));
      if(!monsters.length)savedHost.append(el("p","many-dudes-hint","Saved creatures will appear here and in the Monster manual in this browser."));
      for(const row of monsters){
        const line=el("div","many-dudes-saved-row"),a=el("a","text-link",row.name);a.href=route(row);
        line.append(a,button("Edit build",()=>{openSaved(row);if(update(true))status.textContent="Editing a draft of "+row.name+". Use Update saved creature to apply changes.";}));savedHost.append(line);
      }
    }
    function openSaved(row){
      original=row;selection=clone(recipe(row).selection);selection.name=row.name;name.value=selection.name;
      manualConflict=recipe(row).generatedFingerprint!==fingerprint(row);
    }
    function save(asNew){
      if(!result||manualConflict&&!asNew)return;
      try{
        const section=helpers.monsterSection(),draft=clone(result.entry);
        draft.details.builder_recipe.generatedFingerprint=fingerprint(draft);
        if(original&&!asNew)draft.details.id=original.details.id;
        const saved=globalThis.MonsterEditor.save(section,asNew?null:original,draft);
        original=saved;manualConflict=false;catalog.monsters=section.entries;helpers.onSave(section);remember();renderSaved();
        saveButton.disabled=false;saveButton.textContent="Update saved creature";copyButton.hidden=false;
        status.textContent=globalThis.MonsterEditor.storageError||"Saved "+saved.name+" in this browser. Use its link below to open the creature sheet, or export YAML for another location.";
      }catch(error){status.textContent=error.message;}
    }
    helpers.loadCatalog().then(loaded=>{
      catalog=loaded;selection=globalThis.ManyDudes.defaults(def);
      try{
        const raw=globalThis.localStorage?.getItem(storageKey);
        if(raw){const stored=JSON.parse(raw);if(stored&&typeof stored.selection==="object"&&!Array.isArray(stored.selection)){
          selection=globalThis.ManyDudes.options(def,stored.selection).selection;
          original=catalog.monsters.find(row=>identity(row)===stored.originalId&&recipe(row)?.builderId===def.id);
          if(original){manualConflict=recipe(original).generatedFingerprint!==fingerprint(original);if(manualConflict)selection.name=original.name;}
        }}
      }catch(_){loadMessage="The previous draft could not be restored; a new draft is ready.";}
      const examples=el("section","many-dudes-examples");examples.append(el("h2","","Start from an example"));
      for(const example of def.examples||[])examples.append(button(example.name,()=>{
        original=null;manualConflict=false;selection=globalThis.ManyDudes.options(def,{...clone(example.selection),name:example.name}).selection;name.value=selection.name;if(update(true))status.textContent=(example.description?example.description+" ":"")+"Example loaded as a draft. Save it when ready.";
      },"many-dudes-example"));
      const premades=el("div","many-dudes-premades");
      for(const premade of def.premades||[]){const existing=catalog.monsters.find(row=>row.name===premade.name);if(existing){const a=el("a","text-link",existing.name+" · existing creature");a.href=route(existing);premades.append(a,el("p","many-dudes-hint",premade.description));}}
      const scope=disclosure("Prototype scope & ancestry choices",el("p","",def.prototype_note),el("p","",def.ancestry_scope),el("p","","Saves stay in this browser and page location. Export files to move them. Encounter groups and live tabletop synchronization are future work."));
      controls.append(examples,nameLabel,fields,actions,estimateHost,scope,premades);name.value=selection.name;const ready=update(true);renderSaved();
      if(ready)status.textContent=loadMessage||"Draft ready. Changes update the sheet; Save creature adds it to your Monster manual.";
    }).catch(error=>{status.textContent="The dwarf builder could not load its rules: "+error.message;});
    return host;
  }
  globalThis.ManyDudesUI=Object.freeze({mount});
})();
