"use strict";

// References describe the current build; source files need no registration step.
(() => {
  const entryId=(section,entry)=>{
    if(entry.entryId)return entry.entryId;
    const id=entry.details?.id;
    return JSON.stringify(id!=null
      ? [section,section==='magic-items'?'':'id',String(id)]
      : [section,entry.group || '',entry.name]);
  };
  const label=record=>record?.displayName || record?.name || '';
  const groupLabel=record=>record?.displayLabel || record?.label || '';
  globalThis.RuleIdentity=Object.freeze({entryId,label,groupLabel});
})();
