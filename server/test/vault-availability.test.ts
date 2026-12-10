import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express from 'express';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'wo-vault-availability-'));
const vault = path.join(tmp, 'mounted');
const absent = path.join(tmp, 'disconnected');
Object.assign(process.env, { VAULT_PATH: vault, DATA_DIR: path.join(tmp, 'data'), GIT_ALLOW_PROTOCOL: 'file' });
const { filesRouter } = await import('../src/routes/files.js');
const { settingsRouter } = await import('../src/routes/settings.js');
const { gitRouter } = await import('../src/routes/git.js');
const { errorHandler } = await import('../src/middleware/error.js');
const { issueToken } = await import('../src/services/auth.js');
const { getSettings, updateSettings } = await import('../src/services/settings.js');
let url: string, token: string, server: http.Server;
before(async () => {
  await fs.mkdir(vault);
  await updateSettings(s => { s.git.enabled = true; });
  token = await issueToken();
  const app = express();
  app.use(express.json());
  app.use('/files', filesRouter);
  app.use('/git', gitRouter);
  app.use('/settings', settingsRouter);
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  url = `http://127.0.0.1:${addr.port}`;
});
after(async () => {
  if (server) await new Promise<void>(r => server.close(() => r()));
  await fs.rm(tmp, { force: true, recursive: true });
});

const api = (route: string, method = 'GET', data?: object) => fetch(url + route, {
  method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: data ? JSON.stringify(data) : undefined,
});

test('file tree, writes and history never re-create a disconnected vault for the next sync', async () => {
  // An explicitly provisioned empty folder is a legitimate new vault.
  assert.deepEqual((await (await api('/files')).json()).children, []);
  await fs.writeFile(path.join(vault, 'kept.md'), 'original');
  await fs.rename(vault, absent);
  try {
    for (const [route, method, data] of [
      ['/git/status'], ['/files'], ['/files/content?path=kept.md'], ['/git/log?path=kept.md'],
      ['/files/content', 'PUT', { path: 'nested/draft.md', content: 'not a new vault' }],
      ['/git/sync', 'POST'],
    ] as const) {
      assert.equal((await api(route, method, data)).status, 409, route);
      await assert.rejects(fs.stat(vault), { code: 'ENOENT' });
    }
    assert.equal((await getSettings()).vault.path, vault);
  } finally {
    await fs.rename(absent, vault);
  }
  assert.equal((await (await api('/files')).json()).children[0].path, 'kept.md');
  assert.equal(await fs.readFile(path.join(vault, 'kept.md'), 'utf8'), 'original');
});

test('settings accept an existing empty directory, not a blank or missing path', async () => {
  for (const candidate of ['', '   ', path.join(tmp, 'no-such-dir')]) {
    assert.equal((await api('/settings', 'PUT', { vault: { path: candidate } })).status, 400);
    assert.equal((await getSettings()).vault.path, vault);
  }
  const fresh = path.join(tmp, 'new-empty-vault');
  await fs.mkdir(fresh);
  try {
    assert.equal((await api('/settings', 'PUT', { vault: { path: fresh } })).status, 200);
    assert.deepEqual((await (await api('/files')).json()).children, []);
  } finally {
    await updateSettings(s => { s.vault.path = vault; });
  }
});

test('a restart with persisted settings and a missing mount refuses before indexing or initializing Git', async () => {
  const bootData = path.join(tmp, 'boot-data');
  const missing = path.join(tmp, 'missing-at-boot');
  await fs.mkdir(bootData);
  const settings = structuredClone(await getSettings());
  settings.vault.path = missing;
  await fs.writeFile(path.join(bootData, 'settings.json'), JSON.stringify(settings));
  const entry = fileURLToPath(new URL('../src/index.ts', import.meta.url));
  await assert.rejects(promisify(execFile)(process.execPath, ['--import', 'tsx', entry], {
    env: { ...process.env, VAULT_PATH: vault, DATA_DIR: bootData, PORT: '0', HOST: '127.0.0.1' },
    cwd: path.dirname(entry), timeout: 15_000,
  }), (err: any) => {
    assert.equal(err.code, 1, err.stderr);
    assert.match(err.stderr, /Vault directory unavailable/);
    assert.doesNotMatch(err.stdout, /indexing vault/);
    return true;
  });
  await assert.rejects(fs.stat(missing), { code: 'ENOENT' });
});

test('DATA_DIR below a missing configured vault cannot recreate it during first boot', async () => {
  const missing = path.join(tmp, 'missing-vault-for-data');
  const entry = fileURLToPath(new URL('../src/index.ts', import.meta.url));
  await assert.rejects(promisify(execFile)(process.execPath, ['--import', 'tsx', entry], {
    env: { ...process.env, VAULT_PATH: missing, DATA_DIR: path.join(missing, '.app', 'data'), PORT: '0', HOST: '127.0.0.1' },
    cwd: path.dirname(entry), timeout: 15_000,
  }), (err: any) => err.code === 1 && /Restore the mount/.test(err.stderr));
  await assert.rejects(fs.stat(missing), { code: 'ENOENT' });
});
