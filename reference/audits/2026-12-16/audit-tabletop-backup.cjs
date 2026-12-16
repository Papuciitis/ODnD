'use strict';

// Purely in-memory tabletop audit. Starts no server and writes no campaign data.
const path = require('node:path');
const fs = require('node:fs');
let root = __dirname;
while (!fs.existsSync(path.join(root, 'FOR_AI.md')) && path.dirname(root) !== root) root = path.dirname(root);
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const prototype = process.env.ODND_TABLETOP_PROJECT || path.join(root, '.task-tools', 'tabletop-prototype');
  const load = relative => import(pathToFileURL(path.join(prototype, relative)).href);
  const {RoomService, MemoryStore} = await load('tabletop/server/room-service.mjs');
  const {LIMITS} = await load('tabletop/shared/state.mjs');
  const service = new RoomService(new MemoryStore());
  const dm = await service.create('0123456789abcdef', 'Backup size audit', 'DM');
  const statblock = {
    type: 'monster', rules: 'R'.repeat(12000), notes: 'N'.repeat(4000),
    attacks: Array.from({length: 48}, (_, index) => ({name: 'Attack ' + index, damage: '1d6', notes: 'A'.repeat(800)})),
  };
  const command = {type: 'token.add', token: {name: 'Synthetic legal creature', kind: 'monster', statblock}};
  const commandBytes = Buffer.byteLength(JSON.stringify(command));
  assert(commandBytes < LIMITS.command, 'Each command must fit the normal transport limit');
  for (let index = 0; index < 36; index++) await service.command(dm.key, command);
  const backup = await service.exportCampaign(dm.key);
  const backupBytes = Buffer.byteLength(JSON.stringify(backup));
  assert(backupBytes > LIMITS.backup);
  let restoreError = '';
  try { await service.importCampaign(dm.key, backup); } catch (error) { restoreError = error.message; }
  assert.match(restoreError, /too large/);
  console.log('CONFIRMED: valid campaign export cannot be restored:', JSON.stringify({commandBytes, tokenCount: backup.scene.tokens.length, backupBytes, importLimit: LIMITS.backup, restoreError}));
})().catch(error => { console.error(error); process.exitCode = 1; });
