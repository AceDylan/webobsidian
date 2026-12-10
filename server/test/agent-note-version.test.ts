import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

const testRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-agent-version-'));
const vaultRoot = path.join(testRoot, 'vault');
process.env.VAULT_PATH = vaultRoot;
process.env.DATA_DIR = path.join(testRoot, 'data');
process.env.WEBOBSIDIAN_TRUSTED_PROXY_SECRET = 'version-route-test';
process.env.WEBOBSIDIAN_TRUSTED_PROXY_ADDRESS = '127.0.0.1';

const { agentRouter } = await import('../src/routes/agent.js');
const { filesRouter } = await import('../src/routes/files.js');
const { errorHandler } = await import('../src/middleware/error.js');
const { createKey } = await import('../src/services/apikeys.js');

let server: http.Server;
let baseUrl: string;
let key: string;

before(async () => {
  await fs.mkdir(vaultRoot);
  key = (await createKey('agent-version-test', ['read', 'write'])).raw;
  const app = express();
  app.use(express.json());
  app.use('/api/v1', agentRouter);
  app.use('/api/files', filesRouter);
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  await fs.rm(testRoot, { recursive: true, force: true });
});

async function request(url: string, method: string, payload?: unknown) {
  const response = await fetch(baseUrl + url, {
    method,
    headers: {
      ...(url.startsWith('/api/v1/') ? { authorization: `Bearer ${key}` } : { 'x-webobsidian-proxy-auth': 'version-route-test' }),
      'content-type': 'application/json',
    },
    body: payload === undefined ? undefined : JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

test('public health positively advertises create-only and versioned PUT semantics', async () => {
  const response = await fetch(baseUrl + '/api/v1/health');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).capabilities.conditionalNoteWrites, true);
});

test('agent and web editor share one editing base; after a conflict re-read and merge', async () => {
  const rel = 'shared.md';
  const note = '/api/v1/notes/' + rel;
  await fs.writeFile(path.join(vaultRoot, rel), '# Shared\nInitial');
  const opened = await request(note, 'GET');
  assert.equal(opened.status, 200);
  assert.equal(opened.body.content, '# Shared\nInitial');
  assert.equal(typeof opened.body.version, 'string');
  assert.ok(opened.body.version);
  const web = await request('/api/files/content', 'PUT', {
    path: rel, content: '# Shared\nMobile edit', expectedVersion: opened.body.version,
  });
  assert.equal(web.status, 200);
  const stale = await request(note, 'PUT', { content: 'Old agent draft', expectedVersion: opened.body.version });
  assert.equal(stale.status, 409);
  const fresh = await request(note, 'GET');
  assert.equal(fresh.body.content, '# Shared\nMobile edit');
  assert.equal(fresh.body.version, web.body.version);
  const merged = await request(note, 'PUT', { content: fresh.body.content + '\nAgent edit', expectedVersion: fresh.body.version });
  assert.equal(merged.status, 200);
  assert.notEqual(merged.body.version, fresh.body.version);
  const current = await request('/api/files/content?path=' + rel, 'GET');
  assert.equal(current.body.version, merged.body.version);
  assert.equal(current.body.content, '# Shared\nMobile edit\nAgent edit');
});

test('two replacements from the same version publish exactly one revision', async () => {
  await fs.writeFile(path.join(vaultRoot, 'race.md'), 'original');
  const note = '/api/v1/notes/race.md';
  const { body: { version } } = await request(note, 'GET');
  const drafts = ['first draft', 'second draft'];
  const outcomes = await Promise.all(drafts.map(content => request(note, 'PUT', { content, expectedVersion: version })));
  assert.deepEqual(outcomes.map(r => r.status).sort(), [200, 409]);
  const winner = outcomes.findIndex(r => r.status === 200);
  const current = await request(note, 'GET');
  assert.equal(current.body.content, drafts[winner]);
  assert.equal(current.body.version, outcomes[winner].body.version);
});

test('versionless PUT creates only once even when creators race; retries never overwrite', async () => {
  const note = '/api/v1/notes/nested/new.md';
  assert.equal((await request(note, 'GET')).status, 404);
  const drafts = ['first note', 'second note'];
  const outcomes = await Promise.all(drafts.map(content => request(note, 'PUT', { content })));
  assert.deepEqual(outcomes.map(r => r.status).sort(), [200, 409]);
  const winner = outcomes.findIndex(r => r.status === 200);
  const retry = await request(note, 'PUT', { content: 'retry' });
  assert.equal(retry.status, 409);
  assert.match(retry.body.error, /expectedVersion/);
  const current = await request(note, 'GET');
  assert.equal(current.body.content, drafts[winner]);
  assert.equal(current.body.version, outcomes[winner].body.version);
});

test('a previously read version cannot resurrect a deleted note', async () => {
  const file = path.join(vaultRoot, 'deleted.md');
  await fs.writeFile(file, 'original');
  const note = '/api/v1/notes/deleted.md';
  const { body: { version } } = await request(note, 'GET');
  await fs.unlink(file);
  assert.equal((await request(note, 'PUT', { content: 'stale draft', expectedVersion: version })).status, 409);
  assert.equal((await request(note, 'GET')).status, 404);
});

test('invalid content and token types are rejected without mutating; explicit empty notes are valid', async () => {
  const note = '/api/v1/notes/empty.md';
  assert.equal((await request(note, 'PUT', {})).status, 400);
  assert.equal((await request(note, 'PUT', { content: 'bad', expectedVersion: null })).status, 400);
  assert.equal((await request(note, 'GET')).status, 404);
  const created = await request(note, 'PUT', { content: '' });
  assert.equal(created.status, 200);
  const expectedVersion = created.body.version;
  for (const invalid of [{ expectedVersion }, { content: false, expectedVersion }, { content: 'bad', expectedVersion: '' }]) {
    assert.equal((await request(note, 'PUT', invalid)).status, 400);
  }
  const untouched = await request(note, 'GET');
  assert.equal(untouched.body.version, expectedVersion);
  assert.equal(untouched.body.content, '');
});
