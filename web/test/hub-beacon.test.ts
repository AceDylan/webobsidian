import assert from 'node:assert/strict';
import test from 'node:test';

// A frame whose parent is the Hub (same stand-in as hub-note.test.ts).
const listeners = new Set<(e: any) => void>();
const toParent: Array<{ data: any; origin: string }> = [];
const parent = { postMessage: (data: any, origin: string) => toParent.push({ data, origin }) };
(globalThis as any).window = {
  top: parent, self: {}, parent, innerWidth: 1200, innerHeight: 800,
  addEventListener: (type: string, fn: any) => type === 'message' && listeners.add(fn),
  removeEventListener: (type: string, fn: any) => type === 'message' && listeners.delete(fn),
};
const hub = await import('../src/lib/hub.ts');
const { answerHubBeacon, coreSpot, provideCore } = await import('../src/lib/hubBeacon.ts');
const HUB = 'https://hub.example.test:5526';
hub.rememberHub({ url: HUB, sso: true });
const send = (data: unknown, extra: object = {}) => [...listeners].forEach((fn) => fn({ source: parent, origin: HUB, data, ...extra }));
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const yes = () => true, no = () => false;

test('the Hub gets the core on screen; strangers and malformed questions get nothing', async () => {
  const stop = answerHubBeacon(yes);
  const off = provideCore(() => ({ x: 491.4, y: 380.6, r: 145.7 }));
  send({ source: 'hub', type: 'beacon', id: 1, wait: 0 }, { origin: 'https://evil.example' });
  send({ source: 'hub', type: 'beacon', id: 2, wait: 0 }, { source: {} });
  send({ source: 'hub', type: 'beacon', id: 'x', wait: 0 });
  await pause(5);
  assert.deepEqual(toParent, []);
  send({ source: 'hub', type: 'beacon', id: 3, wait: 0 });
  await pause(5);
  assert.deepEqual(toParent.splice(0), [{ data: { source: 'webobsidian', type: 'beacon', id: 3, x: 491, y: 381, r: 146 }, origin: HUB }]);
  off();
  send({ source: 'hub', type: 'beacon', id: 4 });
  await pause(5);
  assert.deepEqual(toParent.splice(0).map((m) => m.data), [{ source: 'webobsidian', type: 'beacon', id: 4, none: true }]);
  stop();
  assert.equal(listeners.size, 0);
});

test('a core outside the frame does not count', async () => {
  for (const at of [{ x: -1, y: 10, r: 9 }, { x: 10, y: 801, r: 9 }, { x: 10, y: 10, r: 0 }]) {
    const off = provideCore(() => at);
    assert.equal(await coreSpot(0, yes), null, JSON.stringify(at));
    off();
  }
});

test('waits for the galaxy to mount and to stop moving', async () => {
  const places = [null, null, { x: 600, y: 400, r: 90 }, { x: 491, y: 400, r: 90 }, { x: 491, y: 400, r: 90 }];
  const off = provideCore(() => (places.length > 1 ? places.shift()! : places[0]));
  assert.deepEqual(await coreSpot(900, yes), { x: 491, y: 400, r: 90 });
  off();
});

test('with a note open there is nothing to wait for', async () => {
  const t0 = Date.now();
  assert.equal(await coreSpot(900, no), null);
  assert.ok(Date.now() - t0 < 100);
});
