import assert from 'node:assert/strict';
import test from 'node:test';

// A frame whose parent is the Hub: messages in through window listeners, answers
// out through postMessage on the sending window.
const listeners = new Set<(e: any) => void>();
const toParent: Array<{ data: any; origin: string }> = [];
const parent = { postMessage: (data: any, origin: string) => toParent.push({ data, origin }) };
(globalThis as any).window = {
  top: parent,
  self: {},
  parent,
  addEventListener: (type: string, fn: any) => type === 'message' && listeners.add(fn),
  removeEventListener: (type: string, fn: any) => type === 'message' && listeners.delete(fn),
};

const hub = await import('../src/lib/hub.ts');
const note = await import('../src/lib/hubNote.ts');
const HUB = 'https://hub.example.test:5526';
const send = (data: unknown, extra: object = {}) =>
  [...listeners].forEach((fn) => fn({ source: parent, origin: HUB, data, ...extra }));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('note paths: vault-relative only', () => {
  assert.equal(note.cleanNotePath(' 项目/HaloWebUI.md '), '项目/HaloWebUI.md');
  for (const bad of ['../x.md', '/etc/passwd', '.obsidian/app.json', 'a//b.md', 'a\\b.md', '', 42, 'x\u0000.md', 'a/.git/config']) {
    assert.equal(note.cleanNotePath(bad), '', JSON.stringify(bad));
  }
});

test('without a known Hub nothing is announced and nothing is accepted', async () => {
  const opened: string[] = [];
  const stop = note.onHubOpenNote(async (p) => { opened.push(p); return { ok: true }; });
  send({ source: 'hub', type: 'open-note', id: 1, path: 'a.md' });
  await settle();
  assert.deepEqual(opened, []);
  assert.deepEqual(toParent, []);
  stop();
});

test('ready is announced to the Hub origin; only the Hub can open notes, and it gets an answer', async () => {
  hub.rememberHub({ url: HUB, sso: true });
  const opened: string[] = [];
  const stop = note.onHubOpenNote(async (p) => {
    if (p === 'missing.md') throw new Error('404');
    opened.push(p);
    return { ok: true };
  });
  assert.deepEqual(toParent.shift(), { data: { source: 'webobsidian', type: 'ready' }, origin: HUB });

  send({ source: 'hub', type: 'open-note', id: 1, path: 'a.md' }, { origin: 'https://evil.example' });
  send({ source: 'hub', type: 'open-note', id: 2, path: 'a.md' }, { source: {} });
  send({ source: 'hub', type: 'theme', theme: 'dark' });
  await settle();
  assert.deepEqual(opened, []);
  assert.deepEqual(toParent, []);

  send({ source: 'hub', type: 'open-note', id: 3, path: '项目/HaloWebUI.md' });
  send({ source: 'hub', type: 'open-note', id: 4, path: '../secret.md' });
  send({ source: 'hub', type: 'open-note', id: 5, path: 'missing.md' });
  await settle();
  await settle();
  assert.deepEqual(opened, ['项目/HaloWebUI.md']);
  assert.deepEqual(
    toParent.map((m) => [m.origin, m.data.type, m.data.id, m.data.ok]).sort((a, b) => a[2] - b[2]),
    [
      [HUB, 'open-note', 3, true],
      [HUB, 'open-note', 4, false],
      [HUB, 'open-note', 5, false],
    ],
  );

  stop();
  toParent.length = 0;
  send({ source: 'hub', type: 'open-note', id: 6, path: 'a.md' });
  await settle();
  assert.deepEqual(toParent, []);
});

test('open-note answers carry a reason; save-blocked names the note we stayed on', async () => {
  toParent.length = 0;
  const stop = note.onHubOpenNote(async (p) => {
    if (p === 'blocked.md') return { ok: false, reason: 'save-blocked', holding: 'B.md' };
    if (p === 'missing.md') throw Object.assign(new Error('Not found'), { status: 404 });
    if (p === 'expired.md') throw Object.assign(new Error('Expired'), { status: 401 });
    if (p === 'broken.md') throw new Error('network');
    if (p === 'unconfirmed.md') return undefined as any; // a broken callback must fail closed
    return { ok: true };
  });
  toParent.length = 0; // drop ready
  send({ source: 'hub', type: 'open-note', id: 'a', path: 'blocked.md' });
  send({ source: 'hub', type: 'open-note', id: 'b', path: 'missing.md' });
  send({ source: 'hub', type: 'open-note', id: 'c', path: 'broken.md' });
  send({ source: 'hub', type: 'open-note', id: 'd', path: '../x.md' });
  send({ source: 'hub', type: 'open-note', id: 'e', path: 'fine.md' });
  send({ source: 'hub', type: 'open-note', id: 'g', path: 'expired.md' });
  send({ source: 'hub', type: 'open-note', id: 'f', path: 'unconfirmed.md' });
  await settle();
  await settle();
  const byId = Object.fromEntries(toParent.map((m) => [m.data.id, m.data]));
  assert.deepEqual(byId.a, { source: 'webobsidian', type: 'open-note', id: 'a', ok: false, reason: 'save-blocked', holding: 'B.md' });
  assert.deepEqual(byId.b, { source: 'webobsidian', type: 'open-note', id: 'b', ok: false, reason: 'not-found' });
  assert.deepEqual(byId.c, { source: 'webobsidian', type: 'open-note', id: 'c', ok: false, reason: 'error' });
  assert.deepEqual(byId.d, { source: 'webobsidian', type: 'open-note', id: 'd', ok: false, reason: 'invalid' });
  assert.deepEqual(byId.e, { source: 'webobsidian', type: 'open-note', id: 'e', ok: true });
  assert.equal(byId.g.reason, 'reauth');
  assert.deepEqual(byId.f, { source: 'webobsidian', type: 'open-note', id: 'f', ok: false, reason: 'error' });
  assert(toParent.every((m) => m.origin === HUB));
  stop();
});

test('draft state is posted after ready and on every flip; flush is answered', async () => {
  toParent.length = 0;
  let state = { dirty: false, blocked: false, path: 'A.md' as string | null };
  const subs = new Set<() => void>();
  let flushResult = { ok: true, dirty: false };
  const stop = note.onHubOpenNote(async () => ({ ok: false }), {
    flush: async () => flushResult,
    draft: { get: () => state, subscribe: (fn) => (subs.add(fn), () => subs.delete(fn)) },
  });
  const change = (next: typeof state) => {
    state = next;
    subs.forEach((fn) => fn());
  };
  assert.deepEqual(toParent.map((m) => m.data), [
    { source: 'webobsidian', type: 'ready' },
    { source: 'webobsidian', type: 'draft', dirty: false, blocked: false, path: 'A.md' },
  ]);
  toParent.length = 0;
  change({ dirty: false, blocked: false, path: 'B.md' }); // no flip: nothing sent
  change({ dirty: true, blocked: false, path: 'B.md' });
  change({ dirty: true, blocked: false, path: 'B.md' });
  change({ dirty: true, blocked: true, path: 'B.md' });
  change({ dirty: false, blocked: false, path: 'B.md' });
  assert.deepEqual(toParent.map((m) => [m.data.type, m.data.dirty, m.data.blocked, m.data.path]), [
    ['draft', true, false, 'B.md'],
    ['draft', true, true, 'B.md'],
    ['draft', false, false, 'B.md'],
  ]);

  toParent.length = 0;
  send({ source: 'hub', type: 'flush', id: 7 });
  await settle();
  await settle();
  flushResult = { ok: false, dirty: true };
  send({ source: 'hub', type: 'flush', id: 8 });
  send({ source: 'hub', type: 'flush', id: 9 }, { origin: 'https://evil.example' });
  await settle();
  await settle();
  assert.deepEqual(toParent.map((m) => m.data), [
    { source: 'webobsidian', type: 'flush', id: 7, ok: true, dirty: false },
    { source: 'webobsidian', type: 'flush', id: 8, ok: false, dirty: true },
  ]);

  stop();
  toParent.length = 0;
  change({ dirty: true, blocked: false, path: 'B.md' });
  send({ source: 'hub', type: 'flush', id: 10 });
  await settle();
  assert.deepEqual(toParent, [], 'nothing after unsubscribe');
  assert.equal(subs.size, 0);
});
