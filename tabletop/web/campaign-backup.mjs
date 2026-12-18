// Compact UTF-8 payloads share one capacity across the browser and both servers.
export const BACKUP_BYTES=32000000;
export const BACKUP_FILE_BYTES=BACKUP_BYTES*2;

export function campaignBackupJSON(backup,reserveBytes=0) {
  if(!Number.isSafeInteger(reserveBytes) || reserveBytes<0)throw new Error('Invalid backup capacity reservation.');
  const text=JSON.stringify(backup);
  if(new TextEncoder().encode(text).byteLength+reserveBytes>BACKUP_BYTES)throw new Error('This campaign exceeds the 32 MB backup limit.');
  return text;
}

// Binary strings contain packed little-endian pixel bits. A sparse stream is
// repeated uint16LE byte offset, uint16LE length, then that run's added bits.
export function explorationDelta(packed,previous='') {
  if(typeof packed!=='string' || typeof previous!=='string' || packed.length>32768 || previous && previous.length!==packed.length)throw new TypeError('Use equally sized packed exploration masks.');
  const added=[];let changed=false;
  for(let i=0;i<packed.length;i++){
    const value=packed.charCodeAt(i),old=previous?previous.charCodeAt(i):0;
    if(value>255 || old>255)throw new TypeError('Exploration masks must be binary strings.');
    const delta=value & ~old;added.push(delta);changed ||= !!delta;
  }
  if(!changed)return null;
  let runs='';
  for(let i=0;i<added.length;){
    if(!added[i]){i++;continue;}
    const start=i;while(i<added.length && added[i])i++;
    const length=i-start;runs+=String.fromCharCode(start&255,start>>8,length&255,length>>8)+added.slice(start,i).map(value=>String.fromCharCode(value)).join('');
    if(runs.length>=packed.length)return {mask:btoa(packed)};
  }
  return {runs:btoa(runs)};
}

export async function readCampaignBackup(file) {
  // Allow whitespace in older, indented exports; the request uses compact JSON.
  if(file.size>BACKUP_FILE_BYTES)throw new Error('This backup file is too large.');
  const backup=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
  campaignBackupJSON(backup);
  return backup;
}
