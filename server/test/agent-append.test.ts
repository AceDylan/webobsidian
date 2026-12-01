import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

// Agent API append (PATCH /api/v1/notes/*): concurrent appends never drop one another,
// and an Idempotency-Key makes a retried / doubled append land once.

const testRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-agent-append-'));
const vaultRoot = path.join(testRoot, 'vault');
process.env.VAULT_PATH = vaultRoot;
process.env.DATA_DIR = path.join(testRoot, 'data');

const { agentRouter } = await import('../src/routes/agent.js');
const { errorHandler } = await import('../src/middleware/error.js');
const { createKey } = await import('../src/services/apikeys.js');
const { updateSettings } = await import('../src/services/settings.js');
const { IdempotencyCache, cleanIdempotencyKey } = await import('../src/services/idempotency.js');

let server: http.Server;
let baseUrl = '';
let apiKey = '';
let otherKey = '';

before(async () => {
  await fs.mkdir(vaultRoot, { recursive: true });
  await updateSettings((d) => {
    d.api.rateLimitPerMin = 10_000;
  });
  apiKey = (await createKey('hub', ['read', 'write'])).raw;
  otherKey = (await createKey('other', ['read', 'write'])).raw;
  const app = express();
  app.use(express.json());
  app.use('/api/v1', agentRouter);
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await fs.rm(testRoot, { recursive: true, force: true });
});

async function append(note: string, text: string, opts: { key?: string; apiKey?: string } = {}) {
  const res = await fetch(`${baseUrl}/api/v1/notes/${note.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'PATCH',
    headers: {
      authorization: `Bearer ${opts.apiKey ?? apiKey}`,
      'content-type': 'application/json',
      ...(opts.key !== undefined ? { 'idempotency-key': opts.key } : {}),
    },
    body: JSON.stringify({ append: text }),
  });
  return { status: res.status, body: (await res.json()) as { ok?: boolean; size?: number; deduped?: boolean } };
}

const read = (note: string) => fs.readFile(path.join(vaultRoot, note), 'utf8');
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

test('concurrent appends without keys all land (no lost update)', async () => {
  const note = '收件箱/速记/并发.md';
  const lines = Array.from({ length: 24 }, (_, i) => `- quick note ${i}\n`);
  const results = await Promise.all(lines.map((l) => append(note, l)));
  assert(results.every((r) => r.status === 200 && r.body.ok === true && r.body.deduped === undefined));
  const text = await read(note);
  for (const l of lines) assert.equal(count(text, l), 1, l);
  assert.equal(text.length, lines.join('').length);
});

test('the same key arriving at once, or retried later, is written exactly once', async () => {
  const note = 'inbox/idem.md';
  await append(note, '# Inbox\n');
  const key = 'k3y_Abc-123';
  const results = await Promise.all(Array.from({ length: 6 }, () => append(note, '- buy milk\n', { key })));
  assert(results.every((r) => r.status === 200 && r.body.ok === true));
  assert.equal(results.filter((r) => r.body.deduped === true).length, 5);
  const retry = await append(note, '- buy milk\n', { key });
  assert.equal(retry.status, 200);
  assert.equal(retry.body.deduped, true);
  const text = await read(note);
  assert.equal(text, '# Inbox\n- buy milk\n');
  assert.equal(retry.body.size, text.length);
});

test('different keys with the same text are two appends; a key is scoped to the note and the API key', async () => {
  const note = 'inbox/same-text.md';
  await append(note, '- same\n', { key: 'first-key-1' });
  await append(note, '- same\n', { key: 'second-key-2' });
  assert.equal(await read(note), '- same\n- same\n');

  await append('inbox/other-note.md', '- same\n', { key: 'first-key-1' });
  assert.equal(await read('inbox/other-note.md'), '- same\n');

  const r = await append(note, '- same\n', { key: 'first-key-1', apiKey: otherKey });
  assert.equal(r.body.deduped, undefined);
  assert.equal(count(await read(note), '- same\n'), 3);
});

test('malformed keys count as no key', async () => {
  const note = 'inbox/bad-keys.md';
  for (const key of ['short', 'has space in it', 'x'.repeat(65), 'semi;colon;key']) {
    await append(note, '- a\n', { key });
    await append(note, '- a\n', { key });
  }
  assert.equal(count(await read(note), '- a\n'), 8);
});

test('appending to a note without a trailing newline starts a new line; a missing note is created', async () => {
  await fs.writeFile(path.join(vaultRoot, 'plain.md'), 'no newline');
  await append('plain.md', 'next', { key: 'plain-key-01' });
  assert.equal(await read('plain.md'), 'no newline\nnext');
  await append('created/new.md', 'hello');
  assert.equal(await read('created/new.md'), 'hello');
});

test('idempotency cache: bounded, expiring, validated keys', () => {
  let now = 0;
  const cache = new IdempotencyCache(3, 1000, () => now);
  cache.remember('a');
  cache.remember('b');
  cache.remember('c');
  cache.remember('d');
  assert.equal(cache.size, 3);
  assert.equal(cache.has('a'), false, 'oldest dropped over the cap');
  assert.equal(cache.has('d'), true);
  now = 1000;
  assert.equal(cache.has('b'), false, 'expired after the ttl');
  assert.equal(cleanIdempotencyKey('abcDEF12'), 'abcDEF12');
  assert.equal(cleanIdempotencyKey('abc'), null);
  assert.equal(cleanIdempotencyKey(undefined), null);
  assert.equal(cleanIdempotencyKey('a'.repeat(64)), 'a'.repeat(64));
  assert.equal(cleanIdempotencyKey('a'.repeat(65)), null);
});
