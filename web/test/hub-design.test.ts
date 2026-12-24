import assert from 'node:assert/strict';
import test from 'node:test';

// A frame whose parent is the Hub (same stand-in as hub-beacon.test.ts), and just enough of a page.
const listeners = new Set<(e: any) => void>();
const toParent: Array<{ data: any; origin: string }> = [];
const parent = { postMessage: (data: any, origin: string) => toParent.push({ data, origin }) };
const node = (tag: string, attrs: Record<string, string>, text: string, parentElement: unknown) => ({
  localName: tag, classList: (attrs.class ?? '').split(' ').filter(Boolean), textContent: text, parentElement,
  getAttribute: (name: string) => attrs[name] ?? null, matches: () => tag === 'button', querySelector: () => null, closest: () => null,
  getBoundingClientRect: () => ({ left: 1, top: 2, width: 3, height: 4 }),
});
const html = {}, body = node('body', {}, 'the note as written', html);
let at: unknown = null;
Object.assign(globalThis as any, {
  window: {
    top: parent, self: {}, parent,
    addEventListener: (type: string, fn: any) => type === 'message' && listeners.add(fn),
    removeEventListener: (type: string, fn: any) => type === 'message' && listeners.delete(fn),
  },
  document: { documentElement: html, elementFromPoint: () => at },
  location: { hash: '', pathname: '/' },
});
const hub = await import('../src/lib/hub.ts');
const { answerHubDesign } = await import('../src/lib/hubDesign.ts');
const HUB = 'https://hub.example.test:5526';
hub.rememberHub({ url: HUB, sso: true });
const send = (data: object, extra: object = {}) =>
  [...listeners].forEach((fn) => fn({ source: parent, origin: HUB, data: { source: 'hub', type: 'design', id: 1, x: 5, y: 5, ...data }, ...extra }));

test('the Hub learns what is at a spot; strangers and malformed questions get nothing', () => {
  const stop = answerHubDesign();
  at = node('button', { class: 'tab active', title: 'Graph' }, 'x', body);
  send({}, { origin: 'https://evil.example' });
  send({}, { source: {} });
  send({ id: 'x' });
  send({ x: undefined });
  send({ type: 'beacon' });
  assert.deepEqual(toParent, []);
  send({});
  const rect = { x: 1, y: 2, w: 3, h: 4 };
  assert.deepEqual(toParent.splice(0), [{
    data: { source: 'webobsidian', type: 'design', id: 1, page: '/', chain: [
      { tag: 'button', id: '', cls: ['tab', 'active'], name: 'Graph', ...rect }, { tag: 'body', id: '', cls: [], name: '', ...rect },
    ] }, origin: HUB,
  }]);
  stop();
  assert.equal(listeners.size, 0);
});

test('a name shaped like a key stays here, and a spot with nothing answers an empty chain', () => {
  const stop = answerHubDesign();
  at = node('button', {}, 'wok_' + 'a1'.repeat(16), body);
  send({});
  assert.equal(toParent.splice(0)[0].data.chain[0].name, '');
  at = null;
  send({});
  assert.deepEqual(toParent.splice(0)[0].data.chain, []);
  stop();
});
