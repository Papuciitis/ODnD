// Compact UTF-8 payloads share one capacity across the browser and both servers.
export const BACKUP_BYTES=32000000;
export const BACKUP_FILE_BYTES=BACKUP_BYTES*2;

export function campaignBackupJSON(backup,reserveBytes=0) {
  if(!Number.isSafeInteger(reserveBytes) || reserveBytes<0)throw new Error('Invalid backup capacity reservation.');
  const text=JSON.stringify(backup);
  if(new TextEncoder().encode(text).byteLength+reserveBytes>BACKUP_BYTES)throw new Error('This campaign exceeds the 32 MB backup limit.');
  return text;
}

// Older maps retain their image-space memory until reset. New maps use
// exactly one bit per square, including a partial square along either edge.
export function explorationSize(scene){
  if(scene.explorationTiles)return {width:Math.ceil(scene.width/scene.gridSize),height:Math.ceil(scene.height/scene.gridSize)};
  const scale=Math.min(1,512/Math.max(scene.width,scene.height));
  return {width:Math.ceil(scene.width*scale),height:Math.ceil(scene.height*scale)};
}
export function binaryString(bytes){
  let result='';
  for(let i=0;i<bytes.length;i+=8192)result+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return result;
}
// Little endian offset and length. Use 32-bit fields for masks larger
// than 64 KiB. Both endpoints know the byte count from the grid.
export const runFieldSize=length=>length>65535?4:2;
export function explorationDelta(packed,previous='') {
  if(typeof packed!=='string' || typeof previous!=='string' || packed.length>131072 || previous && previous.length!==packed.length)throw new TypeError('Use equally sized packed exploration masks.');
  const added=new Uint8Array(packed.length);let changed=false;
  for(let i=0;i<packed.length;i++){
    const value=packed.charCodeAt(i),old=previous?previous.charCodeAt(i):0;
    if(value>255 || old>255)throw new TypeError('Exploration masks must be binary strings.');
    const delta=value & ~old;added[i]=delta;changed ||= !!delta;
  }
  if(!changed)return null;
  const size=runFieldSize(packed.length),runs=new Uint8Array(packed.length),fields=new DataView(runs.buffer);
  let offset=0;
  for(let i=0;i<added.length;){
    if(!added[i]){i++;continue;}
    const start=i;while(i<added.length && added[i])i++;
    const length=i-start;
    if(offset+size*2+length>=packed.length)return {mask:btoa(packed)};
    for(const n of [start,length]){
      if(size===2)fields.setUint16(offset,n,true);else fields.setUint32(offset,n,true);
      offset+=size;
    }
    runs.set(added.subarray(start,i),offset);offset+=length;
  }
  return {runs:btoa(binaryString(runs.subarray(0,offset)))};
}

export async function readCampaignBackup(file) {
  // Allow whitespace in older, indented exports; the request uses compact JSON.
  if(file.size>BACKUP_FILE_BYTES)throw new Error('This backup file is too large.');
  const backup=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
  campaignBackupJSON(backup);
  return backup;
}
