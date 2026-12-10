import assert from 'node:assert/strict';
import test from 'node:test';
import { api } from '../src/lib/api.ts';
import { HistorySelection, restoredEditorPatch, sameCleanEditor, type Preview } from '../src/lib/historyRestore.ts';

const note = 'notes/A.md';
const base = 'opened-version';
const clean = { activePath: note, contentPath: note, contentVersion: base, dirty: false,
  noteLoading: false, saveBlocked: null, draftOffer: null };
const saved = { hash: 'B', path: note, version: 'restored-version', content: 'original B' };
const yes = () => true;
function fixture(path = note, version: string | null = base) {
  const states: Preview[] = [];
  const session = new HistorySelection(path, version, (s) => states.push(s));
  return { session, shown: () => states.at(-1) ?? null };
}
function deferred<T>() {
  let resolve!: (result: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

test('pending and failed previews, including out-of-order and reselected hashes, never authorize restore', async (t) => {
  const requests: ReturnType<typeof deferred<Awaited<ReturnType<typeof api.gitShow>>>>[] = [];
  t.mock.method(api, 'gitShow', () => {
    const req = deferred<Awaited<ReturnType<typeof api.gitShow>>>();
    requests.push(req);
    return req.promise;
  });
  const write = t.mock.method(api, 'gitRestore', async () => saved);
  const { session, shown } = fixture();
  const first = session.select('A');
  assert.equal(shown()?.kind, 'loading');
  await session.restore(shown(), yes, yes);
  const second = session.select('B');
  const third = session.select('A');
  requests[2].reject(new Error('read failed'));
  await third;
  requests[0].resolve({ hash: 'A', path: note, content: 'old response to first click' });
  requests[1].resolve({ hash: 'B', path: note, content: 'late B' });
  await Promise.all([first, second]);
  assert.deepEqual(shown(), { kind: 'error', hash: 'A' });
  await session.restore(shown(), yes, yes);
  assert.equal(write.mock.callCount(), 0);
});

test('ready empty preview is valid; stale button, double click and confirmation cancellation cannot submit', async (t) => {
  t.mock.method(api, 'gitShow', async (hash: string, path: string) => ({ hash, path, content: '' }));
  const pending = deferred<typeof saved>();
  const write = t.mock.method(api, 'gitRestore', () => pending.promise);
  const { session, shown } = fixture();
  await session.select('A');
  const stale = shown();
  await session.select('B');
  const ready = shown();
  await session.restore(stale, yes, yes);
  await session.restore(ready, yes, () => false);
  assert.equal(write.mock.callCount(), 0);
  const sent = session.restore(ready, yes, yes);
  await session.restore(ready, yes, yes);
  assert.deepEqual(write.mock.calls.map(c => c.arguments), [['B', note, base]]);
  session.invalidate();
  pending.resolve(saved);
  const result = await sent;
  assert.equal(result?.dialogStillOpen, false, 'never close a reopened dialog');
});

test('wrong path or hash, invalidated preview or unavailable opening version cannot restore', async (t) => {
  const { session, shown } = fixture();
  let result = { hash: 'A', path: 'other.md', content: 'other' };
  t.mock.method(api, 'gitShow', async () => result);
  const write = t.mock.method(api, 'gitRestore', async () => saved);
  for (const bad of [result, { ...result, path: note, hash: 'B' }]) {
    result = bad;
    await session.select('A');
    assert.equal(shown()?.kind, 'error');
    await session.restore(shown(), yes, yes);
  }
  result = { path: note, hash: 'A', content: 'A' };
  await session.select('A');
  session.invalidate();
  await session.restore(shown(), yes, yes);
  const noVersion = fixture(note, null);
  await noVersion.session.select('A');
  await noVersion.session.restore(noVersion.shown(), yes, yes);
  assert.equal(write.mock.callCount(), 0);
});

test('changing note, dirty edits, a conflict, a recovery draft or a newer version cannot be replaced', async (t) => {
  const write = t.mock.method(api, 'gitRestore', async () => saved);
  t.mock.method(api, 'gitShow', async (hash: string, path: string) => ({ hash, path, content: 'preview' }));
  const { session, shown } = fixture();
  await session.select('B');
  for (const changes of [
    { activePath: 'new-note.md' }, { contentPath: 'elsewhere.md' }, { dirty: true }, { noteLoading: true },
    { saveBlocked: 'conflict' }, { draftOffer: { content: 'mine' } }, { contentVersion: 'newer' },
  ]) {
    const changed = { ...clean, ...changes };
    let current: typeof clean | typeof changed = clean;
    const send = () => sameCleanEditor(current, note, base);
    await session.restore(shown(), send, () => { current = changed; return true; });
    assert.equal(write.mock.callCount(), 0);
    assert.deepEqual(restoredEditorPatch(changed, base, saved), {}, 'late response leaves the new editor alone');
  }
  assert.deepEqual(restoredEditorPatch(clean, base, saved), { content: saved.content, contentVersion: saved.version });
});
