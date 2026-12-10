import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { after, before, test } from 'node:test';
import http from 'node:http';
import express from 'express';

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'wo-rename-review-'));
const vaultRoot = path.join(tmp, 'vault');
Object.assign(process.env, { VAULT_PATH: vaultRoot, DATA_DIR: path.join(tmp, 'data'),
  WEBOBSIDIAN_TRUSTED_PROXY_SECRET: 'rename-fixture', WEBOBSIDIAN_TRUSTED_PROXY_ADDRESS: '127.0.0.1' });
const { filesRouter } = await import('../src/routes/files.js');
const { errorHandler } = await import('../src/middleware/error.js');
const { previewRenameLinks, confirmRenameLinks } = await import('../src/services/renamelinks.js');

const put = async (p: string, s: string) => {
  await fs.mkdir(path.join(vaultRoot, path.dirname(p)), { recursive: true });
  await fs.writeFile(path.join(vaultRoot, p), s);
};
const read = (p: string) => fs.readFile(path.join(vaultRoot, p), 'utf8');
let server: http.Server, url: string;
before(async () => {
  const app = express().use(express.json()).use('/files', filesRouter).use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  url = 'http://127.0.0.1:' + (server.address() as {port:number}).port;
});
after(async () => {
  await new Promise<void>(r => server.close(() => r()));
  await fs.rm(tmp, { recursive: true, force: true });
});
function request(p: string, body: unknown) {
  return fetch(url + '/files/' + p, { method: p === 'rename' ? 'PATCH' : 'POST',
    headers: { 'content-type': 'application/json', 'x-webobsidian-proxy-auth': 'rename-fixture' }, body: JSON.stringify(body) });
}

test('preview is read-only; confirmed scoped wikilinks preserve aliases, heading, explicit ext and CRLF; no literal code/YAML', async () => {
  const from = 'a/旧名.md', to = 'a/现名.md';
  await put(from, '---\n---\nself [[a/旧名#here|**self**]]');
  await put('b/旧名.md', 'other'); await put('other/现名.md', 'destination duplicate');
  const lines = ['---', 'sample: "[[a/旧名]]"', '---', '![[ a/旧名.md#标题|显示名 ]] [[a/旧名]]', '[[旧名]] [[b/旧名]]',
    '> ~~~~', '> [[a/旧名]]', '> ~~~~', '`[[a/旧名]]` and \\[[a/旧名]]', '    [[a/旧名]]', '<!-- [[a/旧名]] -->'];
  const raw = lines.join('\r\n');
  await put('references.md', raw);
  await put('.trash/literal.md', '[[a/旧名]]');
  const body = { from, to };
  const response = await request('rename-links/preview', body);
  assert.equal(response.status, 200);
  const { preview } = await response.json();
  assert.deepEqual(preview.notes, [{ path: from, count: 1 }, { path: 'references.md', count: 3 }]);
  assert.deepEqual(preview.skipped, [{ path:'references.md', reason: 'ambiguous', count: 1 }]);
  assert.equal(await read('references.md'), raw);
  const moved = await request('rename', { ...body, renameLinksId: preview.id, updateLinks: true });
  assert.equal(moved.status, 200);
  const result = await moved.json();
  assert.deepEqual(result.links.updated.sort(), [to, 'references.md'].sort());
  assert.equal(await read(to), '---\n---\nself [[a/现名#here|**self**]]');
  // The indented line continues the paragraph (no blank before it): it is Markdown text.
  lines[3] = '![[ a/现名.md#标题|显示名 ]] [[a/现名]]';
  lines[9] = '    [[a/现名]]';
  assert.equal(await read('references.md'), lines.join('\r\n'));
  assert.equal(await read('.trash/literal.md'), '[[a/旧名]]');
  assert.equal(await read('b/旧名.md'), 'other');
});

test('a stale preview, added ambiguous name or different destination is rejected before moving', async () => {
  const from = 'Start.md', to = 'End.md';
  await put(from, 'original'); await put('incoming.md', '[[Start]]');
  const p = (await previewRenameLinks(from, to))!;
  const run = (to: string) => request('rename', { from, to, renameLinksId: p.id, updateLinks: true });
  assert.equal((await run('Wrong.md')).status, 409);
  await put('elsewhere/Start.md', 'duplicate');
  assert.equal((await run(to)).status, 409);
  assert.equal(await read(from), 'original');
  await fs.unlink(path.join(vaultRoot,'elsewhere/Start.md'));
  await put('incoming.md', '[[Start]] + fresh user edit');
  assert.equal((await run(to)).status, 409);
  assert.equal(await read('incoming.md'), '[[Start]] + fresh user edit');
});

test('a conditional-write conflict AFTER the reviewed move stays visible and does not overwrite; rename-only never modifies notes', async () => {
  const from = 'Late.md', to = 'Later.md';
  await put(from, 'source'); await put('late-ref.md', '[[Late]]');
  const { id } = (await previewRenameLinks(from, to))!;
  const result = await confirmRenameLinks(from, to, id, true, async () => {
    await fs.rename(path.join(vaultRoot, from), path.join(vaultRoot, to));
    await put('late-ref.md', 'edited [[Late]] in a different tab');
  });
  assert.deepEqual(result.updated, []);
  assert.deepEqual(result.skipped, [{ path:'late-ref.md', reason:'changed', count:1 }]);
  assert.equal(await read('late-ref.md'), 'edited [[Late]] in a different tab');

  await put('manual.md', '[[Later]]');
  const next = (await previewRenameLinks(to, 'Only.md'))!;
  const res = await request('rename', { from: to, to: 'Only.md', renameLinksId: next.id, updateLinks: false });
  assert.equal(res.status, 200);
  assert.equal(await read('manual.md'), '[[Later]]');
});

test('rename preview and confirm only change rendered links, never inline/display formula text', async () => {
  const from = 'MathSource.md', to = 'MathMoved.md', ref = 'math-ref.md';
  await put(from, 'standalone note');
  // Prefix genuine links with → so the expected change is independent of the
  // production matcher. Compare with the actual reading renderer as well.
  const text = [
    '📝 →[[MathSource]] $[[MathSource]]$ →[[MathSource#heading|outside]]',
    '$$[[MathSource]]$$ and $x+[[MathSource]]$',
    '$$', String.raw`a = [[MathSource]] + \$ + 1`, '$$', '→[[MathSource|after display]]',
    String.raw`$x\$[[MathSource]]$; literal \$→[[MathSource]]; price $5 →[[MathSource]]`,
    'code `$$` →[[MathSource]]', '%% $$ %% →[[MathSource]]',
    // A display delimiter inside opaque code/comment must not affect this one.
    '$$ f( [[MathSource]] ) $$ →[[MathSource]]',
    '$x`$`[[MathSource]]$; $[[MathSource]]%% comment %%$',
    'not a formula: $ →[[MathSource]] $',
    '→[[MathSource]] $unfinished →[[MathSource|no close]]',
  ].join('\r\n');
  await put(ref, text);
  const { renderMarkdown } = await import('../../web/src/lib/markdown.js');
  const rendered = await renderMarkdown(text, { rawUrl: p => p });
  const count = (text.match(/→\[\[/g) ?? []).length;
  assert.equal((rendered.match(/data-wikilink="MathSource(?:#heading)?"/g) ?? []).length, count);
  const body = { from, to };
  const preview = await request('rename-links/preview', body);
  assert.equal(preview.status, 200);
  const { preview: plan } = await preview.json();
  assert.deepEqual(plan.notes, [{ path: ref, count }]);
  assert.deepEqual(plan.skipped, []);
  assert.equal(await read(ref), text);
  const result = await request('rename', { ...body, renameLinksId: plan.id, updateLinks: true });
  assert.equal(result.status, 200);
  assert.deepEqual((await result.json()).links.updated, [ref]);
  assert.equal(await read(ref), text.replaceAll('→[[MathSource', '→[[MathMoved'));
});

test('formula-only references are not reported as ambiguous and delimiters in fenced examples/comments do not leak', async () => {
  const from = 'formula/Matrix.md', to = 'formula/Array.md', ref = 'formula-block.md';
  await put(from, 'one'); await put('elsewhere/Matrix.md', 'two');
  const literal = ['%%', 'comment $$ [[Matrix]]', '%%', '~~~text', '$$ [[formula/Matrix]]', '~~~',
    '$$', '[[Matrix]] + [[formula/Matrix|not a link]]', '$$'].join('\n');
  const doc = literal + '\n[[formula/Matrix|real link]]\n';
  await put(ref, doc);
  const { preview } = await (await request('rename-links/preview', { from, to })).json();
  assert.deepEqual(preview.notes, [{ path: ref, count: 1 }]);
  assert.deepEqual(preview.skipped, []);
  assert.equal((await request('rename', { from, to, renameLinksId: preview.id, updateLinks: true })).status, 200);
  assert.equal(await read(ref), literal + '\n[[formula/Array|real link]]\n');
});
