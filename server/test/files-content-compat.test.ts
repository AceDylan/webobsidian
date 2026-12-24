import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';

const testRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-files-route-'));
const vaultRoot = path.join(testRoot, 'vault');

process.env.VAULT_PATH = vaultRoot;
process.env.DATA_DIR = path.join(testRoot, 'data');
process.env.WEBOBSIDIAN_TRUSTED_PROXY_SECRET = 'route-test-secret';
process.env.WEBOBSIDIAN_TRUSTED_PROXY_ADDRESS = '127.0.0.1';

const { filesRouter } = await import('../src/routes/files.js');
const { errorHandler } = await import('../src/middleware/error.js');
const { buildFileIndex } = await import('../src/services/fileindex.js');

let server: http.Server;
let baseUrl = '';

function request(pathname: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${baseUrl}${pathname}`, {
    ...init,
    headers: {
      'x-webobsidian-proxy-auth': 'route-test-secret',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  });
}

before(async () => {
  await fs.mkdir(path.join(vaultRoot, 'nested'), { recursive: true });
  await fs.writeFile(path.join(vaultRoot, 'note.md'), 'initial');
  await fs.writeFile(path.join(vaultRoot, 'nested/image.bin'), Buffer.from([1, 2, 3]));
  await buildFileIndex();

  const app = express();
  app.use(express.json());
  app.use('/api/files', filesRouter);
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  assert(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  await fs.rm(testRoot, { recursive: true, force: true });
});

test('GET content returns 404 for unresolved missing text and binary paths', async () => {
  for (const missing of ['missing.md', 'missing.bin']) {
    const response = await request(`/api/files/content?path=${encodeURIComponent(missing)}`);
    assert.equal(response.status, 404, missing);
    assert.deepEqual(await response.json(), { error: 'Not found' });
  }
});

test('GET content still resolves an existing basename', async () => {
  const response = await request('/api/files/content?path=image.bin');
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from([1, 2, 3]));
});

test('text reads return a version and stale versioned writes return 409 without overwriting', async () => {
  const readResponse = await request('/api/files/content?path=note.md');
  assert.equal(readResponse.status, 200);
  const opened = (await readResponse.json()) as { content: string; version?: string };
  assert.equal(opened.content, 'initial');
  assert.equal(typeof opened.version, 'string');
  assert(opened.version);

  await fs.writeFile(path.join(vaultRoot, 'note.md'), 'external change');
  const staleResponse = await request('/api/files/content', {
    method: 'PUT',
    body: JSON.stringify({ path: 'note.md', content: 'stale editor', expectedVersion: opened.version }),
  });
  assert.equal(staleResponse.status, 409);
  assert.equal(await fs.readFile(path.join(vaultRoot, 'note.md'), 'utf8'), 'external change');

  const compatibleResponse = await request('/api/files/content', {
    method: 'PUT',
    body: JSON.stringify({ path: 'note.md', content: 'deliberate tokenless write' }),
  });
  assert.equal(compatibleResponse.status, 200);
  const compatible = (await compatibleResponse.json()) as { version?: string };
  assert.equal(typeof compatible.version, 'string');
  assert.equal(await fs.readFile(path.join(vaultRoot, 'note.md'), 'utf8'), 'deliberate tokenless write');
});

test('exact GET cannot open a different file through basename fallback', async () => {
  await fs.mkdir(path.join(vaultRoot, 'Archive'), { recursive: true });
  await fs.writeFile(path.join(vaultRoot, 'Archive/2026-12-10.md'), 'archive entry');
  await buildFileIndex();
  assert.equal((await request('/api/files/content?path=Daily%2F2026-12-10.md&exact=1')).status, 404);
  const fallback = await request('/api/files/content?path=2026-12-10.md');
  assert.equal((await fallback.json()).path, 'Archive/2026-12-10.md');
});

test('create-only POSTs return one winner, 409 for collisions, and the matching version', async () => {
  const rel = 'Daily/race.md';
  const values = ['writer one', 'writer two', 'writer three'];
  const responses = await Promise.all(values.map((content) => request('/api/files/content', {
    method: 'POST', body: JSON.stringify({ path: rel, content }),
  })));
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409, 409]);
  const read = await (await request('/api/files/content?exact=1&path=' + encodeURIComponent(rel))).json();
  const winner = responses.findIndex((r) => r.status === 201);
  assert.equal((await responses[winner].json()).version, read.version);
  assert.equal(read.content, values[winner]);
});

test('concurrent copies and folder pastes allocate unique names without replacing or merging', async () => {
  const from = 'test.file.bin';
  const bytes = Buffer.from([1, 0, 0xff, 0x88]);
  await fs.writeFile(path.join(vaultRoot, from), bytes);
  await fs.writeFile(path.join(vaultRoot, 'test.file copy.bin'), 'keep');
  const post = async (source: string, to: string) => {
    const r = await request('/api/files/copy', { method: 'POST', body: JSON.stringify({ from: source, to, numbered: true }) });
    assert.equal(r.status, 200);
    return (await r.json()).to as string;
  };
  const copies = await Promise.all(Array.from({ length: 5 }, () => post(from, from)));
  assert.deepEqual(copies.sort(), [1, 2, 3, 4, 5].map((n) => `test.file copy ${n}.bin`));
  for (const c of copies) assert.deepEqual(await fs.readFile(path.join(vaultRoot, c)), bytes);
  assert.equal(await fs.readFile(path.join(vaultRoot, 'test.file copy.bin'), 'utf8'), 'keep');
  const folder = 'Pasted/Folder';
  const folders = await Promise.all([post('nested', folder), post('nested', folder)]);
  assert.deepEqual(folders.sort(), [folder, folder + ' copy']);
  for (const c of folders) assert.deepEqual(await fs.readFile(path.join(vaultRoot, c, 'image.bin')), Buffer.from([1, 2, 3]));
});

test('rename rejects live targets including empty directories and races without losing either source', async () => {
  const move = (from: string, to: string) => request('/api/files/rename', { method: 'PATCH', body: JSON.stringify({ from, to }) });
  await fs.writeFile(path.join(vaultRoot, 'move a.md'), 'a');
  await fs.writeFile(path.join(vaultRoot, 'move b.md'), 'b');
  const dest = "nested/a (test) '1'.md";
  const rr = await Promise.all(['move a.md', 'move b.md'].map((from) => move(from, dest)));
  assert.deepEqual(rr.map((v) => v.status).sort(), [200, 409]);
  const aWon = rr[0].status === 200;
  assert.equal(await fs.readFile(path.join(vaultRoot, dest), 'utf8'), aWon ? 'a' : 'b');
  assert.equal(await fs.readFile(path.join(vaultRoot, aWon ? 'move b.md' : 'move a.md'), 'utf8'), aWon ? 'b' : 'a');
  const src = 'folder source';
  await fs.mkdir(path.join(vaultRoot, src));
  await fs.writeFile(path.join(vaultRoot, src, 'source.txt'), 'kept');
  await fs.mkdir(path.join(vaultRoot, 'empty destination'));
  const blocked = await move(src, 'empty destination');
  assert.equal(blocked.status, 409);
  assert.match((await blocked.json()).error, /already exists/);
  assert.equal(await fs.readFile(path.join(vaultRoot, src, 'source.txt'), 'utf8'), 'kept');
  assert.equal((await move(src, 'new folder')).status, 200);
  assert.equal(await fs.readFile(path.join(vaultRoot, 'new folder/source.txt'), 'utf8'), 'kept');
});

test('multipart upload stores the exact bytes under the folder and rejects bad forms', async () => {
  const bytes = Buffer.from([0, 255, 1, 2, 3, 10, 13, 0x89, 0x50]);
  const form = new FormData();
  form.append('dir', 'nested');
  form.append('file', new Blob([bytes]), 'Screenshot 2026-12-17.png');
  const up = (body: FormData) => fetch(`${baseUrl}/api/files/upload`, {
    method: 'POST', body, headers: { 'x-webobsidian-proxy-auth': 'route-test-secret' },
  });
  const res = await up(form);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, path: 'nested/Screenshot 2026-12-17.png', size: bytes.length });
  assert.deepEqual(await fs.readFile(path.join(vaultRoot, 'nested/Screenshot 2026-12-17.png')), bytes);

  const noFile = new FormData();
  noFile.append('dir', 'nested');
  assert.equal((await up(noFile)).status, 400);

  const wrongField = new FormData();
  wrongField.append('attachment', new Blob([bytes]), 'x.png');
  assert.ok((await up(wrongField)).status >= 400);
  await assert.rejects(fs.stat(path.join(vaultRoot, 'x.png')));
});

test('multipart upload keeps non-ASCII file names (UTF-8, not latin1)', async () => {
  const up = (body: FormData) => fetch(`${baseUrl}/api/files/upload`, {
    method: 'POST', body, headers: { 'x-webobsidian-proxy-auth': 'route-test-secret' },
  });
  const cases = [
    { name: '会议 纪要（终稿）📎.pdf', bytes: Buffer.from('中文附件 bytes \u0000\u00ff', 'utf8') },
    { name: 'Plain Report v2.txt', bytes: Buffer.from('plain ascii') },
  ];
  for (const { name, bytes } of cases) {
    const form = new FormData();
    form.append('dir', 'nested');
    form.append('file', new Blob([bytes]), name);
    const res = await up(form);
    assert.equal(res.status, 200, name);
    assert.deepEqual(await res.json(), { ok: true, path: `nested/${name}`, size: bytes.length });
    assert.ok((await fs.readdir(path.join(vaultRoot, 'nested'))).includes(name), name);
    assert.deepEqual(await fs.readFile(path.join(vaultRoot, 'nested', name)), bytes);
    const read = await request(`/api/files/content?exact=1&path=${encodeURIComponent(`nested/${name}`)}`);
    assert.equal(read.status, 200, name);
  }
});

test('two pasted images of the same name are both kept and the answer names the stored file', async () => {
  const upload = async (byte: number) => {
    const form = new FormData();
    form.append('dir', 'attachments');
    form.append('file', new Blob([Buffer.from([byte])]), 'image.png');
    const response = await fetch(`${baseUrl}/api/files/upload`, {
      method: 'POST', headers: { 'x-webobsidian-proxy-auth': 'route-test-secret' }, body: form,
    });
    assert.equal(response.status, 200);
    return ((await response.json()) as { path: string }).path;
  };
  assert.equal(await upload(1), 'attachments/image.png');
  assert.equal(await upload(2), 'attachments/image 1.png');
  for (const [name, byte] of [['image.png', 1], ['image 1.png', 2]] as const) {
    const got = await request(`/api/files/content?path=${encodeURIComponent(`attachments/${name}`)}`);
    assert.deepEqual(Buffer.from(await got.arrayBuffer()), Buffer.from([byte]));
  }
});
