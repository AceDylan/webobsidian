import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

// Older or hand-edited settings.json files omit whole sections. Every missing field
// must still get its default (zod 4 needs `.prefault`, `.default({})` skips them),
// and nothing the user set may be lost or reset.
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-settings-'));
process.env.DATA_DIR = path.join(root, 'data');
process.env.VAULT_PATH = path.join(root, 'vault');
await fs.mkdir(process.env.VAULT_PATH, { recursive: true });
await fs.mkdir(process.env.DATA_DIR, { recursive: true });
const { SETTINGS_FILE } = await import('../src/config.js');
await fs.writeFile(SETTINGS_FILE, JSON.stringify({
  auth: { userPasswordHash: 'kept-hash', jwtSecret: 'kept-secret' },
  git: { enabled: true, remote: 'https://example.test/v.git' },
  ui: { theme: 'halo-dark', removedOption: true },
  api: { keys: [{ id: 'k1', name: 'hub', hash: 'h', prefix: 'wo_', createdAt: '2026-01-01' }] },
  legacyTopLevel: 1,
}));
const settings = await import('../src/services/settings.js');
after(() => fs.rm(root, { recursive: true, force: true }));

test('partial settings file keeps user values and fills every nested default', async () => {
  const s = await settings.loadSettings();
  assert.equal(s.auth.userPasswordHash, 'kept-hash');
  assert.equal(s.auth.jwtSecret, 'kept-secret');
  assert.equal(s.auth.passwordHash, '');
  assert.equal(s.git.enabled, true);
  assert.equal(s.git.branch, 'main');
  assert.equal(s.git.authorName, 'WebObsidian');
  assert.equal(s.git.intervalSec, 300);
  assert.ok(s.git.lfsPatterns.includes('*.pdf'));
  assert.equal(s.ui.theme, 'halo-dark');
  assert.equal(s.ui.defaultView, 'live');
  assert.equal(s.ui.effects, 'cinematic');
  assert.equal(s.vault.deleteMode, 'trash');
  assert.equal(s.vault.attachmentDir, 'attachments');
  assert.equal(s.search.fuzzy, 0.2);
  assert.equal(s.search.prefix, true);
  assert.equal(s.api.rateLimitPerMin, 120);
  assert.deepEqual(s.api.keys[0].scopes, ['read', 'search']);
  assert.equal(s.api.keys[0].lastUsed, null);
  assert.deepEqual(s.plugins, { enabled: [], installed: [] });
  assert.equal((s.ui as Record<string, unknown>).removedOption, undefined);
  assert.equal((s as Record<string, unknown>).legacyTopLevel, undefined);
});

test('updates validate and persist without dropping defaults', async () => {
  const s = await settings.updateSettings((d) => { d.search.fuzzy = 0.3; });
  assert.equal(s.search.fuzzy, 0.3);
  const onDisk = JSON.parse(await fs.readFile(SETTINGS_FILE, 'utf8'));
  assert.equal(onDisk.search.indexFrontmatter, true);
  assert.equal(onDisk.auth.userPasswordHash, 'kept-hash');
  await assert.rejects(settings.updateSettings((d) => { (d.ui as { theme: string }).theme = 'nope'; }));
  assert.equal((await settings.getSettings()).ui.theme, 'halo-dark');
});
