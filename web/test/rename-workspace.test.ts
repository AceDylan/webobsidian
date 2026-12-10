import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { api, ApiError } from '../src/lib/api';
import { renameWithPreview } from '../src/lib/renameLinks';
import { journalDraft, useStore } from '../src/lib/store';
import { writeDraft, readDraft } from '../src/lib/drafts';

const entries = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    get length() { return entries.size; }, key: (i: number) => [...entries.keys()][i] ?? null,
    getItem: (key: string) => entries.get(key) ?? null, setItem: (k: string, v: string) => entries.set(k, v),
    removeItem: (k: string) => entries.delete(k),
  },
  window: { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms).unref(), clearTimeout },
});
function gate() {
  let release!: () => void;
  const promise = new Promise<void>(resolve => release = resolve);
  return { promise, release };
}
const s = useStore.getState;
const files = new Map<string, { content: string; version: string }>();
const writes: [string, string, string | undefined][] = [];
let id = 0;
const put = (p: string, content: string) => files.set(p, { content, version: 'v' + ++id });
const snapshot = (p: string) => {
  const f = files.get(p);
  if (!f) throw new ApiError('Not found', 404);
  return { path: p, ...f, encoding: 'utf8' as const };
};
beforeEach(() => {
  files.clear(); writes.length = 0; entries.clear();
  useStore.setState({
    activePath: null, contentPath: null, content: '', contentVersion: null, tabs: [],
    dirty: false, draftOffer: null, saveBlocked: null, noteLoading: false, tree: null,
    splitPath: null, splitContent: '', history: [], recent: [], bookmarks: [], expanded: [],
  });
  api.read = async path => snapshot(path);
  api.write = async (p, content, expectedVersion) => {
    writes.push([p, content, expectedVersion]);
    if (!expectedVersion || expectedVersion !== snapshot(p).version) throw new ApiError('Conflict', 409);
    put(p, content); return { ok: true, path: p, version: snapshot(p).version };
  };
});
// Exercise the preview -> decision -> PATCH API as the workspace does, with
// an isolated in-memory vault. Model the file version changing across a move.
function transport(opts: { preview?: () => Promise<void>; confirm?: () => Promise<string>; update?: string[] } = {}) {
  const updated = opts.update ?? [];
  api.rename = (from, to) => renameWithPreview(from, to, async <T>(url: string, init: RequestInit) => {
    if (url.endsWith('/preview')) {
      await opts.preview?.();
      return { preview: { id: 'plan', notes: updated.map(path => ({ path, count: 1 })), skipped: [] } } as T;
    }
    const payload = JSON.parse(String(init.body));
    for (const [p, f] of [...files]) if (p === from || p.startsWith(from + '/')) {
      files.delete(p); put(to + p.slice(from.length), f.content);
    }
    if (payload.updateLinks) for (const p of updated) put(p, snapshot(p).content.replaceAll('[[A]]', '[[B]]'));
    return { ok: true, links: { updated, skipped: [] } } as T;
  }, opts.confirm ?? (async () => 'update'));
}

test('typing during a slow rename is journaled and saved on the destination version, never to the old path', async () => {
  put('A.md', 'before'); await s().openFile('A.md');
  const entered = gate(), release = gate();
  transport({ preview: async () => { entered.release(); await release.promise; } });
  const op = s().renamePath('A.md', 'B.md'); await entered.promise;
  s().setContent('typed during preview'); journalDraft(); await s().save();
  assert.equal(readDraft('A.md')?.content, 'typed during preview');
  assert.deepEqual(writes, []);
  release.release(); assert.equal(await op, true);
  assert.deepEqual(s().tabs.map(t => t.path), ['B.md']);
  assert.equal(s().activePath, 'B.md'); assert.equal(s().contentPath, 'B.md');
  assert.equal(files.has('A.md'), false);
  assert.equal(snapshot('B.md').content, 'typed during preview');
  assert.equal(s().dirty, false); assert.equal(s().contentVersion, snapshot('B.md').version);
  assert.deepEqual(writes.map(w => w[0]), ['B.md']); assert.ok(writes[0][2]);
  assert.equal(readDraft('A.md'), null); assert.equal(readDraft('B.md'), null);
});

test('cancelled rename releases saves on the unchanged source; no destination is created', async () => {
  put('A.md', 'before'); put('ref.md', '[[A]]'); await s().openFile('A.md');
  const entered = gate(), release = gate();
  transport({ update: ['ref.md'], confirm: async () => { entered.release(); await release.promise; return 'cancel'; } });
  const op = s().renamePath('A.md', 'B.md'); await entered.promise;
  s().setContent('keep on A'); await s().save(); release.release(); await assert.rejects(op);
  assert.equal(files.has('B.md'), false); assert.equal(snapshot('A.md').content, 'keep on A');
  assert.equal(s().activePath, 'A.md'); assert.equal(s().saveBlocked, null);
});

test('refreshed referring editor and split share the new disk text, and the next edit uses the new version', async () => {
  put('A.md', 'before'); put('ref.md', 'see [[A]]');
  await s().openFile('ref.md'); await s().openToSide('ref.md'); const old = s().contentVersion;
  let reads = 0; api.read = async p => { reads++; return snapshot(p); };
  transport({ update: ['ref.md'] }); assert.equal(await s().renamePath('A.md','B.md'), true);
  assert.equal(s().activePath, 'ref.md'); assert.equal(s().splitPath, 'ref.md');
  assert.equal(s().content, 'see [[B]]'); assert.equal(s().splitContent, 'see [[B]]');
  assert.equal(reads, 1); assert.notEqual(s().contentVersion, old); const v = snapshot('ref.md').version;
  s().setContent('see [[B]] too'); await s().save();
  assert.deepEqual(writes, [['ref.md', 'see [[B]] too', v]]);
});

test('typing in a referencing note during the refresh is retained as a conflict; its read-only split refreshes', async () => {
  put('A.md', 'source'); put('ref.md', '[[A]]');
  await s().openFile('ref.md'); await s().openToSide('ref.md'); const base = s().contentVersion;
  const gotRead = gate(), release = gate();
  api.read = async p => { const r = snapshot(p); gotRead.release(); await release.promise; return r; };
  transport({ update: ['ref.md'] });
  const op = s().renamePath('A.md', 'B.md'); await gotRead.promise;
  s().setContent('[[A]] and my unsaved line'); await s().save();
  release.release(); await op;
  assert.equal(s().content, '[[A]] and my unsaved line'); assert.equal(s().splitContent, '[[B]]');
  assert.equal(s().dirty, true); assert.equal(s().contentVersion, base);
  assert.equal(s().saveBlocked, 'conflict'); assert.equal(readDraft('ref.md')?.content, s().content);
  await s().save(); assert.deepEqual(writes, []); assert.equal(snapshot('ref.md').content, '[[B]]');
});

test('renaming a self-referencing note does not overlay new links with a draft from before rewriting', async () => {
  put('A.md', 'self [[A]]'); await s().openFile('A.md');
  const entered = gate(), release = gate();
  transport({ update: ['B.md'], confirm: async () => { entered.release(); await release.promise; return 'update'; } });
  const op = s().renamePath('A.md', 'B.md'); await entered.promise;
  s().setContent('self [[A]] and mine'); journalDraft(); release.release(); await op;
  assert.equal(s().activePath, 'B.md'); assert.equal(s().content, 'self [[A]] and mine');
  assert.equal(s().saveBlocked, 'conflict'); assert.equal(readDraft('B.md')?.content, s().content);
  assert.equal(readDraft('A.md'), null); assert.deepEqual(writes, []);
  assert.equal(snapshot('B.md').content, 'self [[B]]');
});

test('folder move preserves open descendant tabs, the side preview and the active child version', async () => {
  put('dir/A.md', 'A'); put('dir/sub/Z.md', 'Z');
  await s().openFile('dir/A.md'); await s().openFile('dir/sub/Z.md'); await s().openToSide('dir/A.md');
  transport(); await s().renamePath('dir', 'moved');
  assert.deepEqual(s().tabs.map(t => t.path), ['moved/A.md', 'moved/sub/Z.md']);
  assert.equal(s().activePath, 'moved/sub/Z.md'); assert.equal(s().contentVersion, snapshot('moved/sub/Z.md').version);
  assert.equal(s().splitPath, 'moved/A.md'); assert.equal(s().splitContent, 'A');
});
test('a dormant recovery draft in the folder blocks the move instead of orphaning it', async () => {
  put('dir/n.md', 'note'); transport();
  writeDraft({ path:'dir/n.md', content:'recover me', baseVersion:'v0', savedAt:Date.now() });
  await assert.rejects(s().renamePath('dir','moved'), /dir\/n\.md/);
  assert.equal(snapshot('dir/n.md').content,'note'); assert.equal(readDraft('dir/n.md')?.content, 'recover me');
  assert.equal(files.has('moved/n.md'), false);
});
test('a deliberate switch to an unrelated note during preview is not stolen by completion', async () => {
  put('A.md', 'A'); put('X.md', 'X'); await s().openFile('A.md');
  const entered = gate(), release = gate();
  transport({ preview: async () => { entered.release(); await release.promise; } });
  const op = s().renamePath('A.md','B.md'); await entered.promise;
  await s().openFile('X.md'); s().setContent('new X'); await s().save();
  release.release(); await op;
  assert.equal(s().activePath,'X.md'); assert.equal(s().content,'new X');
  assert.deepEqual(s().tabs.map(t => t.path), ['B.md','X.md']);
});
test('an unverified read-back never permits a blind write to either name', async () => {
  put('A.md','A'); await s().openFile('A.md'); transport();
  api.read = async () => { throw new Error('Offline'); };
  await s().renamePath('A.md','B.md'); s().setContent('local only'); await s().save(); journalDraft();
  assert.equal(s().activePath,'B.md'); assert.equal(s().saveBlocked,'conflict');
  assert.deepEqual(writes,[]); assert.equal(readDraft('B.md')?.content,'local only');
});
test('tab menu, inline rename, cut/paste, drag moves and folder picker share the safe operation', () => {
  for (const name of ['Workspace','FileTree','FolderPicker']) {
    const text = readFileSync(new URL('../src/components/'+name+'.tsx', import.meta.url), 'utf8');
    assert.match(text, /renamePath/); assert.doesNotMatch(text, /api\.rename\(/);
  }
});

test('changing an open note into an attachment requires closing its editor first', async () => {
  put('A.md', 'source'); await s().openFile('A.md'); transport();
  await assert.rejects(s().renamePath('A.md', 'B.png'));
  assert.equal(s().activePath,'A.md'); assert.equal(files.has('B.png'),false);
  await s().closeTab('A.md'); assert.equal(await s().renamePath('A.md','B.png'),true);
  assert.equal(snapshot('B.png').content,'source');
});
