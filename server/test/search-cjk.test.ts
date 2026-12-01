import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import MiniSearch from 'minisearch';

// Chinese search (FR-17.3): a word in the middle of a sentence is found, after an
// upgrade (old index rebuilt) and after a restart (restored index catches up).

const testRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-search-cjk-'));
const vaultRoot = path.join(testRoot, 'vault');
const dataDir = path.join(testRoot, 'data');
process.env.VAULT_PATH = vaultRoot;
process.env.DATA_DIR = dataDir;

const { qmd, initSearch } = await import('../src/services/search.js');
const { tokenize, buildQuery, TOKENIZER_ID } = await import('../src/services/tokenize.js');
const { INDEX_FILE } = await import('../src/config.js');
const { agentRouter } = await import('../src/routes/agent.js');
const { createKey } = await import('../src/services/apikeys.js');

const write = async (rel: string, text: string) => {
  await fs.mkdir(path.dirname(path.join(vaultRoot, rel)), { recursive: true });
  await fs.writeFile(path.join(vaultRoot, rel), text);
};
const paths = async (q: string) => (await qmd.search(q)).map((h) => h.path).sort();

before(async () => {
  await fs.mkdir(dataDir, { recursive: true });
  await write('知识库/适配规范.md', '# 网页适配\n\n我们今天讨论如何让网页在折叠屏上也好用，以及其他细节。\n');
  await write('杂项/椅子.md', '# 家具\n\n这把折叠椅子很轻，屏风放在门口。\n');
  await write('notes/english.md', '# Foldable\n\nFoldable screens need a two-column layout.\n');
  await write('notes/mixed.md', '# HaloWebUI 说明\n\n在 iPhone手机 上测试 HaloWebUI 的输入法。\n');
});

after(async () => {
  await fs.rm(testRoot, { recursive: true, force: true });
});

test('tokenizer: CJK runs become bigrams plus the last character; words stay whole', () => {
  assert.deepEqual(tokenize('在折叠屏上'), ['在折', '折叠', '叠屏', '屏上', '上']);
  assert.deepEqual(tokenize('Hello, world 3.14'), ['Hello', 'world', '3.14']);
  assert.deepEqual(tokenize('iPhone手机'), ['iPhone', '手机', '机']);
  assert.deepEqual(buildQuery('折叠屏', { prefix: true, fuzzy: 0.2 }), {
    combineWith: 'OR',
    queries: [{ combineWith: 'AND', prefix: false, fuzzy: false, queries: ['折叠', '叠屏'] }],
  });
  assert.equal(buildQuery('  ，。 ', { prefix: true, fuzzy: 0.2 }), null);
});

test('a word in the middle of a Chinese sentence is found, and only where it occurs', async () => {
  await initSearch(); // no index on disk yet → build
  assert.deepEqual(await paths('折叠屏'), ['知识库/适配规范.md']);
  assert.deepEqual(await paths('折叠'), ['杂项/椅子.md', '知识库/适配规范.md']);
  assert.deepEqual(await paths('屏'), ['杂项/椅子.md', '知识库/适配规范.md'], 'single character anywhere');
  assert.deepEqual(await paths('如何让网页'), ['知识库/适配规范.md']);
  assert.deepEqual(await paths('手机'), ['notes/mixed.md']);
  assert.deepEqual(await paths('foldable'), ['notes/english.md']);
  assert.deepEqual(await paths('fold'), ['notes/english.md'], 'prefix still works for words');
  assert.deepEqual(await paths('halowebui'), ['notes/mixed.md']);
  assert.deepEqual(await paths('title:适配'), ['知识库/适配规范.md']);
  assert.deepEqual(await paths('heading:网页适配'), ['知识库/适配规范.md']);
  assert.deepEqual(await paths('path:杂项'), ['杂项/椅子.md']);
  const terms = qmd.queryTerms('屏 折叠屏');
  assert.deepEqual(terms, ['屏', '折叠屏']);
  const m = await qmd.matchesFor('知识库/适配规范.md', ['折叠屏']);
  assert.equal(m.count, 1);
});

test('an index persisted by an older version is rebuilt with the new tokenizer', async () => {
  // What production has on disk before this release: default MiniSearch tokenizer, no format.
  const old = new MiniSearch({ fields: ['title', 'headings', 'tags', 'path', 'body'], storeFields: ['title', 'path', 'tags'] });
  old.add({ id: '知识库/适配规范.md', title: '网页适配', headings: '', tags: '', path: '知识库/适配规范.md', body: '我们今天讨论如何让网页在折叠屏上也好用' });
  await fs.writeFile(INDEX_FILE, JSON.stringify({ mini: old.toJSON(), snippets: [], tags: [], propMeta: [] }));

  await initSearch();
  assert.deepEqual(await paths('折叠屏'), ['知识库/适配规范.md']);
  const saved = JSON.parse(await fs.readFile(INDEX_FILE, 'utf8'));
  assert.equal(saved.format, 2);
  assert.equal(saved.tokenizer, TOKENIZER_ID);
  assert.equal(saved.versions.length, 4);
});

test('after a restart the restored index uses the same tokenizer and catches up with changes made while down', async () => {
  assert.equal(await qmd.restore(), true);
  assert.deepEqual(await paths('折叠屏'), ['知识库/适配规范.md']);

  // While "down": a new note, a changed note, a deleted note.
  await write('收件箱/新笔记.md', '今天买了一台新的折叠屏手机，屏幕很大。\n');
  await write('杂项/椅子.md', '# 家具\n\n这把椅子很轻。\n');
  await fs.rm(path.join(vaultRoot, 'notes/english.md'));
  assert.equal(await qmd.restore(), true);
  assert.equal(await qmd.reconcile(), 3);
  assert.deepEqual(await paths('折叠屏'), ['收件箱/新笔记.md', '知识库/适配规范.md']);
  assert.deepEqual(await paths('折叠'), ['收件箱/新笔记.md', '知识库/适配规范.md']);
  assert.deepEqual(await paths('foldable'), []);
  // The catch-up was persisted: another restart needs no work.
  assert.equal(await qmd.restore(), true);
  assert.equal(await qmd.reconcile(), 0);
  assert.deepEqual(await paths('折叠屏'), ['收件箱/新笔记.md', '知识库/适配规范.md']);
});

test('Agent API search keeps its response shape', async () => {
  const { raw } = await createKey('hub', ['search']);
  const app = express();
  app.use('/api/v1', agentRouter);
  const server = http.createServer(app);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  try {
    const { port } = server.address() as { port: number };
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/search?q=${encodeURIComponent('折叠屏')}&limit=5`, {
      headers: { authorization: `Bearer ${raw}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.query, '折叠屏');
    assert.equal(body.hits.length, 2);
    for (const hit of body.hits) {
      assert.deepEqual(Object.keys(hit).sort(), ['path', 'score', 'snippet', 'tags', 'title']);
    }
    assert.equal(body.hits.some((h: { path: string }) => h.path === '知识库/适配规范.md'), true);
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
  }
});
