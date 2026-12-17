"use strict";

(() => {
  const ruleName=globalThis.RuleIdentity.label;
  const groupLabel=globalThis.RuleIdentity.groupLabel;
  const names = globalThis.RulesConfig.abilityNames;
  const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  const copy = value => JSON.parse(JSON.stringify(value));
  const signed = value => Number(value) >= 0 ? "+" + value : String(value);
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const option = (value, label, selected, disabled = false) => `<option value="${escape(value)}"${selected ? " selected" : ""}${disabled ? " disabled" : ""}>${escape(label)}</option>`;
  const field = (label, content, note = "") => `<label class="field"><span>${escape(label)}</span>${content}${note ? `<small class="muted">${escape(note)}</small>` : ""}</label>`;
  const grid = body => `<div class="form-grid builder-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,12rem),1fr));gap:1rem">${body}</div>`;
  const setSlot = (values, index, value, empty = "") => {
    while (values.length <= index) values.push(empty);
    values[index] = value;
  };

  function create({rules, show, onFinish, onCancel = () => {}, onDraft = () => {}, renderRule = value => `<p>${escape(typeof value === "string" ? value : JSON.stringify(value))}</p>`}) {
    const renderSource=renderRule;renderRule=value=>renderSource(globalThis.CharacterPrerequisites.readableDetails(value));
    let draft = null, stage = "Ancestry", open = false, isNew = false, itemToAdd = "", itemQuery = "", itemCategory = "";
    let spellToAdd = '', spellQuery = '', spellLevel = '', spellKind = 'spells', spellLimit = 48,spellWorkspace='library';
    let focusedTask = '', focusedOption = '', featureQuery = '', showLocked = false, optionLimit = 36;
    let qualificationsOpen=false;
    let rendering=false;
    const pendingRolls=new Map();
    let activePointer=null,deferredRender=false,pointerRefresh=null,keyboardTransfer=false,focusRefresh=null;
    function clearPointer(){
      activePointer=null;deferredRender=false;keyboardTransfer=false;
      if(pointerRefresh!==null){globalThis.clearTimeout(pointerRefresh);pointerRefresh=null;}
      if(focusRefresh!==null){globalThis.clearTimeout(focusRefresh);focusRefresh=null;}
    }
    function handlePointerDown(event){
      if(!open || event.button!==0)return false;
      if(!event.target?.closest?.('#editor-dialog'))return false;
      activePointer=event.pointerId;return true;
    }
    function handlePointerEnd(event){
      if(activePointer===null || activePointer!==event.pointerId)return false;
      activePointer=null;
      if(deferredRender){
        if(event.type==='pointercancel')render();
        else pointerRefresh=globalThis.setTimeout(()=>{pointerRefresh=null;if(open && deferredRender)render();},0);
      }
      return true;
    }
    function handleKeyDown(event){
      if(!open || event.key!=='Tab' || event.ctrlKey || event.metaKey || event.altKey || !event.target?.closest?.('#editor-dialog'))return false;
      keyboardTransfer=true;
      if(focusRefresh!==null)globalThis.clearTimeout(focusRefresh);
      // Tab's default focus transfer completes before this task. Rendering can
      // then preserve the incoming control instead of detaching it mid-transfer.
      focusRefresh=globalThis.setTimeout(()=>{focusRefresh=null;keyboardTransfer=false;if(open && deferredRender && activePointer===null)render();},0);
      return true;
    }
    let equipmentView='catalog',itemLimit=48,focusedItem='',ownedQuery='',lastAdded='';
    function reportDraft(){if(open && draft)onDraft({character:copy(draft),isNew,stage});}
    const metadata = rules.metadata || {};
    const order = globalThis.EntryOrder;
    const compareNames = (a,b) => order.compare({name:ruleName(a)},{name:ruleName(b)});
    const compareLevels = (a,b) => order.compare({...a,name:ruleName(a)},{...b,name:ruleName(b)},'level-asc');
    const alphabetic = values => [...values].sort(compareNames);
    const compareText = (a,b) => compareNames({name:a},{name:b});
    const races = alphabetic(metadata.races || []), classes = alphabetic(metadata.classes || []), archetypes = alphabetic(metadata.archetypes || []);
    const qualificationLabels = [...new Set((rules.catalog || []).filter(section=>section.key==='feats')
      .flatMap(section=>section.entries || []).flatMap(entry=>globalThis.CharacterPrerequisites?.confirmations(entry) || []))].sort(compareText);
    const itemEntries = () => (rules.catalog || []).flatMap(section => ["items","magic-items"].includes(section.key) ? (section.entries || []).map(entry => ({...entry,section:section.key,entryId:globalThis.MagicItems?.entryId(section.key,entry) || globalThis.RuleIdentity.entryId(section.key,entry)})) : []);
    let items=itemEntries();
    let weaponGroups=[];
    const allSkills = Object.keys(globalThis.CharacterRules?.skillAbilities || {}).sort(compareText);
    function applyOrderedSpellChoice(group,index,id){
      const candidate=copy(draft);
      rules.setOrderedSpellChoice(candidate.build.choices,group,index,id);
      if(id && rules.derive(candidate).choices.find(item=>item.id===group.id)?.selectedSlots[index]!==id)return;
      draft=candidate;
    }
    const details = (title, value) => value ? `<details class="builder-rule"><summary>${escape(title)}</summary><div class="rule-body">${renderRule(value)}</div></details>` : "";
    const select = (path, values, current, placeholder = "Choose…") => `<select data-builder-path="${escape(path)}">${option("",placeholder,!current)}${values.map(item => option(item.id,ruleName(item),item.id === current)).join("")}</select>`;
    const textInput = (path, value, type = "text", extra = "") => `<input type="${type}" data-builder-path="${escape(path)}" value="${escape(value)}" ${extra}>`;
    const selectedClass = () => classes.find(item => item.id === draft.build.classId);
    const selectedRace = () => races.find(item => item.id === draft.build.raceId);
    const backgroundEntries = () => alphabetic((rules.catalog || []).filter(section=>section.key==='backgrounds').flatMap(section=>(section.entries || []).map(entry=>({...entry,id:globalThis.RuleIdentity.entryId(section.key,entry)}))));

    function ancestry() {
      const race = selectedRace(), backgrounds = backgroundEntries(), background = backgrounds.find(item=>item.id===draft.build.backgroundId);
      return `<p>Start with your character's identity and ancestry. You can return to any step before saving.</p>${grid(
        field("Character name",textInput("name",draft.name,'text','autocomplete="off"'))+
        field("Player",textInput("player",draft.player,'text','autocomplete="off"'))+
        field("Character level",textInput("level",draft.level,"number",'min="1" max="100" inputmode="numeric"'))+
        field("Ancestry",select("build.raceId",races,draft.build.raceId,"Choose an ancestry"))+
        field("Background",select("build.backgroundId",backgrounds,draft.build.backgroundId,"Choose a background"))+
        (background ? details(`${background.name}: background rules`,background.details) : draft.background ? `<p class="muted">Current background: ${escape(draft.background)}</p>` : '')
      )}${race ? `<div class="list-card"><h3>${escape(ruleName(race))}</h3><p>${escape(race.size)} · ${escape(race.speed ?? "Unspecified")} ft speed</p>${details("About this ancestry",race.description)}${details("Ancestry training",race.proficiencies)}${race.notes ? `<p class="muted">${escape(race.notes)}</p>` : ""}</div>` : ""}`;
    }

    function classStep(derived) {
      const cls=selectedClass();
      const owned=new Set(derived.classProgressions.map(owner=>owner.id));
      const classOptions=classes.map(item=>{const included=item.id!==draft.build.classId && owned.has(item.id);return option(item.id,ruleName(item)+(included?' — already included':''),item.id===draft.build.classId,included);}).join('');
      let html=`<p>Choose your starting class and how many levels you take in each class. Total character level updates with these choices.</p>${field('Starting class',`<select data-builder-path="build.classId">${option('','Choose a class',!draft.build.classId)}${classOptions}</select>`)}`;
      if(!cls)return html;
      for(const owner of derived.classProgressions){
        const current=owner.cls,saved=owner.id===cls.id?draft.build.archetypes:draft.build.classArchetypes[owner.id] || [],slots=(current.archetypeLevels || []).filter(level=>level<=owner.level).sort((a,b)=>a-b);
        html+=`<section class="list-card"><h3>${escape(ruleName(current))} · Level ${owner.level}</h3>${field(ruleName(current)+' levels',`<input type="number" min="1" max="100" value="${owner.level}" data-builder-class-level="${escape(owner.id)}">`)}<p>Hit die ${escape(current.hitDie || 'unspecified')}${owner.id===cls.id?' · Starting class':''}</p>${details('Class description',current.description)}${owner.training?details(owner.id===cls.id?'Starting proficiencies':'Multiclass proficiencies',{...owner.training.proficiencies,'Skill choices':owner.training.skillChoice?.count || 0,'Saving throws':owner.id===cls.id?(current.saves || []).map(code=>names[code] || code):'Granted by the starting class'}):''}${owner.id!==cls.id?`<button type="button" data-action="builder-remove-class" data-class-id="${escape(owner.id)}">Remove ${escape(ruleName(current))}</button>`:''}`;
        if(owner.id!==cls.id && !owner.training)html+='<p class="muted">This custom class has no specified multiclass starting-training package. Its class features apply; record any table-granted proficiencies on the sheet.</p>';
        if(owner.training?.instrument)html+=field('Musical instrument',`<input type="text" data-builder-class-tool="${escape(owner.id)}" value="${escape(draft.build.classTools[owner.id] || '')}">`);
        if(!slots.length)html+=`<p class="muted">${current.archetypeLevels?.length?'The first '+escape(ruleName(current))+' archetype slot opens at class level '+current.archetypeLevels[0]+'.':'This source has no specified archetype slots.'}</p>`;
        html+=grid(slots.map((level,index)=>{
          const value=saved[index] || '',eligible=archetypes.filter(item=>globalThis.CharacterRules.archetypeFitsSlot(item,current,level)).sort(compareLevels),selected=archetypes.find(item=>item.id===value);
          const input=owner.id===cls.id?`data-builder-path="build.archetypes.${index}"`:`data-builder-class-archetype="${escape(owner.id)}" data-builder-choice-index="${index}"`;
          return `<div>${field(ruleName(current)+' level '+level+' archetype',`<select ${input}>${option('','Choose an archetype',!value)}${selected && !eligible.includes(selected)?option(value,ruleName(selected)+' — review eligibility',true,true):''}${eligible.map(item=>option(item.id,ruleName(item)+(item.status?' ('+item.status+')':''),item.id===value,saved.some((id,slot)=>slot!==index && id===item.id))).join('')}</select>`)}${selected?details(ruleName(selected)+': source details',selected.description || selected.status || selected.features?.map(feature=>({name:feature.name,details:feature.details}))):''}</div>`;
        }).join(''))+'</section>';
      }
      const available=classes.filter(item=>!derived.classProgressions.some(owner=>owner.id===item.id));
      if(available.length && draft.level<100)html+=field('Add another class',`<select data-builder-add-class>${option('','Choose a class to add',true)}${available.map(item=>option(item.id,ruleName(item),false)).join('')}</select>`,'Adds one level. Adjust each class’s level count to build your intended total.');
      if(derived.classProgressions.length>1)html+=`<details class="builder-granted"><summary>Level order · Total level ${draft.level}</summary><p>The class at each level determines the hit die and when features and feat prerequisites become available.</p>${grid(globalThis.CharacterState.classHistory(draft).map((id,index)=>field('Character level '+(index+1),`<select data-builder-class-history="${index}" ${index===0?'disabled':''}>${derived.classProgressions.map(owner=>option(owner.id,ruleName(owner.cls),id===owner.id)).join('')}</select>`)).join(''))}</details>`;
      return html+castingPreview(derived);
    }

    function abilitiesStep(derived) {
      const race = selectedRace();
      const generator=globalThis.CharacterAbilityScores,config=globalThis.RulesConfig.values.abilityScoreGeneration,work=draft.build.abilityScoreGeneration || {method:'manual'};
      const labels={'manual':'Manual','point-buy':'Point buy','standard-array':'Standard array','roll':'Roll'};
      const supported=['manual',...(config?.pointBuy?['point-buy']:[]),...(config?.standardArray?['standard-array']:[]),...(config?.roll?['roll']:[])];
      const available=supported.includes(work.method)?supported:[...supported,work.method];
      let html='<p>Choose base scores before ancestry and feature bonuses. Changing the method keeps your current scores. Use the proposal when you are ready to apply it.</p>';
      if(config || draft.build.abilityScoreGeneration)html+=field('Ability score method',`<select data-builder-score-method>${available.map(method=>option(method,labels[method],work.method===method,!supported.includes(method))).join('')}</select>`);
      const totals=code=>`Current base ${draft.abilities[code]} · Total ${derived.abilities[code]} (${signed(derived.abilityBonuses[code] || 0)} from rules)`;
      if(work.method==='manual')html+=grid(Object.keys(names).map(code=>field(names[code],textInput(`abilities.${code}`,draft.abilities[code],'number','min="0" max="1000000" inputmode="numeric"'),totals(code))).join(''));
      else {
        const proposal=generator.preview(work,config);
        html+='<section class="list-card"><h3>Proposed base scores</h3>';
        if(work.method==='point-buy' && config?.pointBuy){
          html+=`<p role="status">${escape(proposal.spent)} of ${escape(config.pointBuy.budget)} points used · ${escape(proposal.remaining)} remaining</p>`;
          html+=grid(Object.keys(names).map(code=>field(names[code]+' proposal',`<select data-builder-score-value="${code}">${Object.entries(config.pointBuy.costs).map(([score,cost])=>option(score,score+' ('+cost+' '+(cost===1?'point':'points')+')',Number(work.pointBuy?.values?.[code])===Number(score))).join('')}</select>`,totals(code))).join(''));
        } else if(['standard-array','roll'].includes(work.method)) {
          const pool=proposal.pool || [],assignments=(work.method==='standard-array'?work.standardArray:work.roll)?.assignments || {};
          if(work.method==='roll' && config?.roll){const drop=config.roll.dropLowest;html+=`<p>Roll ${config.roll.dice}d${config.roll.sides}, ${drop?'dropping the lowest '+(drop===1?'die':drop+' dice'):'keeping every die'}, for each base score.</p><button type="button" data-action="builder-score-roll">${pool.length?'Roll again':'Roll scores'}</button>`;}
          if(pool.length){
            html+=`<p>Score pool: ${pool.map((slot,index)=>escape('Score '+(index+1)+': '+slot.value+(slot.dice?' (dice '+slot.dice.join(', ')+')':''))).join(' · ')}</p>`;
            html+=grid(Object.keys(names).map(code=>field(names[code]+' score',`<select data-builder-score-assignment="${code}">${option('','Choose a score',!assignments[code])}${pool.map((slot,index)=>option(slot.id,'Score '+(index+1)+': '+slot.value,assignments[code]===slot.id,Object.entries(assignments).some(([other,id])=>other!==code && id===slot.id))).join('')}</select>`,totals(code))).join(''));
          }
        }
        if(proposal.errors.length)html+=`<p class="muted" role="status">${proposal.errors.map(escape).join(' ')}</p>`;
        const canReset=work.method==='point-buy'?config?.pointBuy:work.method==='standard-array'?config?.standardArray:null;
        html+=`<div class="row"><button type="button" class="primary" data-action="builder-score-apply"${proposal.ready?'':' disabled'}>Use these base scores</button>${canReset?'<button type="button" data-action="builder-score-reset">Reset proposal</button>':''}</div></section>`;
      }
      if(work.applied){const current=Object.keys(names).every(code=>work.applied.scores[code]===draft.abilities[code]);html+=`<p class="muted">${escape(labels[work.applied.method])} scores ${current?'applied.':'were applied; the current base scores have since changed.'}</p>`;}
      if (race) {
        const fixed = Object.entries(race.abilityBonuses || {}).map(([code,value]) => `${names[code] || code} ${signed(value)}`);
        if (fixed.length) html += `<p><strong>Fixed ancestry bonuses:</strong> ${escape(fixed.join(", "))}</p>`;
        for (const choice of race.abilityChoices || []) {
          const saved = draft.build.abilityChoices[choice.id] || {mode:0,values:[]};
          const modes = [choice,...choice.alternatives || []], mode = modes[saved.mode] || choice;
          html += `<fieldset><legend>${escape(choice.label)}</legend>`;
          if (modes.length > 1) html += field("Bonus allocation",`<select data-builder-mode="${escape(choice.id)}">${modes.map((item,index) => option(index,item.label,index === saved.mode)).join("")}</select>`);
          html += grid(Array.from({length:mode.count},(_,index) => field(`Bonus ${index + 1} (${signed(mode.amount)})`,`<select data-builder-ability="${escape(choice.id)}" data-builder-choice-index="${index}">${option("","Choose an ability",!saved.values?.[index])}${mode.options.map(code => option(code,names[code] || code,saved.values?.[index] === code,!mode.repeat && saved.values?.some((value,other) => value === code && other !== index))).join("")}</select>`)).join(""))+`</fieldset>`;
        }
      }
      return html;
    }

    function skillChoices(key, count, options,classId='') {
      const values = classId?draft.build.classSkills[classId] || []:draft.build[key] || [];
      options = [...options].sort(compareText);
      return grid(Array.from({length:count},(_,index) => field(`${key === "skills" ? "Class" : "Ancestry"} skill ${index+1}`,`<select data-builder-skills="${key}" data-builder-skill-class="${escape(classId)}" data-builder-choice-index="${index}">${option("","Choose a skill",!values[index])}${options.map(name => option(name,name,name === values[index],values.some((value,other) => name === value && other !== index))).join("")}</select>`)).join(""));
    }

    const optionTag=option;
    const optionRules = item => item.ownDetails ?? (item.eligibility?item.details?.description || item.details:item.details);
    const featGroup = group => group.kind==='feat' || /ability.score.improvement/i.test(group.featureName);
    function sourceControls(source,spec,legend,filter=()=>true,showStatus=true) {
      if(!spec?.fields.length)return '';
      const controls=spec.fields.map(choice=>{
        const slots=spec.slots?.[choice.key] || spec.values[choice.key] || [];
        const options=choice.choiceType==='ability'?choice.options:[...choice.options || []].sort(compareLevels);
        return Array.from({length:choice.count},(_,index)=>{
          if(!filter(choice,index))return '';
          const label=choice.label+(choice.count>1?' '+(index+1)+' / '+choice.count:'')+(choice.slotLabels?.[index]?' · '+choice.slotLabels[index]:'');
          const input=choice.type==='text'?`<input type="text" data-builder-feat-choice data-feat-id="${escape(source.id)}" data-choice-key="${escape(choice.key)}" data-choice-slot="${index}" value="${escape(slots[index] || '')}">`:`<select data-builder-feat-choice data-feat-id="${escape(source.id)}" data-choice-key="${escape(choice.key)}" data-choice-slot="${index}">${optionTag('',choice.optional?'Optional':'Choose…',!slots[index])}${options.map(item=>optionTag(item.id,ruleName(item)+(item.unavailableReason?' — '+item.unavailableReason:''),slots[index]===item.id,!!item.unavailableReason || slots.filter((id,other)=>id===item.id && other!==index).length>=(item.repeatLimit ?? (choice.repeat?100:1)))).join('')}</select>`;
          return field(label,input)+(choice.options || []).filter(item=>slots[index]===item.id && item.details).map(item=>'<div class="rule-body">'+renderRule(item.details)+'</div>').join('');
        }).join('');
      }).join('');
      if(!controls)return '';
      return `<fieldset class="builder-feat-choices"><legend>${escape(legend)}</legend>${controls}${showStatus?spec.notes.map(note=>`<p class="muted">${escape(note)}</p>`).join(''):''}${showStatus && Object.values(spec.inactive || {}).some(values=>values.length)?'<p class="builder-notice">Saved upgrade choices that are no longer granted stay inactive.</p>':''}${showStatus && spec.missing.length?`<p class="builder-notice">${spec.missing.length} follow-up choice${spec.missing.length===1?'':'s'} remaining.</p>`:''}</fieldset>`;
    }
    function linkedChoiceFilter(grant,spec) {
      const key=grant.targetChoice || 'upgrade',value=spec.slots?.[key]?.[grant.slot];
      return (choice,index)=>choice.key===key?index===grant.slot:choice.parentKey===key?choice.parentSlots[index]===grant.slot:choice.conditionChoices?.some(item=>item.choice===key && item.includes===value) || key==='upgrade' && !!choice.requiresUpgrade && choice.requiresUpgrade===value;
    }
    function linkedSources(source,derived) {
      return (derived.featPlan.extraLists || []).filter(grant=>grant.source===source.id && (grant.targetSource || grant.target.startsWith('feat:'))).flatMap(grant=>{
        const targetId=grant.targetSource || grant.target.slice(5),target=derived.featPlan.sources.find(source=>source.id===targetId),spec=derived.featPlan.specs[targetId];
        return target && spec?[{source:target,spec,filter:linkedChoiceFilter(grant,spec)}]:[];
      });
    }
    function linkedControls(source,derived,seen=new Set()) {
      if(seen.has(source.id))return '';seen.add(source.id);let html='';
      for(const linked of linkedSources(source,derived)){
        html+=sourceControls(linked.source,linked.spec,'Extra upgrade · '+linked.source.name,linked.filter,false);html+=linkedControls(linked.source,derived,seen);
      }
      return html;
    }
    function taskSources(task,derived) {
      return (derived.featPlan?.sources || []).filter(source=>task.sourceId?source.id===task.sourceId:source.id===task.featureId && task.options.length>0 || source.groupId===task.id && (task.kind==='feat'?source.parent==='Feat' && task.selected.includes(source.entryId):task.selected.includes(source.optionId)));
    }
    function repeatedSource(source,derived) {
      const selectedId=source.optionId || source.entryId;
      return source.groupId && selectedId && (derived.featPlan.sources || []).filter(item=>item.groupId===source.groupId && (item.optionId || item.entryId)===selectedId).length>1;
    }
    function featBenefits(option,task,derived) {
      if(!task.selected.includes(option.id) && !derived.featPlan?.sources.some(source=>source.id===task.featureId))return '';
      const sources=taskSources(task,derived).filter(source=>source.id===task.featureId || (source.optionId || source.entryId)===option.id);
      let html='';
      for(const feat of sources){const spec=derived.featPlan.specs[feat.id];
        html+=sourceControls(feat,spec,(feat.parent==='Feat'?'Finish this feat':'Feature choices')+(repeatedSource(feat,derived)?' · Pick '+((feat.occurrence || 0)+1):''));
        html+=linkedControls(feat,derived);
      }
      return html;
    }
    function tasks(derived, feats=false,upgrades=false) {
      const result=[];
      if(!feats && !upgrades)for(const owner of derived.trainingClasses || [])if(owner.training.skillChoice){const values=owner.id===draft.build.classId?draft.build.skills:draft.build.classSkills[owner.id] || [];result.push({id:owner.id===draft.build.classId?'class-skills':'class-skills:'+owner.id,label:ruleName(owner.cls)+' skills',classId:owner.id===draft.build.classId?'':owner.id,count:owner.training.skillChoice.count,selected:[...new Set(values)].filter(skill=>owner.training.skillChoice.options.includes(skill)),skills:'skills',options:owner.training.skillChoice.options});}
      if(!feats && !upgrades && derived.raceSkillCount) result.push({id:'race-skills',label:'Ancestry skills',count:derived.raceSkillCount,selected:[...new Set(draft.build.raceSkills)].filter(skill=>(derived.raceSkillOptions || allSkills).includes(skill)),skills:'raceSkills',options:derived.raceSkillOptions || allSkills});
      for(const group of derived.choices.filter(group=>group.count>0 && !group.automatic && featGroup(group)===feats && !!group.spellEntryId===upgrades)) {
        const title=group.featureDisplayName || group.featureName,label=groupLabel(group);
        const detail=label && label!==title && (group.displayLabel || label!=='Choose features')?label:'';
        result.push({...group,label:group.kind==='feat'?`${group.displayParent || group.parent}: ${label}`:[title,detail].filter(Boolean).join(' · ')});
      }
      if(!feats && !upgrades)for(const source of derived.featPlan?.sources || []){
        const spec=derived.featPlan.specs[source.id];
        if(source.parent==='Feat' || !spec?.fields.length || derived.choices.some(group=>group.count>0 && !group.automatic && (group.featureId===source.id && group.options.length>0 || group.id===source.groupId)))continue;
        const required=spec.fields.filter(field=>!field.optional);
        result.push({id:'source:'+source.id,sourceId:source.id,label:source.name,parent:source.owner || source.parent,level:source.level,optional:!required.length,count:required.reduce((sum,field)=>sum+field.count,0),selected:required.flatMap(field=>spec.values[field.key] || []),options:[]});
      }
      return result;
    }
    function taskDetails(task,derived) {
      const pending=new Map();
      function collect(source,optionId,filter,seen=new Set()) {
        const spec=derived.featPlan.specs[source.id];
        for(const [index,label] of (spec?.missing || []).entries()){
          // The engine decides what is missing. For a linked preview, only offer
          // details with an empty slot that this preview actually renders.
          if(filter && !spec.fields.some(field=>field.label===label && Array.from({length:field.count},(_,slot)=>slot).some(slot=>filter(field,slot) && !spec.slots?.[field.key]?.[slot])))continue;
          const key=JSON.stringify([source.id,index]),detail={key,source,label,optionId,linked:!!filter};
          if(!pending.has(key) || pending.get(key).linked && !filter)pending.set(key,detail);
        }
        if(seen.has(source.id))return;seen.add(source.id);
        for(const linked of linkedSources(source,derived))collect(linked.source,optionId,linked.filter,seen);
      }
      for(const source of taskSources(task,derived))collect(source,source.groupId===task.id?source.optionId || source.entryId:'');
      return [...pending.values()];
    }
    function completionTasks(derived,feats=false,upgrades=false) {
      return tasks(derived,feats,upgrades).map(task=>{
        const details=taskDetails(task,derived),picks=task.optional || task.sourceId?0:Math.max(0,task.count-task.selected.length);
        return {task,details,picks,pending:picks+details.length,stage:upgrades?'Spells':feats?'Feats':'Features'};
      });
    }
    function reviewChoices(derived) {
      const entries=[...completionTasks(derived),...completionTasks(derived,false,true),...completionTasks(derived,true)],rows=[],details=new Map();
      for(const entry of entries){
        if(entry.picks)rows.push({entry,label:entry.task.label+': '+entry.picks+' choice'+(entry.picks===1?'':'s')+' remaining'});
        for(const detail of entry.details)if(!details.has(detail.key) || details.get(detail.key).detail.linked && !detail.linked)details.set(detail.key,{entry,detail});
      }
      for(const {entry,detail} of details.values()){
        rows.push({entry,detail,label:ruleName(detail.source)+(repeatedSource(detail.source,derived)?' · Pick '+((detail.source.occurrence || 0)+1):'')+': finish '+detail.label});
      }
      if(!rows.length)return '';
      return `<section class="list-card builder-review-choices"><h3>Unfinished choices</h3><ul>${rows.map(({entry,detail,label})=>`<li><button type="button" class="button button-quiet" data-action="builder-review-choice" data-builder-stage="${entry.stage}" data-task-id="${escape(entry.task.id)}"${detail?.optionId?` data-option-id="${escape(detail.optionId)}"`:''}${detail?` data-source-id="${escape(detail.source.id)}"`:''}>${escape(label)}</button></li>`).join('')}</ul></section>`;
    }
    function stages(derived) {
      return ['Ancestry','Class','Abilities','Features',...(derived.casting?.profile || derived.featPlan?.spells?.length || derived.spellProgressions?.length?['Spells']:[]),...(derived.choices.some(featGroup)?['Feats']:[]),'Equipment','Review'];
    }
    const choiceLevel=(group,derived)=>group.skillUnlock?group.skillUnlock.skill+' bonus':group.classId && derived.classProgressions.length>1?`${classes.find(item=>item.id===group.classId)?.name || group.parent} level ${group.classRequiredLevel ?? group.level} · Character level ${group.level}`:`Level ${group.level}`;
    function taskPane(derived,feats=false,upgrades=false) {
      const entries=completionTasks(derived,feats,upgrades);
      const current=entries.find(entry=>entry.task.id===focusedTask) || entries.find(entry=>entry.pending) || entries[0];
      const task=current?.task;
      if(task) focusedTask=task.id;
      const remaining=new Set(entries.flatMap(entry=>entry.details.map(detail=>detail.key))).size+entries.reduce((sum,entry)=>sum+entry.picks,0);
      const nextButton=`<button type="button" data-action="builder-next-choice"${entries.some(entry=>entry.pending)?'':' disabled'}>Next unfinished choice</button>`;
      const nav=`<nav class="builder-task-nav" aria-label="${feats?'Feat and ability':'Feature'} choices">${entries.map(({task:group,details})=>`<button type="button" data-action="builder-task" data-task-id="${escape(group.id)}" ${group.id===task?.id?'aria-current="true"':''}><span>${escape(group.label)}</span><small>${group.sourceId?(details.length?`${details.length} detail${details.length===1?'':'s'} remaining`:group.optional?'Optional':'Required details complete'):group.optional?'Optional':`${group.selected.length} / ${group.count}`}${group.level?` · ${escape(choiceLevel(group,derived))}`:''}</small>${!group.sourceId && details.length?`<small>${details.length} detail${details.length===1?'':'s'} remaining</small>`:''}${group.kind==='feat'&&group.selected.length?`<small>${group.options.filter(option=>group.selected.includes(option.id)).map(option=>escape(ruleName(option))).join(', ')}</small>`:''}</button>`).join('')}</nav>`;
      let body='<p class="muted">No choices are required here at this level.</p>';
      if(task?.skills) body=`<section class="builder-task-content"><div class="builder-task-heading"><h2 tabindex="-1" data-builder-task-heading>${escape(task.label)}</h2>${nextButton}</div><p>Choose ${task.count} proficiencies.</p>${skillChoices(task.skills,task.count,task.options,task.classId)}</section>`;
      else if(task?.sourceId){const source=derived.featPlan.sources.find(source=>source.id===task.sourceId),spec=derived.featPlan.specs[task.sourceId];body=`<section class="builder-task-content"><div class="builder-task-heading"><h2 tabindex="-1" data-builder-task-heading>${escape(ruleName(source))}</h2>${nextButton}</div>${sourceControls(source,spec,'Feature choices')}${linkedControls(source,derived)}<details class="builder-rule"><summary>Read feature rules</summary>${renderRule(source.details)}</details></section>`;}
      else if(task) {
        const selected=task.selectedSlots || [],available=task.options.filter(item=>{
          const used=task.selected.filter(id=>id===item.id).length;
          return (showLocked || !item.unavailableReason) && used<(item.repeatLimit || 1) && (!featureQuery || (ruleName(item)+' '+JSON.stringify(optionRules(item))).toLowerCase().includes(featureQuery.toLowerCase()));
        }).sort(compareLevels);
        const preview=task.options.find(item=>item.id===(focusedOption || current.details[0]?.optionId)) || task.options.find(item=>task.selected.includes(item.id)) || available[0];
        const previewUsed=preview?task.selected.filter(id=>id===preview.id).length:0;
        const canAdd=preview && !preview.unavailableReason && previewUsed<(preview.repeatLimit || 1) && task.selected.length<task.count;
        const chosen=selected.map((id,index)=>({id,index,option:task.options.find(item=>item.id===id)})).filter(row=>row.option);
        const allowance=derived.classProgressions.some(owner=>owner.cls.name===task.parent) && !featGroup(task) && !task.spellEntryId?`<p class="muted">${escape(task.parent)} grants ${task.baseCount} choices for ${escape(task.featureDisplayName || task.featureName)} at this level.${task.count>task.baseCount?` You also have ${task.count-task.baseCount} extra choice${task.count-task.baseCount===1?'':'s'} from feats or features.`:''}</p>`:'';
        const unavailable=task.unavailableSelected?.length
          ? task.orderedSpellChoices
            ? task.unavailableSelected.map(item=>`<p class="builder-notice">${escape(item.name)} is inactive. ${escape(item.reason)}. Select it again once eligible.</p>`).join('')
            : `<p class="builder-notice">${task.unavailableSelected.map(item=>escape(ruleName(item))).join(', ')} no longer meets its prerequisites. Choose a replacement.</p>`
          : '';
        body=`<section class="builder-task-content"><div class="builder-task-heading"><div><h2 tabindex="-1" data-builder-task-heading>${escape(task.kind==='feat'?task.featureDisplayName || task.featureName || task.label:task.label)}</h2><p>${escape(task.parent)}${task.level?` · ${escape(choiceLevel(task,derived))}`:''} · ${task.selected.length} / ${task.count} chosen</p>${allowance}${task.intro?`<div class="rule-body">${renderRule(task.intro)}</div>`:''}</div>${nextButton}</div><div class="builder-chosen" aria-label="Selected options">${chosen.map(({option,index})=>`<span class="builder-chip"><button type="button" data-action="builder-preview-option" data-option-id="${escape(option.id)}">${escape(ruleName(option))}</button><button type="button" data-action="builder-remove-choice" data-choice-id="${escape(task.id)}" data-choice-slot="${index}" aria-label="Remove ${escape(ruleName(option))}">×</button></span>`).join('') || '<p class="muted">Choose an option below.</p>'}</div>${task.pairComplete===false?'<p class="builder-notice">Complete both sets of selections to apply their effects.</p>':''}${unavailable}${field(task.kind==='feat'?'Search eligible feats':'Search options',`<input type="search" data-builder-feature-query value="${escape(featureQuery)}" autocomplete="off">`)}${task.options.some(item=>item.requires?.length || item.excludes?.length)?`<label class="check-label"><input type="checkbox" data-builder-locked ${showLocked?'checked':''}>Show locked upgrades</label>`:''}<div class="builder-library"><div class="builder-option-list" aria-label="Available options">${available.slice(0,optionLimit).map(item=>`<button type="button" class="builder-option-card" data-action="builder-preview-option" data-option-id="${escape(item.id)}" ${item.id===preview?.id?'aria-pressed="true"':''}><strong>${escape(ruleName(item))}</strong>${item.unavailableReason?`<small>${escape(item.unavailableReason)}</small>`:''}</button>`).join('') || '<p class="muted">No eligible options match. Adjust your search or review earlier choices.</p>'}${available.length>optionLimit?'<button type="button" data-action="builder-more-options">Show more options</button>':''}</div><aside class="builder-option-preview" aria-label="Option details">${preview?`<h3>${escape(ruleName(preview))}</h3>${preview.eligibility?.requirements?.length?`<p class="muted">Requires: ${escape(preview.eligibility.requirements.join('; '))}</p>`:''}<div class="rule-body">${renderRule(optionRules(preview))}</div>${featBenefits(preview,task,derived)}${preview.unavailableReason?`<p class="builder-notice">${escape(preview.unavailableReason)}</p>`:''}<button type="button" class="primary" data-action="builder-choose-option" data-choice-id="${escape(task.id)}" data-option-id="${escape(preview.id)}" ${canAdd?'':'disabled'}>${previewUsed>=(preview.repeatLimit || 1)?'Already selected':task.selected.length>=task.count?'Remove a selection to replace it':'Choose '+escape(ruleName(preview))}</button>`:'<p>Select an option to read its rules.</p>'}</aside></div></section>`;
      }
      const intro=feats?'<p>Only feats whose prerequisites you meet are offered here. Each grant is checked at its own level. <a href="index.html#section=feats" target="_blank" rel="noopener">Browse every feat in the compendium</a>.</p>':'<p>Work through one choice at a time. Selected options stay in the summary above their list.</p>';
      const qualifications=feats && qualificationLabels.length?`<details class="builder-qualification"${qualificationsOpen?' open':''}><summary>Feat qualifications</summary><p class="muted">Check the requirements your character meets.</p>${qualificationLabels.map(label=>`<label class="check-label"><input type="checkbox" data-builder-qualification="${escape(label)}" ${draft.build.qualifications.includes(label)?'checked':''}>${escape(label)}</label>`).join('')}</details>`:'';
      return `${intro}${qualifications}<p class="builder-progress-note">${remaining?`${remaining} selection${remaining===1?'':'s'} remaining`:'Required selections complete'}</p><div id="builder-choice-workspace" class="builder-choice-workspace">${nav}${body}</div>`;
    }
    function featuresStep(derived) {
      const given=derived.features.filter(feature=>feature.parent!=='Feat' && !feature.spellEntryId && !derived.choices.some(group=>group.featureId===feature.id)).sort((a,b)=>order.compare(a,b,'level-asc'));
      return taskPane(derived)+`<details class="builder-granted"><summary>Automatically granted features (${given.length})</summary>${given.map(feature=>`<details class="builder-rule"><summary>${escape(ruleName(feature))} <small>${escape(feature.parent)} · Level ${feature.requiredLevel ?? feature.level ?? 1}</small></summary>${renderRule(feature.details)}</details>`).join('')}</details>`;
    }
    const featsStep=derived=>taskPane(derived,true);

    function spellResults(derived) {
      const casting=globalThis.CharacterCasting,selection=casting.spellSelection(draft,derived,rules.catalog);
      const words=spellQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const matching=selection.eligible.filter(entry=>{
        const info=casting.spellInfo(entry,derived.casting.profile.tradition);
        return (spellKind==='cantrips'?info.cantrip:!info.cantrip) && (spellLevel==='' || String(info.level)===spellLevel) && words.every(word=>(entry.name+' '+JSON.stringify(entry.details)+' '+(globalThis.RulePresentation?.spellUpgradeTerms(entry) || '')).toLowerCase().includes(word));
      }).sort((a,b)=>casting.spellInfo(a,derived.casting.profile.tradition).level-casting.spellInfo(b,derived.casting.profile.tradition).level || compareNames(a,b));
      const picked=matching.find(entry=>casting.spellId(entry)===spellToAdd) || matching.find(entry=>!selection.chosen.some(row=>row.entryId===casting.spellId(entry))) || matching[0];
      const pickedId=picked?casting.spellId(picked):'',already=selection.chosen.some(row=>row.entryId===pickedId);
      const reason=picked&&!already?casting.spellLearningError(draft,derived,rules.catalog,picked):'';
      return `<p class="muted">${matching.length} eligible ${spellKind==='cantrips'?'cantrips':'spells'} match</p><div class="builder-library"><div class="builder-option-list" aria-label="Eligible spells">${matching.slice(0,spellLimit).map(entry=>{const id=casting.spellId(entry),info=casting.spellInfo(entry,derived.casting.profile.tradition);return `<button type="button" class="builder-option-card" data-action="builder-preview-spell" data-entry-id="${escape(id)}" ${id===pickedId?'aria-pressed="true"':''}><strong>${escape(ruleName(entry))}</strong><small>${info.cantrip?'Cantrip':'Level '+info.level}${entry.details.casting?' · '+escape(entry.details.casting):''}${entry.details.range?' · '+escape(entry.details.range):''}</small>${selection.chosen.some(row=>row.entryId===id)?'<span class="builder-picked-badge">Chosen</span>':''}</button>`;}).join('') || '<p class="muted">No spells match these filters. Review the level filter or your class settings.</p>'}${matching.length>spellLimit?'<button type="button" data-action="builder-more-spells">Show more spells</button>':''}</div><aside class="builder-option-preview" aria-label="Spell details">${picked?`<h3>${escape(ruleName(picked))}</h3><div class="rule-body">${globalThis.RulePresentation?.spellRulesHtml(picked,renderRule) ?? renderRule(picked.details)}</div><button type="button" class="primary" data-action="builder-learn-spell" data-entry-id="${escape(pickedId)}" ${already||reason?'disabled':''}>${already?'Already chosen':'Learn '+escape(ruleName(picked))}</button>${reason?`<p class="builder-notice">${escape(reason)}</p>`:''}`:'<p>Choose a spell to read its rules before learning it.</p>'}</aside></div>`;
    }
    function spellsStep(derived) {
      const upgradeGroups=derived.choices.filter(group=>group.spellEntryId),remaining=upgradeGroups.reduce((sum,group)=>sum+Math.max(0,group.count-group.selected.length),0);
      const upgradeNav=`<div class="builder-spell-tabs" role="group" aria-label="Spell workspaces"><button type="button" data-action="builder-spell-workspace" data-spell-workspace="library" aria-pressed="${spellWorkspace==='library'}">Learn spells</button><button type="button" data-action="builder-spell-workspace" data-spell-workspace="upgrades" aria-pressed="${spellWorkspace==='upgrades'}">Spell upgrades${remaining?' · '+remaining+' remaining':''}</button></div>`;
      if(spellWorkspace==='upgrades')return `<section class="builder-spells"><h2>Spell upgrades</h2>${upgradeNav}<p>Upgrade choices unlock at the levels or skill bonuses printed on each spell. Extra feat upgrades are chosen with that feat.</p>${taskPane(derived,false,true)}<details class="builder-granted"><summary>Automatic improvements at level ${draft.level}</summary>${(derived.spellProgressions || []).filter(profile=>profile.active.length).map(profile=>`<h3>${escape(ruleName(profile))}</h3>${profile.active.map(rule=>`<p>${escape(rule.text)}${rule.activeLevels.length>1?' (applies at levels '+rule.activeLevels.join(', ')+')':''}</p>`).join('')}`).join('') || '<p>No automatic spell improvements apply yet.</p>'}</details></section>`;
      if(!derived.casting?.profile)return `<section class="builder-spells"><h2>Granted spells</h2>${upgradeNav}<p>Spell grants are chosen with their granting feat or feature.</p>${(derived.featPlan?.spells || []).map(row=>`<p>${escape(ruleName(row))}</p>`).join('')}</section>`;

      const casting=globalThis.CharacterCasting,selection=casting.spellSelection(draft,derived,rules.catalog);
      let configuration='';
      if(derived.casting.mode==='full')configuration=field('Maximum full-slot level',textInput('build.casting.maxSlotLevel',draft.build.casting?.maxSlotLevel ?? '','number','min="1" max="20"'),'Use the maximum spell level agreed at your table.');
      if(derived.casting.profile.tradition==='any' && !derived.casting.profile.maxLearnLevelRule)configuration=field('Maximum spell level you can learn',textInput('build.casting.maxLearnLevel',draft.build.casting?.maxLearnLevel ?? '','number','min="0" max="20"'),'Enter the learning limit from your class rules; no learning-level formula is configured.');
      const levels=[...new Set(selection.eligible.filter(entry=>!casting.spellInfo(entry,derived.casting.profile.tradition).cantrip).map(entry=>casting.spellInfo(entry,derived.casting.profile.tradition).level))].sort((a,b)=>a-b);
      return `<section class="builder-spells"><h2>Choose your spells</h2>${derived.castings.length>1?field('Spellcasting class',`<select data-builder-casting-class>${derived.castings.map(item=>option(item.classId,item.className+' '+item.classLevel,item.classId===derived.casting.classId)).join('')}</select>`):''}${upgradeNav}<p>${escape(derived.casting.className)} · ${escape(derived.casting.profile.tradition==='any'?'Any tradition, including hexes as level 1–3 spells':derived.casting.profile.tradition+' magic')}</p>${derived.casting.maxLearnLevel!==null?`<p class="muted">Learn spells up to level ${derived.casting.maxLearnLevel}. Cast or upcast known spells up to level ${derived.casting.maxCastLevel}.</p>`:''}<div class="builder-spell-tabs" role="group" aria-label="Spell selections">${selection.cantripLimit?`<button type="button" data-action="builder-spell-kind" data-spell-kind="cantrips" aria-pressed="${spellKind==='cantrips'}">Cantrips <strong>${selection.cantrips.length} / ${selection.cantripLimit}</strong></button>`:''}<button type="button" data-action="builder-spell-kind" data-spell-kind="spells" aria-pressed="${spellKind==='spells'}">${derived.casting.spellbookCount!==null?'Spellbook':'Spells'} <strong>${selection.spells.length} / ${selection.spellLimit}</strong></button></div>${configuration?`<details class="builder-table-settings" ${selection.eligible.filter(entry=>!casting.spellInfo(entry,derived.casting.profile.tradition).cantrip).length?'':'open'}><summary>Table casting settings</summary>${configuration}</details>`:''}<div class="builder-chosen" aria-label="Chosen spells">${selection.chosen.map(row=>`<span class="builder-chip"><button type="button" data-action="builder-preview-spell" data-entry-id="${escape(row.entryId)}">${escape(ruleName(row))}</button><button type="button" data-action="builder-remove-spell" data-spell-id="${escape(row.id)}" aria-label="Remove ${escape(ruleName(row))}">×</button></span>`).join('') || '<p class="muted">Your chosen spells will appear here.</p>'}</div><div class="builder-search-row">${field('Search spells',`<input type="search" data-builder-spell-query value="${escape(spellQuery)}" autocomplete="off">`)}${field('Spell level',`<select data-builder-spell-level>${selection.cantripLimit?option('0','Cantrips',spellKind==='cantrips'):''}${option('','All eligible spell levels',spellKind==='spells'&&spellLevel==='')}${levels.map(level=>option(level,'Level '+level,spellKind==='spells'&&String(level)===spellLevel)).join('')}</select>`)}</div><div id="builder-spell-results">${spellResults(derived)}</div>${selection.chosen.length?`<details class="builder-readied"><summary>${derived.casting.profile.preparationRequired?'Preparation':'Ready spells'} (${selection.chosen.filter(row=>row.prepared).length})</summary>${selection.chosen.map(row=>`<label class="check-label"><input type="checkbox" data-builder-spell-ready="${escape(row.id)}" ${row.prepared?'checked':''}>${escape(ruleName(row))}</label>`).join('')}</details>`:''}${selection.warnings.map(warning=>`<p class="muted">${escape(warning)}</p>`).join('')}</section>`;
    }
    function refreshSpellPicker() {
      const host=globalThis.document?.getElementById('builder-spell-results');
      if(host)host.innerHTML=spellResults(rules.derive(draft));else render();
    }

    function equipmentCategory(item) {
      const shelf = category => category === "weapons" ? "weapons" : category === "armor-shields" ? "armor" : ["consumables", "scrolls"].includes(category) ? "consumables" : "gear";
      if (item.section === "magic-items" && globalThis.MagicCategories) return shelf(globalThis.MagicCategories.category(item));
      if (item.section === "items" && globalThis.ItemViews) return shelf(globalThis.ItemViews.category(item));
      const category = globalThis.MagicCategories?.category(item);
      const type = String(item.details?.type || "").toLowerCase();
      const group = String(item.group || "").toLowerCase();
      if (category === "weapons" || item.details?.damage || /weapon|ammunition/.test(type)) return "weapons";
      if (category === "armor-shields" || item.details?.["AC bonus"] || /armor|armour|shield/.test(type + " " + group)) return "armor";
      if (["consumables","scrolls"].includes(category) || /potion|scroll|consumable|food|drink/.test(type + " " + group)) return "consumables";
      return "gear";
    }

    function matchingEquipment() {
      const words = itemQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return alphabetic(items.filter(item => (!itemCategory || equipmentCategory(item) === itemCategory) && words.every(word => `${item.name} ${item.group} ${item.details?.type || ""}`.toLowerCase().includes(word))));
    }

    function equipmentCount() {
      const count = matchingEquipment().length;
      return `${count} matching ${count === 1 ? "item" : "items"}`;
    }

    function equipmentComparison(entry,derived) {
      const profile=globalThis.MagicItems?.equipment(entry,rules.catalog) || entry;
      if(profile.details?.["Base AC"]===undefined && profile.details?.["AC bonus"]===undefined)return '';
      let candidate=copy(draft);
      candidate.inventory.push({id:'equipment-preview',name:entry.name,entryId:entry.entryId,quantity:1,equipped:false,notes:'',...(globalThis.MagicItems?.inventoryFields(entry) || {})});
      candidate=globalThis.CharacterEquipment.equip(candidate,candidate.inventory.length-1,true,rules.catalog);
      const current=derived || rules.derive(draft),proposed=rules.derive(candidate),summary=globalThis.CharacterEquipment.defenseSummary(proposed);
      return `<section class="equipment-comparison" aria-label="Defence if equipped"><p><strong>If equipped: AC ${proposed.armorClass}</strong> (current ${current.armorClass}) · Speed ${proposed.speed} ft · Maximum Block ${proposed.blockMaximum}</p><p>${escape(summary.calculation)}</p>${summary.penalty?`<p class="armor-penalty">${escape(summary.penalty)}</p>`:''}${globalThis.MagicItems?.requiresAttunement(entry)?'<p>Preview uses the mundane base until you attune this item in Your equipment.</p>':''}</section>`;
    }
    function equipmentPreview(derived) {
      const selected=items.find(item=>item.entryId===itemToAdd);
      if(!selected)return '<p>Select equipment to read its rules.</p>';
      const profile=globalThis.MagicItems?.equipment(selected,rules.catalog) || selected;
      const summary=[selected.group,profile.details?.damage,profile.details?.["Base AC"]!==undefined?`Base AC ${profile.details["Base AC"]}`:'',profile.details?.["AC bonus"]?`AC ${profile.details["AC bonus"]}`:''].filter(Boolean);
      const wearable=profile.details?.["Base AC"]!==undefined || profile.details?.["AC bonus"]!==undefined || !!profile.details?.damage;
      return `<h3>${escape(ruleName(selected))}</h3><p class="muted">${escape(summary.join(' · '))}</p>${equipmentComparison(selected,derived)}<div class="rule-body">${renderRule(selected.details)}</div><div class="entry-actions"><button type="button" id="builder-add-equipment" data-action="builder-add-item">Add to pack</button>${wearable?'<button type="button" class="primary" data-action="builder-add-equip">Add and equip</button>':''}</div>${lastAdded?`<p class="builder-added" role="status">${escape(lastAdded)}</p>`:''}`;
    }
    function equipmentResults(derived) {
      const matching=matchingEquipment();
      if(!matching.some(item=>item.entryId===itemToAdd))itemToAdd=matching[0]?.entryId || '';
      return `<p class="muted" id="builder-equipment-count">${equipmentCount()}</p><div class="builder-library"><div class="builder-option-list" id="builder-equipment-options" aria-label="Catalog equipment">${matching.slice(0,itemLimit).map(item=>`<button type="button" class="builder-option-card" data-action="builder-preview-item" data-entry-id="${escape(item.entryId)}" aria-pressed="${item.entryId===itemToAdd}"><strong>${escape(ruleName(item))}</strong><small>${escape(item.group)}</small></button>`).join('') || '<p class="muted">No matching equipment. Try another search or category.</p>'}${matching.length>itemLimit?'<button type="button" data-action="builder-more-items">Show more equipment</button>':''}</div><aside class="builder-option-preview" id="builder-equipment-preview" aria-label="Equipment details">${equipmentPreview(derived)}</aside></div>`;
    }
    function refreshEquipmentPicker() {
      const host=globalThis.document?.getElementById('builder-equipment-results');
      if(host)host.innerHTML=equipmentResults();else render();
    }
    function ownedEquipment() {
      const matching=draft.inventory.map((row,index)=>({row,index})).filter(({row})=>row.name.toLowerCase().includes(ownedQuery.toLowerCase())).sort((a,b)=>compareNames(a.row,b.row));
      const picked=matching.find(({row})=>row.id===focusedItem) || matching[0];
      if(picked)focusedItem=picked.row.id;
      let preview='<p>Choose equipment from the catalog to start your pack.</p>';
      if(picked) {
        const {row,index}=picked,entry=items.find(item=>item.entryId===row.entryId),profile=entry && (globalThis.MagicItems?.equipment(entry,rules.catalog) || entry),weapon=profile?.details?.damage || profile?.details?.["AC bonus"];
        const inherited=entry?.section==='magic-items' && globalThis.MagicItems?.inventoryBonus(entry,row);
        preview=`<h3>${escape(ruleName(row))}</h3>${grid(
          field('Equipped',`<input type="checkbox" data-builder-gear="equipped" data-builder-index="${index}"${row.equipped?' checked':''}>`)+
          (globalThis.MagicItems?.requiresAttunement(entry)?field('Attuned',`<input type="checkbox" data-builder-gear="attuned" data-builder-index="${index}"${row.attuned?' checked':''}>`):'')+
          field('Quantity',`<input type="number" min="0" value="${escape(row.quantity)}" data-builder-gear="quantity" data-builder-index="${index}">`)+
          (inherited?field('Bonus setting',`<select data-builder-gear="magicBonusMode" data-builder-index="${index}">${inherited.mode==='legacy'?option('','Keep saved bonus',true):''}${option('source','Follow source ('+inherited.sourceBonus+')',inherited.mode==='source')}${option('override','Use my bonus',inherited.mode==='override')}</select>`):'')+
          field('Magic bonus',`<input type="number" min="-100" max="100" value="${escape(inherited?inherited.value:row.magicBonus || 0)}" data-builder-gear="magicBonus" data-builder-index="${index}"${inherited?.mode==='source'?' disabled':''}>`)+
          (weapon?field('Weapon or shield training',`<select data-builder-gear="weaponTraining" data-builder-index="${index}">${option('','Use class and chosen groups',!row.weaponTraining)}${option('proficient','Proficient',row.weaponTraining==='proficient')}${option('untrained','Untrained',row.weaponTraining==='untrained')}</select>`)+field('Two-handed grip',`<input type="checkbox" data-builder-gear="twoHanded" data-builder-index="${index}"${row.twoHanded?' checked':''}>`)+field('Off-hand weapon',`<input type="checkbox" data-builder-gear="offHand" data-builder-index="${index}"${row.offHand?' checked':''}>`):'')
        )}<div class="rule-body">${entry?renderRule(entry.details):'<p class="muted">Custom equipment; review its effects on the sheet.</p>'}</div><button type="button" data-action="builder-remove-item" data-builder-index="${index}">Remove equipment</button>`;
      }
      return `<div class="builder-library"><div class="builder-option-list" aria-label="Your equipment">${matching.map(({row,index})=>`<button type="button" class="builder-option-card" data-action="builder-edit-item" data-item-id="${escape(row.id)}" aria-pressed="${row.id===focusedItem}"><strong>${escape(ruleName(row))}${row.quantity!==1?' × '+row.quantity:''}</strong><small>${row.equipped?'Equipped':'In pack'}${row.attuned?' · Attuned':''}</small></button>`).join('') || '<p class="muted">No equipment matches.</p>'}</div><aside class="builder-option-preview" aria-label="Owned equipment settings">${preview}</aside></div>`;
    }
    function equipmentDefenses(derived) {
      const summary=globalThis.CharacterEquipment.defenseSummary(derived);
      return `<section class="equipment-defence" aria-label="Current equipped defence" aria-live="polite"><div class="equipment-defence-values">${[["Armor Class",derived.armorClass],["Speed",derived.speed+" ft"],["Maximum Block",derived.blockMaximum],["Block check",signed(derived.blockCheck)]].map(([label,value])=>`<div><span>${escape(label)}</span><strong>${escape(value)}</strong></div>`).join('')}</div><p>${escape(summary.equipment)}</p>${summary.calculation?`<p class="armor-calculation">${escape(summary.calculation)}</p>`:''}${summary.penalty?`<p class="armor-penalty">${escape(summary.penalty)}</p>`:''}<details class="defence-breakdown"><summary>AC calculation & armor properties</summary><dl>${summary.ac.map(part=>`<div><dt>${escape(part.label)}</dt><dd>${signed(part.amount)}</dd></div>`).join('')}<div class="defence-total"><dt>Total AC</dt><dd>${derived.armorClass}</dd></div></dl>${summary.notes.map(note=>`<p>${escape(note)}</p>`).join('')}</details>${summary.warnings.map(note=>`<p class="source-warning">${escape(note)}</p>`).join('')}</section>`;
    }
    function equipmentStep(derived) {
      let html=`<section class="builder-equipment-picker"><h2>Equipment</h2>${equipmentDefenses(derived)}<div class="builder-spell-tabs" role="group" aria-label="Equipment views"><button type="button" data-action="builder-equipment-view" data-equipment-view="catalog" aria-pressed="${equipmentView==='catalog'}">Catalog</button><button type="button" data-action="builder-equipment-view" data-equipment-view="inventory" aria-pressed="${equipmentView==='inventory'}">Your equipment <strong>${draft.inventory.length}</strong></button></div>`;
      if(equipmentView==='catalog')html+=`${grid(field('Find equipment',`<input type="search" data-builder-item-query value="${escape(itemQuery)}" placeholder="Name or equipment type" autocomplete="off">`)+field('Category',`<select data-builder-item-category>${[['','All equipment'],['weapons','Weapons & ammunition'],['armor','Armor & shields'],['consumables','Consumables'],['gear','Other gear']].map(([value,label])=>option(value,label,itemCategory===value)).join('')}</select>`))}<div id="builder-equipment-results">${equipmentResults(derived)}</div>`;
      else html+=`${field('Search your equipment',`<input type="search" data-builder-owned-query value="${escape(ownedQuery)}" autocomplete="off">`)}<div id="builder-owned-results">${ownedEquipment()}</div>`;
      html+='</section>';
      if (weaponGroups.length) html += `<details><summary>Chosen weapon group proficiencies</summary><p class="muted">Select only the groups your class, ancestry or features grant. Fixed proficiencies already apply.</p>${grid(weaponGroups.map(group => `<label class="row"><input type="checkbox" data-builder-group="${escape(group)}"${draft.build.weaponGroups.includes(group) ? " checked" : ""}>${escape(group)}</label>`).join(""))}</details>`;
      return html;
    }

    function castingPreview(derived) {
      return (derived.castings || [derived.casting]).filter(casting=>casting?.profile).map(casting=>{
      const rows=casting.pools.map(pool=>`<li>${escape(pool.label)}: ${pool.max??'set maximum level on the Spells tab'}${pool.kind==='occult'?' at spell level '+pool.level:pool.kind==='full'&&pool.max!==null?' spell levels':''}</li>`).join('');
      return `<section class="list-card class-casting-preview"><h3>${escape(casting.className)} casting capacity</h3>${casting.maxCastLevel!==null?`<p>Maximum spell level ${casting.maxCastLevel}</p>`:''}<ul>${rows}</ul>${casting.needsMigration?'<p class="muted">Your manual trackers are preserved. Activate class slots on the Spells tab to use automatic tracking.</p>':''}</section>`;
      }).join('');
    }

    function rollContext(index) {
      const history=globalThis.CharacterState.classHistory(draft),id=history[index+1];
      if(draft.build.health.hpMode!=='rolled' || index<0 || index>=history.length-1)return null;
      const cls=classes.find(item=>item.id===id),sides=Number(cls?.hitDie?.match(/d(\d+)/i)?.[1]) || Number(selectedClass()?.hitDie?.match(/d(\d+)/i)?.[1]) || 1000;
      return {id,sides};
    }
    function pruneRollEdits() {
      for(const [index,pending] of pendingRolls){
        const current=rollContext(index);
        // Changed classes and removed rows must not adopt stale invalid text
        // or leave an invisible save gate behind.
        if(!current || current.id!==pending.id || current.sides!==pending.sides)pendingRolls.delete(index);
      }
    }
    function rollError(index) {
      const pending=pendingRolls.get(index);if(!pending)return '';
      const accepted=draft.build.health.rolls?.[index],kept=Number.isInteger(accepted) && accepted>=1 && accepted<=pending.sides;
      return `Level ${index+2}: ${pending.badInput?'Complete the number: enter':'Enter'} a whole number from 1 to ${pending.sides}, or choose Clear invalid roll. HP preview and recovery keep ${kept?'the last accepted roll of '+accepted:'the fixed average until a roll is recorded'}.`;
    }
    function refreshRollFeedback(index,target,wasInvalid) {
      const message=rollError(index),error=globalThis.document?.getElementById('builder-hp-roll-error-'+index),clear=globalThis.document?.getElementById('builder-hp-roll-clear-'+index),status=globalThis.document?.getElementById('builder-hp-roll-status');
      if(message){target.setAttribute?.('aria-invalid','true');target.setAttribute?.('aria-describedby','builder-hp-roll-error-'+index);}
      else {target.removeAttribute?.('aria-invalid');target.removeAttribute?.('aria-describedby');}
      if(error){error.textContent=message;error.hidden=!message;}
      if(clear)clear.hidden=!message;
      const announcement=message || (wasInvalid?`Level ${index+2} HP roll ${target.value===''?'cleared; the fixed average is used':'accepted'}.`:'');
      if(status && status.textContent!==announcement)status.textContent=announcement;
    }
    function updateRoll(index,target) {
      const current=rollContext(index);if(!current)return true;
      const raw=String(target.value ?? ''),value=Number(raw),wasInvalid=pendingRolls.has(index);
      if(target.validity?.badInput || raw!=='' && (!Number.isInteger(value) || value<1 || value>current.sides))pendingRolls.set(index,{...current,value:raw,badInput:!!target.validity?.badInput});
      else {pendingRolls.delete(index);setSlot(draft.build.health.rolls,index,raw===''?null:value,null);}
      refreshRollFeedback(index,target,wasInvalid);return true;
    }
    function rollField(index,derived,sides) {
      const history=globalThis.CharacterState.classHistory(draft),cls=classes.find(item=>item.id===history[index+1]),message=rollError(index),errorId='builder-hp-roll-error-'+index;
      const value=pendingRolls.get(index)?.value ?? draft.build.health.rolls?.[index] ?? '';
      const label=`Level ${index+2}${derived.classProgressions.length>1?' · '+(cls?.name || '')+' '+(cls?.hitDie || ''):''}`;
      return `<div>${field(label,textInput(`build.health.rolls.${index}`,value,'number',`id="builder-hp-roll-${index}" min="1" max="${Number(cls?.hitDie?.match(/d(\d+)/i)?.[1]) || sides}" inputmode="numeric"${message?` aria-invalid="true" aria-describedby="${errorId}"`:''}`)+`<small id="${errorId}" class="source-warning"${message?'':' hidden'}>${escape(message)}</small>`)}<button type="button" id="builder-hp-roll-clear-${index}" data-action="builder-clear-roll" data-builder-roll-index="${index}"${message?'':' hidden'}>Clear invalid roll</button></div>`;
    }

    function review(derived) {
      const health = draft.build.health, sides = Number(derived.cls?.hitDie?.match(/d(\d+)/i)?.[1]) || 1000;
      let html = `<p>Review ${escape(draft.name || "your character")} before saving. Unfinished selections can be saved and completed later.</p><div class="builder-preview">${grid([
        ["Maximum HP",derived.hpMaximum],["Armor Class",derived.armorClass],["Speed",`${derived.speed} ft`],["Maximum Block",derived.blockMaximum],["Block check",signed(derived.blockCheck)],["Proficiency",signed(derived.proficiency)]
      ].map(([label,value]) => `<div class="list-card"><span class="muted">${escape(label)}</span><p><strong>${escape(value)}</strong></p></div>`).join(""))}</div><p>${escape(derived.hpExplanation)}</p>`;
      let abilityWarning='';
      const scoreWork=draft.build.abilityScoreGeneration;
      if(scoreWork && scoreWork.method!=='manual'){
        const label=({'point-buy':'Point buy','standard-array':'Standard array','roll':'Roll'})[scoreWork.method];
        const proposal=globalThis.CharacterAbilityScores.preview(scoreWork,globalThis.RulesConfig.values.abilityScoreGeneration);
        const sameScores=values=>Object.keys(names).every(code=>proposal.scores[code]===values?.[code]);
        const applied=proposal.ready && scoreWork.applied?.method===scoreWork.method && sameScores(scoreWork.applied.scores) && sameScores(draft.abilities);
        const status=label+(applied?' base scores are applied.':proposal.ready?' proposal is ready but has not been applied.':' proposal is unfinished.');
        if(!applied)abilityWarning=status;
        html+=`<section class="list-card builder-review-abilities"><h3>Ability scores</h3><p>${escape(status)}</p>${!applied?'<p>Current base scores are kept until you use the proposal in Abilities.</p>':''}${proposal.errors.length?`<ul>${proposal.errors.map(error=>`<li>${escape(error)}</li>`).join('')}</ul>`:''}<button type="button" class="button button-quiet" data-action="builder-step" data-builder-step="Abilities">Review ability scores</button></section>`;
      }
      html += grid(field("HP after level 1",`<select data-builder-path="build.health.hpMode">${option("average","Fixed average",health.hpMode === "average")}${option("rolled","Recorded hit-die rolls",health.hpMode === "rolled")}${option("manual","Manual base HP",health.hpMode === "manual")}</select>`)+
        (health.hpMode === "manual" ? field("Base maximum HP",textInput("build.health.baseHP",health.baseHP,"number",'min="1"'),"Ancestry and feature HP bonuses are added to this base.") : "")+
        field("Rest dice maximum",`<output>${derived.restMaximum}</output>`,"Character level plus the selected bonuses.")+field("Rest dice table adjustment",textInput("build.health.restAdjustment",health.restAdjustment,"number",'min="-1000000" max="1000000"')));
      if (health.hpMode === "rolled" && draft.level > 1) html += `<fieldset><legend>Recorded ${escape(derived.classProgressions.length>1?"class hit-die":derived.cls?.hitDie || "hit die")} rolls</legend><p class="muted">Enter the die result before Constitution. Missing rolls use the fixed average in this preview.</p>${grid(Array.from({length:draft.level-1},(_,index) => rollField(index,derived,sides)).join(""))}<p id="builder-hp-roll-status" class="sr-only" role="status" aria-live="polite" aria-atomic="true">${[...pendingRolls.keys()].map(index=>escape(rollError(index))).join(' ')}</p></fieldset>`;
      html += `<p>Rest dice: ${(derived.restPools || []).map(pool=>escape(pool.label)+' '+pool.max+escape(pool.die)).join(' · ')}</p>`;
      html += castingPreview(derived);
      if(derived.progressionNotes?.length)html+=`<details class="builder-granted"><summary>Level-dependent feature rules (${derived.progressionNotes.length})</summary>${derived.progressionNotes.map(note=>`<h3>${escape(ruleName(note))}</h3><p>${escape(note.text)}</p>`).join('')}</details>`;
      const feats = derived.features.filter(feature=>feature.parent==='Feat');
      if(feats.length) html += `<h3>Chosen feats</h3>${feats.map(feat=>details(feat.name,feat.details)).join('')}`;
      const spellSelections=(derived.castings || [derived.casting]).filter(casting=>casting?.profile).map(casting=>({casting,selection:globalThis.CharacterCasting.spellSelection(draft,globalThis.CharacterCasting.classView(derived,casting.classId),rules.catalog)}));
      for(const {casting,selection} of spellSelections)html+=`<h3>${escape(casting.className)} chosen spells</h3><p>Cantrips ${selection.cantrips.length} / ${selection.cantripLimit} · ${casting.spellbookCount!==null?'Spellbook':'Spells'} ${selection.spells.length} / ${selection.spellLimit}</p><p>${selection.chosen.map(row=>escape(ruleName(row))+(row.prepared?'':' (not prepared)')).join(', ') || 'No class spells chosen.'}</p>`;
      const grantedSpells=derived.featPlan?.spells || [];
      if(grantedSpells.length)html+=`<h3>Granted spells</h3><ul>${grantedSpells.map(row=>`<li>${escape(ruleName(row))} · ${escape(derived.featPlan.sources.find(source=>source.id===row.featSource)?.name || 'Feature grant')}</li>`).join('')}</ul>`;
      html += `<h3>Equipped attacks</h3>${derived.attacks.length ? derived.attacks.map(attack => `<div class="list-card"><strong>${escape(ruleName(attack))}</strong><p>${escape(signed(attack.bonus))} to hit · ${escape(attack.damage)} · Block DC ${escape(attack.blockDC)}</p>${attack.notes ? `<p class="muted">${escape(attack.notes)}</p>` : ""}</div>`).join("") : '<p class="muted">No equipped weapon attacks yet.</p>'}`;
      const raceSkills = new Set((draft.build.raceSkills || []).filter(skill => (derived.raceSkillOptions || allSkills).includes(skill)));
      const castingWarnings=new Set(spellSelections.flatMap(({casting})=>casting.warnings || []));
      html += reviewChoices(derived);
      const warnings = [...new Set([abilityWarning,!derived.race ? "Choose an ancestry." : "",!derived.cls ? "Choose a class." : "",
        raceSkills.size < derived.raceSkillCount ? `${derived.race.name}: choose ${derived.raceSkillCount} ancestry skill${derived.raceSkillCount === 1 ? "" : "s"}.` : "",...derived.warnings.filter(warning=>!castingWarnings.has(warning)),...spellSelections.flatMap(({casting,selection})=>[...casting.warnings || [],...selection.warnings].map(warning=>casting.className+': '+warning))].filter(Boolean))];
      html += `<section class="list-card builder-review-warnings"><h3>${warnings.length ? "Selections to review" : "Before saving"}</h3>${warnings.length ? `<ul>${warnings.map(warning => `<li>${escape(warning)}</li>`).join("")}</ul>` : '<p>No incomplete selections were detected for the currently supported choices.</p>'}<p class="muted">Conditional abilities, active powers, prerequisites and spell costs still follow their rule descriptions. Apply effects that require a manual ruling on the sheet.</p></section>`;
      return html;
    }

    function focusedControl() {
      const doc=globalThis.document,node=doc?.activeElement;
      if(!node?.closest?.('.builder-flow, #dialog-footer') || !node.id && !Object.keys(node.dataset || {}).length)return null;
      return {node,id:node.id,tag:node.localName,data:Object.entries(node.dataset || {}),start:node.selectionStart,end:node.selectionEnd,direction:node.selectionDirection,scroll:doc.getElementById('editor-dialog')?.scrollTop};
    }
    function actionFocus(action,origin,derived) {
      if(!origin || globalThis.document?.activeElement!==origin)return null;
      const data=origin.dataset || {},more={'builder-more-options':'builder-preview-option','builder-more-spells':'builder-preview-spell','builder-more-items':'builder-preview-item'};
      let find;
      if(more[action]){
        const selector=`[data-action="${more[action]}"]`,count=origin.closest?.('.builder-option-list')?.querySelectorAll(selector).length || 0;
        find=doc=>doc.querySelector('.builder-option-list')?.querySelectorAll(selector)[count];
      } else {
        let match;
        if(action==='builder-choose-option')match={action:'builder-preview-option',optionId:data.optionId};
        if(action==='builder-remove-choice')match={action:'builder-preview-option',optionId:derived.choices.find(group=>group.id===data.choiceId)?.selectedSlots[Number(data.choiceSlot)]};
        if(action==='builder-learn-spell')match={action:'builder-preview-spell',entryId:data.entryId};
        if(action==='builder-remove-spell')match={action:'builder-preview-spell',entryId:draft.spells.find(row=>row.id===data.spellId)?.entryId};
        if(match && Object.values(match).every(Boolean))find=doc=>Array.from(doc.querySelectorAll('button')).find(node=>Object.entries(match).every(([key,value])=>node.dataset[key]===value));
        if(action==='builder-remove-item')find=doc=>Array.from(doc.querySelectorAll('[data-action="builder-edit-item"]')).find(node=>node.getAttribute('aria-pressed')==='true');
      }
      return {origin,find:doc=>find?.(doc) || doc.querySelector('[data-builder-task-heading]') || doc.querySelector('[data-builder-stage-heading]')};
    }
    function restoreFocus(saved,heading,fallback) {
      const doc=globalThis.document;
      if(!doc)return;
      let target=heading?doc.querySelector(heading) || doc.querySelector('[data-builder-stage-heading]'):saved && !saved.node.isConnected?(saved.id?doc.getElementById(saved.id):Array.from(doc.querySelectorAll('input,select,textarea,button')).find(node=>node.localName===saved.tag && saved.data.length===Object.keys(node.dataset || {}).length && saved.data.every(([key,value])=>node.dataset[key]===value))):null;
      let redirected=!!heading;
      if((!target || target.disabled || target.getAttribute?.('disabled')!=null) && fallback && saved?.node===fallback.origin){target=fallback.find(doc);redirected=true;}
      if(!target || target.disabled || target.getAttribute?.('disabled')!=null)return;
      target.focus(redirected?undefined:{preventScroll:true});
      if(!redirected && typeof saved.start==='number' && typeof saved.end==='number')target.setSelectionRange?.(saved.start,saved.end,saved.direction);
      if(!redirected && saved.scroll!==undefined)doc.getElementById('editor-dialog').scrollTop=saved.scroll;
    }
    function render(heading,snapshot,fallback) {
      if(!open || rendering)return;
      deferredRender=false;
      if(pointerRefresh!==null){globalThis.clearTimeout(pointerRefresh);pointerRefresh=null;}
      keyboardTransfer=false;
      if(focusRefresh!==null){globalThis.clearTimeout(focusRefresh);focusRefresh=null;}
      rendering=true;
      try {
      pruneRollEdits();
      const focus=focusedControl();
      const derived=snapshot || rules.derive(draft),flow=stages(derived);
      if(!flow.includes(stage))stage='Features';
      const step=flow.indexOf(stage),views={Ancestry:ancestry,Class:classStep,Abilities:abilitiesStep,Features:featuresStep,Spells:spellsStep,Feats:featsStep,Equipment:equipmentStep,Review:review};
      const nav=`<nav class="builder-steps row" aria-label="Character creation steps">${flow.map((name,index)=>`<button type="button" data-action="builder-step" data-builder-step="${name}"${name===stage?' aria-current="step"':''}>${index+1}. ${name}</button>`).join('')}</nav>`;
      show(`${step+1} of ${flow.length} · ${stage}`,`<div class="builder-flow">${nav}<progress value="${step+1}" max="${flow.length}" aria-label="Character creation progress">${step+1} of ${flow.length}</progress><h2 tabindex="-1" data-builder-stage-heading>${escape(stage)}</h2>${views[stage](derived)}</div>`,
        `<button type="button" data-action="builder-cancel">Cancel</button><button type="button" data-action="builder-back"${step===0?' disabled':''}>Back</button>${step<flow.length-1?'<button type="button" class="primary" data-action="builder-next">Next</button>':'<button type="button" class="primary" data-action="builder-finish">Save character</button>'}`);
      restoreFocus(focus,heading,fallback);
      } finally { rendering=false; }
      reportDraft();
    }

    function setPath(path, target) {
      const roll=path.match(/^build\.health\.rolls\.(\d+)$/);
      if(roll)return updateRoll(Number(roll[1]),target);
      const numeric = /^(?:level|abilities\.(?:str|dex|con|int|wis|cha)|build\.casting\.(?:maxSlotLevel|maxLearnLevel)|build\.health\.(?:baseHP|baseRestDice|restAdjustment|rolls\.\d+))$/;
      if (!/^(?:name|player|level|abilities\.(?:str|dex|con|int|wis|cha)|build\.(?:raceId|classId|backgroundId|archetypes\.\d+|casting\.(?:maxSlotLevel|maxLearnLevel)|health\.(?:hpMode|restMode|baseHP|baseRestDice|restAdjustment|rolls\.\d+)))$/.test(path)) return false;
      let value = numeric.test(path) ? Number(target.value) : String(target.value ?? "");
      if(path==='build.backgroundId') {
        const background=backgroundEntries().find(item=>item.id===value);
        if(value && !background)return true;
        draft.background=background?.name || '';
      }
      const archetypePath=path.match(/^build\.archetypes\.(\d+)$/);
      if(archetypePath){
        const owner=rules.derive(draft).classProgressions.find(row=>row.id===draft.build.classId),slots=owner?.cls.archetypeLevels?.filter(level=>level<=owner.level) || [],index=Number(archetypePath[1]);
        if(!owner || index>=slots.length || value && !archetypes.some(item=>item.id===value && globalThis.CharacterRules.archetypeFitsSlot(item,owner.cls,slots[index])))return true;
      }
      if (numeric.test(path) && (!Number.isInteger(value) || value < (path.endsWith("restAdjustment") ? -1000000 : path === "level" ? 1 : 0))) return true;
      if (/health\.rolls\./.test(path) && target.value === "") value = null;
      if (path === "level") value = Math.min(100,value);
      if(/^build\.casting\./.test(path) && (value>20 || value<(path.endsWith('maxSlotLevel')?1:0))) return true;
      const parts = path.split("."); let parent = draft;
      for (let index=0;index<parts.length-1;index++) {
        const key = parts[index];
        if (parent[key] === undefined) parent[key] = /^\d+$/.test(parts[index+1]) ? [] : {};
        parent = parent[key];
      }
      if(path==='build.classId' && draft.build.classId!==value){
        const old=draft.build.classId;if(value && (!classes.some(item=>item.id===value) || globalThis.CharacterState.classLevels(draft).some(owner=>owner.id===value)))return true;
        if(old){draft.build.classArchetypes[old]=draft.build.archetypes;draft.build.classSkills[old]=draft.build.skills;}
        const history=globalThis.CharacterState.classHistory(draft);
        draft.build.classOrder=value?history.map(id=>id===old?value:id):history.filter(id=>id!==old);
        if(!value && draft.build.classOrder.length){value=draft.build.classOrder[0];draft.level=draft.build.classOrder.length;}
        draft.build.archetypes=draft.build.classArchetypes[value] || [];draft.build.skills=draft.build.classSkills[value] || [];
      }
      if (Array.isArray(parent)) setSlot(parent,Number(parts.at(-1)),value,/health\.rolls\./.test(path) ? null : "");
      else parent[parts.at(-1)] = value;
      if (path === "build.classId") draft.className = selectedClass()?.name || "";
      if (path === "build.raceId") draft.ancestry = selectedRace()?.name || "";
      return true;
    }

    function update(target) {
      if (!open || !target?.dataset) return false;
      const data = target.dataset, index = Number(data.builderChoiceIndex);
      if(data.builderScoreMethod!==undefined || data.builderScoreValue!==undefined || data.builderScoreAssignment!==undefined){
        const generator=globalThis.CharacterAbilityScores,config=globalThis.RulesConfig.values.abilityScoreGeneration,work=draft.build.abilityScoreGeneration || {method:'manual'};
        if(data.builderScoreMethod!==undefined)draft.build.abilityScoreGeneration=generator.select(work,target.value,config);
        else if(data.builderScoreValue!==undefined)draft.build.abilityScoreGeneration=generator.setPointBuy(work,data.builderScoreValue,Number(target.value),config);
        else draft.build.abilityScoreGeneration=generator.assign(work,data.builderScoreAssignment,String(target.value || ''),config);
        return true;
      }
      if (data.builderPath !== undefined) return setPath(data.builderPath,target);
      if(data.builderClassTool!==undefined){if(rules.derive(draft).classProgressions.some(owner=>owner.id===data.builderClassTool && owner.training?.instrument))draft.build.classTools[data.builderClassTool]=String(target.value || '');return true;}
      if(data.builderAddClass!==undefined){
        if(classes.some(item=>item.id===target.value) && !globalThis.CharacterState.classLevels(draft).some(owner=>owner.id===target.value) && draft.level<100){draft.build.classOrder=[...globalThis.CharacterState.classHistory(draft),target.value];draft.level=draft.build.classOrder.length;}
        return true;
      }
      if(data.builderClassLevel!==undefined){
        const id=data.builderClassLevel,level=Number(target.value),history=globalThis.CharacterState.classHistory(draft),count=history.filter(value=>value===id).length;
        if(!count || !Number.isInteger(level) || level<1 || history.length+level-count>100)return true;
        let remove=count-level;for(let index=history.length-1;index>0 && remove>0;index--)if(history[index]===id){history.splice(index,1);remove--;}
        while(history.filter(value=>value===id).length<level)history.push(id);
        draft.build.classOrder=history;draft.level=history.length;return true;
      }
      if(data.builderClassHistory!==undefined){const slot=Number(data.builderClassHistory),history=globalThis.CharacterState.classHistory(draft);if(slot>0 && slot<history.length && globalThis.CharacterState.classLevels(draft).some(owner=>owner.id===target.value)){history[slot]=target.value;draft.build.classOrder=history;}return true;}
      if(data.builderClassArchetype!==undefined){const owner=rules.derive(draft).classProgressions.find(owner=>owner.id===data.builderClassArchetype),slots=owner?.cls.archetypeLevels?.filter(level=>level<=owner.level) || [];if(owner && index>=0 && index<slots.length && (!target.value || archetypes.some(item=>item.id===target.value && globalThis.CharacterRules.archetypeFitsSlot(item,owner.cls,slots[index]))))setSlot(draft.build.classArchetypes[owner.id] ||= [],index,target.value);return true;}
      if(data.builderCastingClass!==undefined){if(rules.derive(draft).castings.some(item=>item.classId===target.value)){(draft.build.casting ||= {}).classId=target.value;spellToAdd='';spellLevel='';spellQuery='';spellKind='spells';}return true;}
      if(data.builderFeatureQuery!==undefined) {featureQuery=String(target.value || '');optionLimit=36;return true;}
      if(data.builderLocked!==undefined) {showLocked=!!target.checked;return true;}
      if(data.builderQualification!==undefined) {
        const label=data.builderQualification;
        if(qualificationLabels.includes(label)){
          draft.build.qualifications=[...draft.build.qualifications.filter(value=>value!==label),...(target.checked?[label]:[])];
          qualificationsOpen=true;
        }
        return true;
      }
      if(data.builderFeatChoice!==undefined){
        const d=rules.derive(draft),spec=d.featPlan?.specs[data.featId],choice=spec?.fields.find(field=>field.key===data.choiceKey),slot=Number(data.choiceSlot);
        if(choice && Number.isInteger(slot) && slot>=0 && slot<choice.count && (choice.type==='text' || !target.value || choice.options.some(item=>item.id===target.value))){
          const storage=choice.storageSlots?.[slot] ?? slot;
          globalThis.CharacterFeats?.recordUpgradeSources?.(draft,d);
          const decisions=draft.build.featChoices[data.featId] ||= {};
          setSlot(decisions[data.choiceKey] ||= [],storage,String(target.value || ''));
          if(choice.slotSources)setSlot(decisions[data.choiceKey+'-sources'] ||= [],storage,choice.slotSources[slot]);
        }return true;
      }
      if(data.builderSpellQuery!==undefined) {spellQuery=String(target.value || '');return true;}
      if(data.builderSpellLevel!==undefined) {spellKind=target.value==='0'?'cantrips':'spells';spellLevel=spellKind==='cantrips'?'':String(target.value || '');spellToAdd='';spellLimit=48;return true;}
      if(data.builderSpell!==undefined) {spellToAdd=String(target.value || '');return true;}
      if(data.builderSpellReady!==undefined) {const row=draft.spells.find(row=>row.id===data.builderSpellReady);if(row)row.prepared=!!target.checked;return true;}
      if (data.builderItemQuery !== undefined) { itemQuery=String(target.value || '');itemLimit=48;return true; }
      if(data.builderOwnedQuery!==undefined){ownedQuery=String(target.value || '');return true;}
      if (data.builderItemCategory !== undefined) { itemCategory = ["","weapons","armor","consumables","gear"].includes(target.value) ? target.value : "";itemLimit=48;return true; }
      if (data.builderItem !== undefined) { itemToAdd = items.some(item => item.entryId === target.value) ? target.value : ""; return true; }
      if (data.builderMode !== undefined || data.builderAbility !== undefined) {
        const id = data.builderMode ?? data.builderAbility, choice = selectedRace()?.abilityChoices?.find(item => item.id === id);
        if (!choice) return true;
        const saved = draft.build.abilityChoices[id] ||= {mode:0,values:[]};
        if (data.builderMode !== undefined) {
          const mode = Number(target.value);
          if (Number.isInteger(mode) && mode >= 0 && mode < [choice,...choice.alternatives || []].length) { saved.mode = mode; saved.values = []; }
        } else if (Number.isInteger(index) && index >= 0) {
          const mode = [choice,...choice.alternatives || []][saved.mode] || choice;
          if (index < mode.count && (!target.value || mode.options.includes(target.value))) setSlot(saved.values,index,target.value);
        }
        return true;
      }
      if (data.builderChoice !== undefined) {
        const choice = rules.derive(draft).choices.find(item => item.id === data.builderChoice);
        if (choice && Number.isInteger(index) && index >= 0 && index < choice.count && (!target.value || choice.options.some(item => item.id === target.value))) {
          if(choice.orderedSpellChoices){
            applyOrderedSpellChoice(choice,index,target.value);
            return true;
          }
          const candidate=copy(draft),values=candidate.build.choices[choice.id] ||= [];
          if(!choice.storageSlots) setSlot(values,index,target.value);
          else if(target.value){
            const slots=[...choice.selectedSlots];
            slots[index]=target.value;
            rules.rememberChoiceSlots(candidate.build.choices,choice,slots);
          } else if(choice.sourceSlots[index]>=0) setSlot(values,choice.sourceSlots[index],'');
          const checked=rules.derive(candidate).choices.find(item=>item.id===choice.id);
          if(!target.value || checked?.selectedSlots[index]===target.value) {
            draft=candidate;
            if(target.value===choice.featureId+':feat'){focusedTask=choice.featureId+':feat-choice';focusedOption='';featureQuery='';}
          }
        }
        return true;
      }
      if (data.builderSkills !== undefined) {
        if (["skills","raceSkills"].includes(data.builderSkills) && Number.isInteger(index) && index >= 0 && index < 100) setSlot(data.builderSkillClass?(draft.build.classSkills[data.builderSkillClass] ||= []):draft.build[data.builderSkills],index,target.value);
        return true;
      }
      if (data.builderGroup !== undefined) {
        if (weaponGroups.includes(data.builderGroup)) draft.build.weaponGroups = [...new Set([...draft.build.weaponGroups.filter(group => group !== data.builderGroup),...target.checked ? [data.builderGroup] : []])];
        return true;
      }
      if (data.builderGear !== undefined) {
        const row = draft.inventory[Number(data.builderIndex)], key = data.builderGear;
        if (!row) return true;
        if (key === "equipped") draft = globalThis.CharacterEquipment?.equip ? globalThis.CharacterEquipment.equip(draft,Number(data.builderIndex),target.checked,rules.catalog) : draft;
        else if (["twoHanded","offHand","attuned"].includes(key)) row[key] = !!target.checked;
        else if(key==='magicBonusMode' && ['source','override'].includes(target.value)){
          const entry=items.find(item=>item.entryId===row.entryId),bonus=globalThis.MagicItems.inventoryBonus(entry,row);
          row.magicBonus=target.value==='source'?bonus.sourceBonus:bonus.value;row.magicBonusMode=target.value;
        }
        else if (["quantity","magicBonus"].includes(key) && Number.isInteger(Number(target.value))) {row[key] = Number(target.value);if(key==='magicBonus')row.magicBonusMode='override';}
        else if (key === "weaponTraining" && ["","proficient","untrained"].includes(target.value)) row[key] = target.value;
        return true;
      }
      return false;
    }

    function start(character, fresh = false, position = {}) {
      clearPointer();pendingRolls.clear();
      qualificationsOpen=false;
      spellToAdd='';spellQuery='';spellLevel='';spellKind='spells';spellLimit=48;spellWorkspace='library';focusedTask='';focusedOption='';featureQuery='';optionLimit=36;showLocked=false;
      items=itemEntries();
      weaponGroups=[...new Set(items.flatMap(entry => {
        // Base weapon groups already come from ordinary equipment; magic collections group by rarity.
        const group=entry.section === "magic-items" ? entry.details?.weapon_group : entry.group;
        const profile=globalThis.MagicItems?.equipment(entry,rules.catalog) || entry;
        return group && profile.details?.damage && profile.details?.type ? [group] : [];
      }))].sort(compareText);
      draft = rules.enable(copy(character)); stage = position.stage || "Ancestry"; open = true; isNew = !!fresh; itemToAdd = ""; itemQuery = ""; itemCategory = "";equipmentView='catalog';itemLimit=48;focusedItem='';ownedQuery='';lastAdded='';spellToAdd='';spellQuery='';spellLevel='';spellKind='spells';spellLimit=48;spellWorkspace='library';focusedTask='';focusedOption='';featureQuery='';showLocked=false;optionLimit=36;globalThis.CharacterFeats?.recordUpgradeSources?.(draft,rules.derive(draft));render(); return true;
    }
    function cancel() { if (!open) return false; clearPointer();pendingRolls.clear();open = false; draft = null; onCancel(); return true; }
    function handleInput(target) {
      if(rendering)return true;
      const handled = update(target);
      if(handled && target.dataset.builderFeatureQuery!==undefined) {
        render();
      }
      if(handled && target.dataset.builderSpellQuery!==undefined) refreshSpellPicker();
      if(handled && target.dataset.builderItemQuery!==undefined)refreshEquipmentPicker();
      if(handled && target.dataset.builderOwnedQuery!==undefined){const host=globalThis.document?.getElementById('builder-owned-results');if(host)host.innerHTML=ownedEquipment();else render();}
      if(handled)reportDraft();
      return handled;
    }
    function handleChange(target) {
      // Replacing a focused control can synchronously commit its pending change.
      // Consume that outgoing event before it can update the draft or render again.
      if(rendering)return true;
      const handled = update(target);
      // Blur can run in the middle of a pointer gesture or Tab focus transfer.
      // Capture the value now and keep the incoming control attached until the
      // gesture ends. A button's action consumes the pending refresh itself.
      if(handled && (activePointer!==null || keyboardTransfer)){deferredRender=true;reportDraft();return true;}
      if(handled && ['builderSpell','builderSpellQuery'].some(key=>target.dataset[key]!==undefined)) {refreshSpellPicker();reportDraft();return true;}
      if (handled && ["builderItem", "builderItemQuery", "builderItemCategory"].some(key => target.dataset[key] !== undefined)) refreshEquipmentPicker();
      else if (handled) render();
      if(handled)reportDraft();
      return handled;
    }
    function handleAction(action, target) {
      if (!open || !action?.startsWith("builder-")) return false;
      if (action === "builder-cancel") return cancel();
      if(['builder-score-apply','builder-score-roll','builder-score-reset'].includes(action)){
        const generator=globalThis.CharacterAbilityScores,config=globalThis.RulesConfig.values.abilityScoreGeneration,work=draft.build.abilityScoreGeneration || {method:'manual'};
        if(action==='builder-score-apply'){if(generator.preview(work,config).ready)draft=generator.apply(draft,work,config);}
        else if(action==='builder-score-roll')draft.build.abilityScoreGeneration=generator.roll(work,config);
        else draft.build.abilityScoreGeneration=generator.reset(work,config);
        render();return true;
      }
      pruneRollEdits();
      if(action==='builder-clear-roll'){
        const index=Number(target?.dataset?.builderRollIndex);
        if(!pendingRolls.has(index))return true;
        pendingRolls.delete(index);setSlot(draft.build.health.rolls,index,null,null);
        render(`[data-builder-path="build.health.rolls.${index}"]`);return true;
      }
      const derived=rules.derive(draft),flow=stages(derived),step=flow.indexOf(stage),previousTask=focusedTask;
      const focusFallback=actionFocus(action,target,derived);
      // These actions change only the displayed workspace. Share this action's
      // current calculation with rendering, never with a later input or action.
      const presentation=['builder-task','builder-preview-option','builder-more-options','builder-more-spells','builder-more-items','builder-preview-item','builder-edit-item','builder-equipment-view','builder-next-choice','builder-review-choice','builder-spell-workspace','builder-spell-kind','builder-preview-spell','builder-next','builder-back','builder-step'].includes(action);
      if(action==='builder-task') {focusedTask=target.dataset.taskId;focusedOption='';featureQuery='';optionLimit=36;}
      else if(action==='builder-remove-class'){const history=globalThis.CharacterState.classHistory(draft).filter(id=>id!==target.dataset.classId);if(target.dataset.classId!==draft.build.classId && history.length){draft.build.classOrder=history;draft.level=history.length;}}
      else if(action==='builder-preview-option')focusedOption=target.dataset.optionId;
      else if(action==='builder-more-options')optionLimit+=36;
      else if(action==='builder-more-spells')spellLimit+=48;
      else if(action==='builder-more-items')itemLimit+=48;
      else if(action==='builder-preview-item'){itemToAdd=target.dataset.entryId;lastAdded='';}
      else if(action==='builder-edit-item')focusedItem=target.dataset.itemId;
      else if(action==='builder-equipment-view')equipmentView=target.dataset.equipmentView==='inventory'?'inventory':'catalog';
      else if(action==='builder-next-choice') {
        const entries=completionTasks(derived,stage==='Feats',stage==='Spells' && spellWorkspace==='upgrades'),index=entries.findIndex(entry=>entry.task.id===focusedTask),ordered=[...entries.slice(index+1),...entries.slice(0,index+1)],next=ordered.find(entry=>entry.pending);
        if(!next)return true;
        focusedTask=next.task.id;focusedOption=next.details[0]?.optionId || '';featureQuery='';optionLimit=36;
      }
      else if(action==='builder-review-choice') {
        const entries=[...completionTasks(derived),...completionTasks(derived,false,true),...completionTasks(derived,true)];
        const entry=entries.find(entry=>entry.stage===target.dataset.builderStage && entry.task.id===target.dataset.taskId);
        const detail=target.dataset.sourceId && entry?.details.find(detail=>detail.source.id===target.dataset.sourceId && (detail.optionId || '')===(target.dataset.optionId || ''));
        if(!entry || target.dataset.sourceId && !detail || !target.dataset.sourceId && !entry.picks)return true;
        stage=entry.stage;focusedTask=entry.task.id;focusedOption=detail?.optionId || '';featureQuery='';showLocked=false;optionLimit=36;
        if(stage==='Spells')spellWorkspace='upgrades';
      }
      else if(action==='builder-choose-option') {
        const group=rules.derive(draft).choices.find(group=>group.id===target.dataset.choiceId);
        const slots=group && rules.placeChoice(group,target.dataset.optionId);
        if(slots && group.orderedSpellChoices){
          const index=slots.findIndex((id,slot)=>id && id!==group.selectedSlots[slot]);
          applyOrderedSpellChoice(group,index,target.dataset.optionId);
        } else if(slots){
          const candidate=copy(draft);
          rules.rememberChoiceSlots(candidate.build.choices,group,slots);
          const checked=rules.derive(candidate).choices.find(item=>item.id===group.id);
          if(checked?.selected.length>=group.selected.length+1 && slots.every((id,index)=>!id || checked.selectedSlots[index]===id)){
            draft=candidate;
            if(target.dataset.optionId===group.featureId+':feat'){focusedTask=group.featureId+':feat-choice';focusedOption='';featureQuery='';}
          }
        }
      }
      else if(action==='builder-remove-choice') {
        const d=rules.derive(draft),group=d.choices.find(group=>group.id===target.dataset.choiceId),slot=Number(target.dataset.choiceSlot);
        if(group && Number.isInteger(slot) && slot>=0 && slot<group.count){
          if(group.orderedSpellChoices)applyOrderedSpellChoice(group,slot,'');
          else {
            const limit=slot>=group.baseCount?group.bonusSlots[slot-group.baseCount]:null;
            if(limit?.choiceKey && limit.autoSelect===group.selectedSlots[slot]){const saved=draft.build.featChoices[limit.source] ||= {};setSlot(saved[limit.choiceKey] ||= [],limit.choiceSlot ?? 0,'');}
            const origin=group.sourceSlots?.[slot] ?? slot;if(origin>=0 && draft.build.choices[group.id])draft.build.choices[group.id][origin]='';
          }
        }
      }
      else if(action==='builder-spell-workspace'){spellWorkspace=target.dataset.spellWorkspace==='upgrades'?'upgrades':'library';focusedTask='';focusedOption='';featureQuery='';}
      else if(action==='builder-spell-kind') {spellKind=target.dataset.spellKind==='cantrips'?'cantrips':'spells';spellLevel='';spellToAdd='';spellQuery='';spellLimit=48;}
      else if(action==='builder-preview-spell') {
        spellToAdd=target.dataset.entryId;const entry=globalThis.CharacterCasting.spellSelection(draft,derived,rules.catalog).eligible.find(entry=>globalThis.CharacterCasting.spellId(entry)===spellToAdd);
        if(entry)spellKind=globalThis.CharacterCasting.spellInfo(entry).cantrip?'cantrips':'spells';
      }
      else if (action === "builder-next") stage=flow[Math.min(flow.length-1,step+1)];
      else if (action === "builder-back") stage=flow[Math.max(0,step-1)];
      else if (action === "builder-step") {
        const value=target?.dataset?.builderStep;
        if(flow.includes(value))stage=value;
        else if(Number.isInteger(Number(value)) && Number(value)>=0 && Number(value)<flow.length)stage=flow[Number(value)];
      } else if (action === "builder-add-item" || action === "builder-add-equip") {
        const entry = items.find(item => item.entryId === itemToAdd);
        if(entry){const row={id:uid(),name:entry.name,entryId:entry.entryId,quantity:1,equipped:false,notes:'',...(globalThis.MagicItems?.inventoryFields(entry) || {})};draft.inventory.push(row);focusedItem=row.id;
          if(action==='builder-add-equip')draft=globalThis.CharacterEquipment.equip(draft,draft.inventory.length-1,true,rules.catalog);
          lastAdded=entry.name+(action==='builder-add-equip'?' equipped.':' added to pack. Equip it in Your equipment to apply its effects.');}
      } else if(action==='builder-add-spell' || action==='builder-learn-spell') {
        if(action==='builder-learn-spell')spellToAdd=target.dataset.entryId;
        const derived=rules.derive(draft),casting=globalThis.CharacterCasting;
        const selection=casting.spellSelection(draft,derived,rules.catalog),entry=selection.eligible.find(entry=>casting.spellId(entry)===spellToAdd);
        if(entry && !selection.chosen.some(row=>row.entryId===spellToAdd)) {
          if(!casting.spellLearningError(draft,derived,rules.catalog,entry)) {draft.spells.push({id:uid(),entryId:spellToAdd,name:entry.name,notes:'',prepared:true,classId:derived.casting.classId});spellToAdd='';}
        }
      } else if(action==='builder-remove-spell') {
        draft.spells=draft.spells.filter(row=>row.id!==target?.dataset?.spellId);
      } else if (action === "builder-remove-item") {
        const index = Number(target?.dataset?.builderIndex); if (Number.isInteger(index) && index >= 0 && index < draft.inventory.length) draft.inventory.splice(index,1);
      } else if (action === "builder-finish") {
        if(stage!=='Review')return true;
        if(pendingRolls.size){const index=Math.min(...pendingRolls.keys());render(`[data-builder-path="build.health.rolls.${index}"]`,derived);return true;}
        const result = rules.reconcile(copy(draft)); if(isNew){result.restDice.current=result.restDice.max;if(result.restDice.pools.length)globalThis.CharacterState.syncRestDice(result,result.restDice.pools);}clearPointer();open = false; draft = null; onFinish(result,isNew); return true;
      } else return false;
      const heading=['builder-next','builder-back','builder-step'].includes(action)?'[data-builder-stage-heading]':['builder-task','builder-next-choice','builder-review-choice','builder-spell-workspace'].includes(action) || focusedTask!==previousTask?'[data-builder-task-heading]':null;
      render(heading,presentation?derived:undefined,focusFallback); return true;
    }
    return Object.freeze({start,handleInput,handleChange,handleAction,handlePointerDown,handlePointerEnd,handleKeyDown,isOpen:() => open,cancel});
  }
  globalThis.CharacterBuilder = Object.freeze({create});
})();
