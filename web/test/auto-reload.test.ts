import assert from 'node:assert/strict';
import test from 'node:test';

const { autoReload, buildOf, isQuiet, IDLE_MS, NOTICE_MS } = await import('../src/lib/autoReload.ts');
const { liveSocket } = await import('../src/lib/liveSocket.ts');
const settle = () => new Promise((resolve) => setImmediate(resolve));

test('a build is the set of hashed assets the page loads', () => {
  const html = (js: string) => `<link rel="stylesheet" crossorigin href="/assets/index-B.css"><script type="module" crossorigin src="/assets/index-${js}.js"></script>`;
  assert.equal(buildOf(html('A')), '/assets/index-A.js /assets/index-B.css');
  assert.notEqual(buildOf(html('A')), buildOf(html('C')));
  assert.equal(buildOf('<form action="/login"></form>'), '');
});

test('quiet: hidden and untouched, half a minute of peace, or only just back', () => {
  const at = (o: object) => isQuiet({ now: 100_000, hidden: false, lastInput: 0, shownAt: 0, ...o });
  assert.equal(at({}), true);
  assert.equal(at({ lastInput: 90_000 }), false);
  assert.equal(at({ hidden: true, lastInput: 98_000 }), false);
  assert.equal(at({ hidden: true, lastInput: 90_000 }), true);
  assert.equal(at({ lastInput: 50_000, shownAt: 95_000 }), true);
  assert.equal(at({ lastInput: 97_000, shownAt: 95_000 }), false);
});

function page(t: any, over: object = {}) {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const s = { now: 1_000_000, last: 0, busy: false, build: 'old' as string | null, reloads: 0, notes: [] as unknown[] };
  const kept = new Map<string, string>();
  const updater = autoReload({
    running: 'old', serving: async () => s.build, busy: () => s.busy, reload: () => { s.reloads++; },
    moment: () => ({ now: s.now, hidden: false, lastInput: s.last, shownAt: 0 }),
    onWaiting: (spent) => s.notes.push(spent), onGone: () => s.notes.push('gone'), key: 'k',
    storage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) }, ...over,
  });
  const pass = async (ms: number) => {
    for (let i = 0; i < ms; i += 5_000) { s.now += 5_000; t.mock.timers.tick(5_000); await settle(); await settle(); }
  };
  return { s, updater, pass };
}

test('the same build, or no answer: nothing happens', async (t) => {
  const { s, updater, pass } = page(t);
  await updater.check(true); await pass(120_000);
  s.build = null; await updater.check(true); await pass(120_000);
  assert.deepEqual([s.reloads, s.notes], [0, []]);
});

test('a new build reloads an idle page once, and never again for that build', async (t) => {
  const { s, updater, pass } = page(t);
  s.build = 'new'; await updater.check(true); await pass(120_000);
  assert.equal(s.reloads, 1);
});

test('unsaved text waits, says so once, and goes when it is saved', async (t) => {
  const { s, updater, pass } = page(t);
  s.build = 'new'; s.busy = true; await updater.check(true); await pass(NOTICE_MS + 60_000);
  assert.deepEqual([s.reloads, s.notes], [0, [false]]);
  s.busy = false; s.last = s.now; await pass(IDLE_MS - 5_000);
  assert.equal(s.reloads, 0);
  await pass(10_000);
  assert.equal(s.reloads, 1);
});

test('a build that was tried already, or cannot be remembered, is only announced', async (t) => {
  const tried = page(t, { storage: { getItem: () => '["new"]', setItem: () => {} } });
  tried.s.build = 'new'; await tried.updater.check(true); await tried.pass(10_000);
  assert.deepEqual([tried.s.reloads, tried.s.notes], [0, [true]]);
  t.mock.timers.reset();
  const forgetful = page(t, { storage: null });
  forgetful.s.build = 'new'; await forgetful.updater.check(true); await forgetful.pass(10_000);
  assert.deepEqual([forgetful.s.reloads, forgetful.s.notes], [0, [true]]);
});

test('a new build that is rolled back while waiting is forgotten', async (t) => {
  const { s, updater, pass } = page(t);
  s.build = 'new'; s.busy = true; await updater.check(true);
  s.build = 'old'; await updater.check(true); s.busy = false; await pass(120_000);
  assert.deepEqual([s.reloads, s.notes], [0, ['gone']]);
});

test('the live connection comes back by itself, slower each time, and reports it', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heard = new Map<string, () => void>();
  const target = { addEventListener: (k: string, f: () => void) => heard.set(k, f), removeEventListener: (k: string) => heard.delete(k) };
  (globalThis as any).window = target;
  (globalThis as any).document = { ...target, hidden: false };
  const sockets: any[] = [], got: unknown[] = [];
  let back = 0, signedIn = true;
  const stop = liveSocket({
    open: () => { const ws: any = { close: () => {} }; sockets.push(ws); return ws; },
    allowed: async () => signedIn,
    onMessage: (m) => got.push(m.type), onBack: () => { back++; },
  });
  const wait = async (ms: number) => { t.mock.timers.tick(ms); await settle(); };
  sockets[0].onopen(); sockets[0].onmessage({ data: '{"type":"fs"}' }); sockets[0].onmessage({ data: 'not json' });
  assert.deepEqual([got, back], [['fs'], 0]);
  sockets[0].onclose(); await wait(1_000); assert.equal(sockets.length, 2);
  sockets[1].onclose(); await wait(1_000); assert.equal(sockets.length, 2);
  await wait(1_000); assert.equal(sockets.length, 3);
  sockets[2].onclose(); heard.get('online')!(); await settle(); assert.equal(sockets.length, 4);
  sockets[3].onopen(); assert.equal(back, 1);
  // Signed out meanwhile: no handshake that a proxy would answer with a login box.
  signedIn = false; sockets[3].onclose(); await wait(1_000); await wait(30_000); assert.equal(sockets.length, 4);
  signedIn = true; await wait(30_000); assert.equal(sockets.length, 5);
  stop(); sockets[4].onclose(); await wait(60_000); assert.equal(sockets.length, 5);
});
