// Compact UTF-8 payloads share one capacity across the browser and both servers.
export const BACKUP_BYTES=32000000;
export const BACKUP_FILE_BYTES=BACKUP_BYTES*2;

export function campaignBackupJSON(backup) {
  const text=JSON.stringify(backup);
  if(new TextEncoder().encode(text).byteLength>BACKUP_BYTES)throw new Error('This campaign exceeds the 32 MB backup limit.');
  return text;
}

export async function readCampaignBackup(file) {
  // Allow whitespace in older, indented exports; the request uses compact JSON.
  if(file.size>BACKUP_FILE_BYTES)throw new Error('This backup file is too large.');
  const backup=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
  campaignBackupJSON(backup);
  return backup;
}
