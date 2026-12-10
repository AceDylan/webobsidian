import assert from 'node:assert/strict';
import test from 'node:test';

// Unsaved text never gets lost or lands in the wrong note (PRD 2.5): closing and
// switching save first, a blocked save keeps everything, the draft journal survives.

(globalThis as any).window = {
  setTimeout: (fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    (id as any).unref?.();
    return id;
  },
  clearTimeout: (id: any) => clearTimeout(id),
  dispatchEvent: () => true,
};

class MemoryStorage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
const storage = new MemoryStorage();
(globalThis as any).localStorage = storage;

const { api, ApiError } = await import('../src/lib/api.ts');
const { useStore, journalDraft } = await import('../src/lib/store.ts');
const { readDraft, writeDraft, listDrafts, DRAFT_MAX_CHARS, DRAFT_MAX_ENTRIES } = await import('../src/lib/drafts.ts');
const { openNoteForHub, hubBridge, draftStatus } = await import('../src/lib/hubBridge.ts');

// A tiny vault behind the API: versions change on every write, writes check them.
let counter = 0;
const files = new Map<string, { content: string; version: string }>();
const writes: Array<{ path: string; content: string; expectedVersion?: string }> = [];
const readDelay = new Map<string, Promise<void>>();
const put = (path: string, content: string) => files.set(path, { content, version: `v${++counter}` });
api.read = async (path: string) => {
  await readDelay.get(path);
  const f = files.get(path);
  if (!f) throw new ApiError('Not found', 404);
  return { path, content: f.content, encoding: 'utf8', version: f.version };
};
api.write = async (path: string, content: string, expectedVersion?: string) => {
  writes.push({ path, content, expectedVersion });
  await Promise.resolve();
  if (expectedVersion !== undefined && files.get(path)?.version !== expectedVersion) {
    throw new ApiError('File changed since it was opened', 409);
  }
  put(path, content);
  return { ok: true, path, version: files.get(path)!.version } as const;
};
api.create = async (path: string, content: string) => {
  if (files.has(path)) throw new ApiError('Destination already exists', 409);
  put(path, content);
  return { ok: true, path, version: files.get(path)!.version };
};
api.tree = async () => ({ name: '', path: '', type: 'folder', children: [] });
api.putUiState = async () => ({ ok: true });

const s = () => useStore.getState();

function reset() {
  files.clear();
  writes.length = 0;
  readDelay.clear();
  storage.clear();
  useStore.setState({
    tabs: [], activePath: null, contentPath: null, content: '', contentVersion: null,
    dirty: false, saveBlocked: null, draftOffer: null, toast: '', history: [], histIndex: -1,
  });
}

/** activePath and content always belong together. */
function assertCoherent() {
  const st = s();
  if (st.activePath && st.contentPath === st.activePath && files.has(st.activePath) && !st.dirty) {
    assert.equal(st.content, files.get(st.activePath)!.content, `content of ${st.activePath}`);
    assert.equal(st.contentVersion, files.get(st.activePath)!.version, `version of ${st.activePath}`);
  }
}

test('closing the edited tab saves it, then shows the remaining note with its own text and version', async () => {
  reset();
  put('A.md', '# A\noriginal A text');
  put('B.md', '# B\noriginal B text');
  await s().openFile('A.md');
  await s().openFile('B.md');
  s().setContent('# B\nedited B text');

  assert.equal(await s().closeTab('B.md'), true);

  assert.equal(files.get('B.md')!.content, '# B\nedited B text');
  assert.equal(s().activePath, 'A.md');
  assert.equal(s().content, '# A\noriginal A text');
  assert.equal(s().contentVersion, files.get('A.md')!.version);
  assert.equal(s().dirty, false);
  assert.deepEqual(s().tabs.map((t) => t.path), ['A.md']);
  assertCoherent();

  // Editing A afterwards saves against A's version — no blind overwrite.
  s().setContent('# A\noriginal A text\nmore');
  await s().save();
  const last = writes.at(-1)!;
  assert.equal(last.path, 'A.md');
  assert.equal(last.expectedVersion !== undefined, true);
  assert.equal(files.get('A.md')!.content, '# A\noriginal A text\nmore');
  assert.equal(s().dirty, false);
});

test('a conflicting save keeps the tab, the editor text and the draft; the Hub is told save-blocked', async () => {
  reset();
  put('A.md', 'A text');
  put('B.md', 'B text');
  await s().openFile('A.md');
  await s().openFile('B.md');
  s().setContent('B mine');
  put('B.md', 'B changed elsewhere'); // another device wrote B

  assert.equal(await s().closeTab('B.md'), false);
  assert.equal(s().activePath, 'B.md');
  assert.equal(s().content, 'B mine');
  assert.equal(s().dirty, true);
  assert.equal(s().saveBlocked, 'conflict');
  assert.deepEqual(s().tabs.map((t) => t.path), ['A.md', 'B.md']);
  assert.equal(readDraft('B.md')?.content, 'B mine');
  assert.equal(files.get('B.md')!.content, 'B changed elsewhere');
  assert.deepEqual(draftStatus(), { dirty: true, blocked: true, path: 'B.md' });

  // Switching by any other way is refused too, and the Hub learns why.
  assert.equal(await s().openFile('A.md'), false);
  assert.deepEqual(await openNoteForHub('A.md'), { ok: false, reason: 'save-blocked', holding: 'B.md' });
  assert.equal(s().activePath, 'B.md');
  assert.equal(s().content, 'B mine');
  assert.deepEqual(await hubBridge.flush!(), { ok: false, dirty: true });
  assert.equal(await s().openGraph(), false);

  // Resolve: keep mine as a copy, the note shows the saved text, nothing is lost.
  await s().saveConflictCopy();
  const copy = [...files.keys()].find((p) => p.startsWith('B (conflict copy '));
  assert(copy, 'conflict copy written');
  assert.equal(files.get(copy!)!.content, 'B mine');
  assert.equal(s().activePath, 'B.md');
  assert.equal(s().content, 'B changed elsewhere');
  assert.equal(s().dirty, false);
  assert.equal(s().saveBlocked, null);
  assert.equal(readDraft('B.md'), null);
  assertCoherent();
  assert.deepEqual(await openNoteForHub('A.md'), { ok: true });
  assert.equal(s().content, 'A text');
});

test('a deleted note closes without being saved again, and the remaining tab loads its text', async () => {
  reset();
  put('A.md', 'A text');
  put('B.md', 'B text');
  await s().openFile('A.md');
  await s().openFile('B.md');
  s().setContent('B typed just before delete');
  files.delete('B.md');
  const before = writes.length;

  assert.equal(await s().closeTab('B.md', { gone: true }), true);
  assert.equal(writes.length, before, 'nothing written');
  assert.equal(files.has('B.md'), false);
  assert.equal(s().activePath, 'A.md');
  assert.equal(s().content, 'A text');
  assertCoherent();
});

test('a moved folder closes the tabs inside it; a tab that cannot be read is skipped', async () => {
  reset();
  put('A.md', 'A text');
  put('Gone.md', 'gone');
  put('dir/C.md', 'C text');
  await s().openFile('A.md');
  await s().openFile('Gone.md');
  await s().openFile('dir/C.md');
  files.delete('Gone.md');
  files.delete('dir/C.md');

  await s().closeTab('dir', { gone: true });
  assert.deepEqual(s().tabs.map((t) => t.path), ['A.md']);
  assert.equal(s().activePath, 'A.md');
  assert.equal(s().content, 'A text');
});

test('closing the last tab leaves an empty workspace, not a stale note', async () => {
  reset();
  put('A.md', 'A text');
  await s().openFile('A.md');
  await s().closeTab('A.md');
  assert.equal(s().activePath, null);
  assert.equal(s().content, '');
  assert.equal(s().contentPath, null);
});

test('rename/move first saves the active note; a blocked save stops the move', async () => {
  reset();
  put('A.md', 'A text');
  await s().openFile('A.md');
  s().setContent('A edited');
  assert.equal(await s().prepareMove(['A.md']), true);
  assert.equal(files.get('A.md')!.content, 'A edited');

  s().setContent('A edited again');
  put('A.md', 'A elsewhere');
  assert.equal(await s().prepareMove(['A.md']), false);
  assert.equal(s().content, 'A edited again');
  assert.equal(await s().prepareMove(['other.md']), true, 'unrelated paths are not held up');
});

test('the last navigation wins and nothing typed during a load lands in the next note', async () => {
  reset();
  put('A.md', 'A text');
  put('B.md', 'B text');
  put('C.md', 'C text');
  await s().openFile('C.md');
  let releaseA!: () => void;
  readDelay.set('A.md', new Promise<void>((r) => (releaseA = r)));
  const slow = s().openFile('A.md');
  await Promise.resolve();
  s().setContent('typed while A loads'); // editor is read-only; the store ignores it
  assert.equal(s().dirty, false);
  const fast = s().openFile('B.md');
  assert.equal(await fast, true);
  releaseA();
  assert.equal(await slow, false);
  assert.equal(s().activePath, 'B.md');
  assert.equal(s().content, 'B text');
  assert.equal(files.get('C.md')!.content, 'C text');
  assertCoherent();
});

test('a failed read leaves the current note editable and unchanged', async () => {
  reset();
  put('A.md', 'A text');
  await s().openFile('A.md');
  await assert.rejects(s().openFile('missing.md'));
  assert.equal(s().activePath, 'A.md');
  assert.equal(s().contentPath, 'A.md');
  assert.deepEqual(await openNoteForHub('A.md'), { ok: true });
  s().setContent('still editable');
  assert.equal(s().dirty, true);
});

test('saves run one at a time, so autosave + close never conflict with each other', async () => {
  reset();
  put('A.md', 'A text');
  put('B.md', 'B text');
  await s().openFile('A.md');
  await s().openFile('B.md');
  s().setContent('B one');
  const autosave = s().save();
  s().setContent('B two');
  const closed = s().closeTab('B.md');
  await autosave;
  assert.equal(await closed, true);
  assert.equal(files.get('B.md')!.content, 'B two');
  assert.equal(s().saveBlocked, null);
  assert.equal(s().activePath, 'A.md');
});

test('draft journal: written while dirty, cleared by a successful save', async () => {
  reset();
  put('A.md', 'A text');
  await s().openFile('A.md');
  s().setContent('A typed');
  journalDraft(); // what pagehide / visibilitychange→hidden do
  const d = readDraft('A.md');
  assert.equal(d?.content, 'A typed');
  assert.equal(d?.baseVersion, files.get('A.md')!.version);
  await s().save();
  assert.equal(readDraft('A.md'), null);

  // The debounced write happens by itself too.
  s().setContent('A typed again');
  await new Promise((r) => setTimeout(r, 320));
  assert.equal(readDraft('A.md')?.content, 'A typed again');
});

test('draft journal: a differing draft is offered on open, never applied unasked; restore saves it', async () => {
  reset();
  put('A.md', 'server text');
  put('B.md', 'B text');
  writeDraft({ path: 'A.md', content: 'my lost draft', baseVersion: files.get('A.md')!.version, savedAt: Date.now() });
  await s().openFile('A.md');
  assert.equal(s().content, 'server text');
  assert.equal(s().dirty, false);
  assert.equal(s().draftOffer?.content, 'my lost draft');
  assert.equal(writes.length, 0);

  s().restoreDraft();
  assert.equal(s().content, 'my lost draft');
  assert.equal(s().dirty, true);
  await s().save();
  assert.equal(files.get('A.md')!.content, 'my lost draft');
  assert.equal(readDraft('A.md'), null);
  assert.equal(s().draftOffer, null);
});

test('draft journal: discard forgets the draft and keeps the saved text; an identical draft is dropped silently', async () => {
  reset();
  put('A.md', 'server text');
  put('B.md', 'B text');
  writeDraft({ path: 'A.md', content: 'old draft', baseVersion: 'v0', savedAt: Date.now() });
  writeDraft({ path: 'B.md', content: 'B text', baseVersion: null, savedAt: Date.now() });
  await s().openFile('A.md');
  assert.equal(s().draftOffer?.content, 'old draft');
  // Typing while the offer shows must not overwrite the offered draft.
  s().setContent('server text + typing');
  journalDraft();
  assert.equal(readDraft('A.md')?.content, 'old draft');
  s().discardDraft();
  assert.equal(s().draftOffer, null);
  assert.equal(readDraft('A.md')?.content, 'server text + typing', 'current edits journaled after discard');
  await s().save();
  assert.equal(readDraft('A.md'), null);

  await s().openFile('B.md');
  assert.equal(s().draftOffer, null);
  assert.equal(readDraft('B.md'), null);
});

test('draft journal is bounded: oversized drafts are not kept, the oldest go first', () => {
  storage.clear();
  assert.equal(writeDraft({ path: 'big.md', content: 'x'.repeat(DRAFT_MAX_CHARS + 1), baseVersion: null, savedAt: 1 }), false);
  assert.equal(readDraft('big.md'), null);
  for (let i = 0; i < DRAFT_MAX_ENTRIES + 5; i++) {
    assert.equal(writeDraft({ path: `n${i}.md`, content: `t${i}`, baseVersion: null, savedAt: 1000 + i }), true);
  }
  const kept = listDrafts();
  assert.equal(kept.length, DRAFT_MAX_ENTRIES);
  assert.equal(readDraft('n0.md'), null);
  assert.equal(readDraft(`n${DRAFT_MAX_ENTRIES + 4}.md`)?.content, `t${DRAFT_MAX_ENTRIES + 4}`);
});

test('a full storage quota drops the oldest other drafts instead of failing', () => {
  storage.clear();
  writeDraft({ path: 'old.md', content: 'old', baseVersion: null, savedAt: 1 });
  writeDraft({ path: 'mid.md', content: 'mid', baseVersion: null, savedAt: 2 });
  const realSet = storage.setItem.bind(storage);
  let failures = 1;
  storage.setItem = (k: string, v: string) => {
    if (failures-- > 0) throw new Error('QuotaExceededError');
    realSet(k, v);
  };
  try {
    assert.equal(writeDraft({ path: 'new.md', content: 'new', baseVersion: null, savedAt: 3 }), true);
  } finally {
    storage.setItem = realSet;
  }
  assert.equal(readDraft('new.md')?.content, 'new');
  assert.equal(readDraft('old.md'), null);
});

test('a stale Hub path never opens a same-named note, even against a server with basename fallback', async (t) => {
  reset();
  put('current.md', 'original');
  put('other/Plan.md', 'same name, wrong note');
  await s().openFile('current.md');
  s().setContent('current unsaved draft');
  journalDraft();
  const previous = s();
  const originalRead = api.read;
  const read = t.mock.method(api, 'read', async (path: string) =>
    originalRead(path === 'old/Plan.md' ? 'other/Plan.md' : path));
  const wrong = await openNoteForHub('old/Plan.md');
  assert.deepEqual(wrong, { ok: false, reason: 'not-found' });
  assert.equal(read.mock.callCount(), 1);
  assert.equal(s().activePath, 'current.md');
  assert.equal(s().contentPath, 'current.md');
  assert.equal(s().content, 'current unsaved draft');
  assert.equal(s().dirty, true);
  assert.equal(s().noteLoading, false);
  assert.equal(readDraft('current.md')?.content, 'current unsaved draft');
  assert.deepEqual(s().tabs, previous.tabs);
  assert.deepEqual(s().history, previous.history);
  assert.equal(writes.length, 0);

  // A real 404 and a target that is not a note also fail without switching.
  assert.deepEqual(await openNoteForHub('missing.md'), { ok: false, reason: 'not-found' });
  assert.deepEqual(await openNoteForHub('missing.png'), { ok: false, reason: 'invalid' });
  assert.equal(writes.length, 0);
  assert.equal(s().content, 'current unsaved draft');

  // Opening the real path works normally and only then saves the prior note.
  assert.deepEqual(await openNoteForHub('other/Plan.md'), { ok: true });
  assert.equal(s().contentPath, 'other/Plan.md');
  assert.equal(s().content, 'same name, wrong note');
  assert.deepEqual(writes.map(w => w.path), ['current.md']);
  assert.equal(files.get('current.md')!.content, 'current unsaved draft');
});

test('a daily note opens only its exact path and never initializes after a transient read error', async () => {
  reset();
  const d = new Date();
  const iso = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const path = `Daily/${iso}.md`;
  put(`Archive/${iso}.md`, 'wrong note');
  put(path, 'existing diary');
  const originalRead = api.read, originalCreate = api.create;
  let creates = 0;
  api.create = async (p, body) => { creates++; return originalCreate(p, body); };
  try {
    api.read = async () => { throw new ApiError('temporary read failure', 503); };
    await s().openDailyNote();
    assert.equal(creates, 0);
    assert.equal(files.get(path)?.content, 'existing diary');
    assert.match(s().toast, /temporary read failure/);
    api.read = originalRead;
    await s().openDailyNote();
    assert.equal(creates, 0);
    assert.equal(s().content, 'existing diary');
    files.delete(path);
    api.create = async (p, body) => {
      assert.equal(p, path);
      put(p, 'won on mobile');
      return originalCreate(p, body);
    };
    await s().openDailyNote();
    assert.equal(s().content, 'won on mobile');
    assert.equal(files.get(`Archive/${iso}.md`)?.content, 'wrong note');
    files.delete(path);
    api.create = originalCreate;
    await s().openDailyNote();
    assert.equal(files.get(path)?.content, '# ' + iso + '\n\n');
    assert.equal(s().activePath, path);
    assert.equal(writes.length, 0);
  } finally { api.read = originalRead; api.create = originalCreate; }
});

test('stale tree cannot overwrite another Untitled note or canvas', async () => {
  reset();
  put('Untitled.md', 'from mobile'); put('Untitled 1.md', 'previous');
  put('Untitled.canvas', '{"original":true}');
  await s().newNote(); await s().newCanvas();
  assert.equal(files.get('Untitled.md')?.content, 'from mobile');
  assert.equal(files.get('Untitled 1.md')?.content, 'previous');
  assert.equal(files.get('Untitled 2.md')?.content, '');
  assert.equal(files.get('Untitled.canvas')?.content, '{"original":true}');
  assert.deepEqual(JSON.parse(files.get('Untitled 1.canvas')!.content), { nodes: [], edges: [] });
});
