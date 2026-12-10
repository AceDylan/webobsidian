import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { promises as fs } from 'node:fs';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-history-'));
const vault = path.join(root, 'vault');
process.env.VAULT_PATH = vault;
process.env.DATA_DIR = path.join(root, 'data');
process.env.WEBOBSIDIAN_TRUSTED_PROXY_SECRET = 'offline-history-test';
process.env.WEBOBSIDIAN_TRUSTED_PROXY_ADDRESS = '127.0.0.1';
const { gitRouter } = await import('../src/routes/git.js');
const { fileVersion } = await import('../src/services/vault.js');
const { errorHandler } = await import('../src/middleware/error.js');

const note = 'notes/周报[1].md';
const empty = 'empty.md';
const missing = 'later.md';
const text = '\uFEFF \n# 笔记\r\n\r\n';
let hash = '';
const read = (p: string) => fs.readFile(path.join(vault, p), 'utf8');

before(async () => {
  await fs.mkdir(path.join(vault, 'notes'), { recursive: true });
  const git = (...args: string[]) => execFileSync('git', args, {
    cwd: vault, encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  git('init', '-q');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  for (const [p, content] of [[note, text], [empty, ''], ['周报[1].md', 'different note']]) {
    await fs.writeFile(path.join(vault, p), content);
  }
  await fs.writeFile(path.join(vault, 'nontext.md'), Buffer.from([0xff, 0xfe, 0x00]));
  await fs.writeFile(path.join(vault, 'lfs.md'), 'version https://git-lfs.github.com/spec/v1\noid sha256:' + 'a'.repeat(64) + '\nsize 100\n');
  await fs.writeFile(path.join(vault, 'race.md'), 'before');
  git('add', '--all');
  git('commit', '-qm', 'first note versions');
  hash = git('rev-parse', 'HEAD');
  for (const p of [note, empty, missing, 'nontext.md', 'lfs.md', 'race.md']) await fs.writeFile(path.join(vault, p), 'current');
  git('add', '--all');
  git('commit', '-qm', 'second note versions');
});
after(() => fs.rm(root, { force: true, recursive: true }));

// Exercise the mounted router (including session auth and JSON errors) without
// opening a socket or touching any real vault / Git remote.
function request(method: string, url: string, query: object = {}, body: object = {}) {
  return new Promise<{ status: number; data: any }>((resolve, reject) => {
    let status = 200;
    const res = {
      status(code: number) { status = code; return this; },
      json(data: unknown) { resolve({ status, data }); },
    } as Response;
    const req = { method, url, query, body, socket: { remoteAddress: '127.0.0.1' },
      headers: { 'x-webobsidian-proxy-auth': 'offline-history-test' } } as Request;
    gitRouter(req, res, err => err ? errorHandler(err, req, res, () => {}) : reject(new Error('unmatched route')));
  });
}

test('exact Git preview and restore use the chosen blob, not the posted body; preserve whitespace and UTF-8', async () => {
  const logs = await request('GET', '/log', { path: note });
  assert.equal(logs.status, 200);
  assert.equal(logs.data.commits.at(-1).hash, hash);
  const show = await request('GET', '/show', { hash, path: note });
  assert.deepEqual(show, { status: 200, data: { hash, path: note, content: text } });
  const originalVersion = await fileVersion(note);
  const restored = await request('POST', '/restore', {}, {
    hash, path: note, expectedVersion: originalVersion, content: 'must be ignored',
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.data.content, text);
  assert.equal(restored.data.version, await fileVersion(note));
  assert.notEqual(restored.data.version, originalVersion);
  assert.equal(await read(note), text);
  assert.equal(await read('周报[1].md'), 'different note');
});

test('a loaded empty blob is genuinely restorable; missing versions and paths never write', async () => {
  const before = await fileVersion(missing);
  const invalid = await request('GET', '/show', { hash, path: missing });
  assert.equal(invalid.status, 404);
  const refused = await request('POST', '/restore', {}, { hash, path: missing, expectedVersion: before });
  assert.equal(refused.status, 404);
  assert.equal(await fileVersion(missing), before);
  assert.equal(await read(missing), 'current');

  const ok = await request('POST', '/restore', {}, { hash, path: empty, expectedVersion: await fileVersion(empty) });
  assert.equal(ok.status, 200);
  assert.equal(await read(empty), '');
});

test('precondition is mandatory; reject a stale base, deleted note or unknown commit without changing the vault', async () => {
  const baseVersion = await fileVersion(note);
  await fs.writeFile(path.join(vault, note), 'newer editor');
  for (const [expectedVersion, status] of [[baseVersion, 409], [undefined, 400], ['', 400], [null, 400]]) {
    assert.equal((await request('POST', '/restore', {}, { hash, path: note, expectedVersion })).status, status);
    assert.equal(await read(note), 'newer editor');
  }
  const now = await fileVersion(note);
  assert.equal((await request('POST', '/restore', {}, { hash: '0'.repeat(40), path: note, expectedVersion: now })).status, 404);
  assert.equal(await fileVersion(note), now);
  await fs.unlink(path.join(vault, note));
  assert.equal((await request('POST', '/restore', {}, { hash, path: note, expectedVersion: now })).status, 409);
  await assert.rejects(read(note), { code: 'ENOENT' });
});


test('non-text historical content and LFS pointer versions are not saved over current text', async () => {
  for (const path of ['nontext.md', 'lfs.md']) {
    const version = await fileVersion(path);
    const body = { hash, path, expectedVersion: version };
    assert.equal((await request('GET', '/show', { hash, path })).status, 415);
    assert.equal((await request('POST', '/restore', {}, body)).status, 415);
    assert.equal(await read(path), 'current');
    assert.equal(await fileVersion(path), version);
  }
});

test('two restores from a shared opening version cannot both succeed', async () => {
  const path = 'race.md';
  const body = { path, hash, expectedVersion: await fileVersion(path) };
  const pair = await Promise.all([request('POST', '/restore', {}, body), request('POST', '/restore', {}, body)]);
  assert.deepEqual(pair.map(r => r.status).sort(), [200, 409]);
  assert.equal(await read(path), 'before');
});
