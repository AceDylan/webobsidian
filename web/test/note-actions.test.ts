import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { api } from '../src/lib/api';
import { useStore, GRAPH_PATH } from '../src/lib/store';
import { findAnchor, findHeading, outline } from '../src/lib/headings';
import { renderMarkdown } from '../src/lib/markdown';
import { followRenderedWikilink } from '../src/lib/renderedWikilink';
import { parseFragment, type DefaultTreeAdapterMap } from 'parse5';
import { consumeHeadingJump } from '../src/lib/headingJump';
import { captureUploadOrigin, insertPendingAttachment, uploadNoteImages, type PendingAttachment } from '../src/lib/noteAttachments';
import { paneSelection, selectionSearchItems } from '../src/lib/selectionSearch';
import { MOBILE_QUERY, COMPACT_QUERY } from '../src/lib/useIsMobile';

let viewport = '';
const noop = () => {};
(globalThis as any).window = { setTimeout: noop, clearTimeout: noop, matchMedia: (query: string) => ({ matches: viewport === query }) };
const files = new Map<string, string>();
let reads: string[], resolves: string[], creates: string[];
const s = () => useStore.getState();
function deferred<T>() {
  let resolve!: (x: T) => void;
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}
beforeEach(() => {
  files.clear(); files.set('A.md', '# A\n\n## 回滚\n\n## 回滚'); files.set('B.md', '# B');
  reads = []; resolves = []; creates = []; viewport = '';
  api.read = async path => {
    reads.push(path);
    if (!files.has(path)) throw new Error('Not found');
    return { path, content: files.get(path)!, version: 'v1', encoding: 'utf8' };
  };
  api.resolve = async target => {
    resolves.push(target);
    return { target, path: files.has(target + '.md') ? target + '.md' : null };
  };
  api.write = async (path, content) => {
    files.set(path, content);
    return { ok: true, path, version: 'v2' };
  };
  useStore.setState({ activePath: null, contentPath: null, noteLoading: false, content: '', dirty: false,
    draftOffer: null, saveBlocked: null, tree: null, tabs: [], history: [], histIndex: -1, headingJump: null,
    viewMode: 'live', mobileDrawer: null, searchQuery: '', searchRequestId: 0, leftOpen: false, toast: '',
    createNote: async path => { creates.push(path); } });
});

test('outline uses real Markdown headings and source lines, including CRLF/frontmatter, formatting and duplicate labels', () => {
  const md = ['---', '# hidden', '---', '~~~', '# literal', '~~~', '  ## **回滚** ###', '',
    '回滚', '=====', '', '## Café'].join('\r\n');
  assert.deepEqual(outline(md).map(h => [h.text, h.level, h.line, h.occurrence]),
    [['回滚', 2, 7, 0], ['回滚', 1, 9, 1], ['Café', 2, 12, 0]]);
  assert.equal(findHeading(md, { text: 'Cafe\u0301' })?.line, 12);
});

for (const mode of ['reading', 'live', 'source'] as const) {
  test(mode + ': explicit note#heading loads once; outline targets the second duplicate with the same navigator', async () => {
    await s().openFile('B.md'); s().setViewMode(mode); s().setMobileDrawer('right');
    await s().openWikilink('A#回滚|转到回滚');
    assert.deepEqual(resolves, ['A']); assert.deepEqual(reads, ['B.md', 'A.md']); assert.deepEqual(creates, []);
    assert.equal(s().activePath, 'A.md');
    let state = EditorState.create({ doc: s().content, extensions: [EditorState.readOnly.of(mode === 'reading')] });
    const jump = (line: number) => {
      const pos = state.doc.line(line).from;
      state = state.update({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'start' }) }).state;
    };
    assert.equal(consumeHeadingJump(s().headingJump!, state.doc.toString(), jump), true);
    assert.equal(state.doc.lineAt(state.selection.main.head).number, 3);
    assert.equal(s().mobileDrawer, null);
    const second = outline(s().content)[2];
    await s().openFile('A.md', { heading: second }); // exactly the outline button action
    consumeHeadingJump(s().headingJump!, state.doc.toString(), jump);
    assert.equal(state.doc.lineAt(state.selection.main.head).number, 5);
    assert.equal(reads.length, 2);
  });
}

test('in-note links use current unsaved text without reading, saving or creating; split-note source wins over main', async () => {
  await s().openFile('A.md'); s().setContent('# A\n## Unsaved');
  await s().openWikilink('#Unsaved');
  assert.equal(s().dirty, true); assert.deepEqual(resolves, []);
  assert.equal(consumeHeadingJump(s().headingJump!, s().content, line => assert.equal(line, 2)), true);
  assert.equal(files.get('A.md')!.includes('Unsaved'), false);
  await s().openWikilink('#B', 'B.md');
  assert.equal(s().activePath, 'B.md'); assert.equal(s().headingJump?.target.text, 'B');
  assert.deepEqual(creates, []);
});

test('missing source/target/heading (including same note) does not switch, close a drawer or create any filename', async () => {
  await s().openFile('B.md'); s().setMobileDrawer('right');
  for (const raw of ['Missing#回滚', 'A#Missing', '#Missing', '#']) {
    await s().openWikilink(raw);
    assert.match(s().toast, /not found/i);
    assert.equal(s().activePath, 'B.md'); assert.equal(s().mobileDrawer, 'right');
    assert.equal(s().headingJump, null);
  }
  assert.deepEqual(creates, []);
  await s().openWikilink('Ordinary');
  assert.deepEqual(creates, ['Ordinary.md']); // no change to ordinary missing note semantics
});

test('a slow wiki resolve and a late editor mount cannot steal navigation after another note opens', async () => {
  await s().openFile('A.md');
  const delayed = deferred<{ target: string; path: string }>();
  api.resolve = () => delayed.promise;
  const earlier = s().openWikilink('A#回滚');
  await s().openFile('B.md'); delayed.resolve({ target: 'A', path: 'A.md' }); await earlier;
  assert.equal(s().activePath, 'B.md'); assert.equal(s().headingJump, null);
  await s().openWikilink('#B'); const old = s().headingJump!;
  await s().openFile('A.md'); s().setMobileDrawer('right');
  assert.equal(consumeHeadingJump(old, s().content, () => assert.fail('stale jump')), false);
  assert.equal(s().mobileDrawer, 'right');
});

const fakeImage = { type: 'image/png', name: 'synthetic.png' } as File;
test('switching A→B during a multi-image upload does not touch B; recorded uploads can later be inserted explicitly into A', async () => {
  await s().openFile('A.md'); const origin = captureUploadOrigin()!;
  const hold = deferred<{ path: string }>();
  const pending: PendingAttachment[] = [];
  let n = 0;
  api.upload = () => n++ ? Promise.resolve({ path: 'attachments/2.png' }) : hold.promise;
  const done = uploadNoteImages(origin, [fakeImage, fakeImage], (item, ok) => { assert.equal(ok, false); pending.push(item); }, e => { throw e; });
  await s().openFile('B.md'); hold.resolve({ path: 'attachments/1.png' }); await done;
  assert.deepEqual(pending.map(p => p.note), ['A.md', 'A.md']);
  assert.equal(s().content, '# B'); assert.equal(s().dirty, false);
  assert.equal(insertPendingAttachment(pending[0]), false);
  await s().openFile('A.md'); s().setContent(s().content + '\nnew typing');
  assert.equal(insertPendingAttachment(pending[1]), true);
  assert.match(s().content, /new typing\n!\[\[attachments\/2.png\]\]/); assert.equal(s().content.includes('1.png'), false);
});

test('same note reopened is a different upload owner; reading/non-note/loading panes cannot take an attachment', async () => {
  await s().openFile('A.md'); const origin = captureUploadOrigin()!;
  const hold = deferred<{ path: string }>(); api.upload = () => hold.promise;
  let inserted = true;
  const done = uploadNoteImages(origin, [fakeImage], (_, ok) => { inserted = ok; }, e => { throw e; });
  await s().openFile('B.md'); await s().openFile('A.md');
  hold.resolve({ path: 'saved.png' }); await done;
  assert.equal(inserted, false); assert.equal(s().dirty, false);
  s().setViewMode('reading'); assert.equal(captureUploadOrigin(), null);
  s().setViewMode('source'); useStore.setState({ noteLoading: true }); assert.equal(captureUploadOrigin(), null);
  useStore.setState({ noteLoading: false, contentPath: 'B.md' }); assert.equal(captureUploadOrigin(), null);
  useStore.setState({ activePath: GRAPH_PATH, contentPath: GRAPH_PATH }); assert.equal(captureUploadOrigin(), null);
});

test('on the original editor, attachment completion preserves typing and a failed upload never inserts a link', async () => {
  await s().openFile('A.md'); const origin = captureUploadOrigin()!;
  const hold = deferred<{ path: string }>();
  let n = 0;
  api.upload = () => n++ ? Promise.reject(new Error('offline')) : hold.promise;
  let successes = 0, failures = 0;
  const done = uploadNoteImages(origin, [fakeImage, fakeImage], (_, ok) => { assert.equal(ok, true); successes++; },
    err => { assert.match(String(err), /offline/); failures++; });
  s().setContent('typed during upload'); hold.resolve({ path: 'attachments/only.png' }); await done;
  assert.equal(s().content, 'typed during upload\n![[attachments/only.png]]\n');
  assert.equal(successes, 1); assert.equal(failures, 1);
});

for (const screen of [MOBILE_QUERY, COMPACT_QUERY, 'desktop']) {
  test('selected-text entry sends the whole query and issues fresh requests: ' + screen, () => {
    viewport = screen; const sel = '前段文字 ' + 'very long query '.repeat(3) + ' 原样保留';
    const [action] = selectionSearchItems(sel);
    assert.equal(selectionSearchItems(' \n ').length, 0);
    assert.ok(!action.label.includes('原样保留'));
    action.onClick!(); assert.equal(s().leftPanel, 'search'); assert.equal(s().leftOpen, true);
    assert.equal(s().mobileDrawer, screen === 'desktop' ? null : 'left');
    assert.equal(s().searchQuery, sel); assert.equal(s().searchRequestId, 1);
    s().setSearchQuery('intervening typing'); action.onClick!(); action.onClick!();
    assert.equal(s().searchQuery, sel); assert.equal(s().searchRequestId, 3);
  });
}

test('a heading target that disappears or loses its heading cannot flush the current draft or fall back by basename', async () => {
  await s().openFile('B.md'); s().setContent('unsaved B'); s().setMobileDrawer('right');
  await s().openWikilink('A#not present');
  assert.equal(s().dirty, true); assert.equal(files.get('B.md'), '# B');
  api.read = async () => ({ path: 'Other/A.md', content: '## 回滚', version: 'other', encoding: 'utf8' });
  await s().openWikilink('A#回滚');
  assert.equal(s().activePath, 'B.md'); assert.equal(s().content, 'unsaved B');
  assert.equal(s().dirty, true); assert.equal(files.get('B.md'), '# B'); assert.equal(s().mobileDrawer, 'right');
  assert.equal(s().headingJump, null); assert.deepEqual(creates, []); assert.match(s().toast, /not found/i);
});

test('selection from a read-only widget stays in its own pane, with the editor selection as fallback', () => {
  const node = {}, outside = {};
  const selection = { anchorNode: node, focusNode: node, toString: () => 'rendered text' };
  const root = { ownerDocument: { getSelection: () => selection }, contains: (n: unknown) => n === node } as unknown as HTMLElement;
  assert.equal(paneSelection(root, 'editor text'), 'rendered text');
  selection.focusNode = outside;
  assert.equal(paneSelection(root), '');
  assert.equal(paneSelection(root, 'editor text'), 'editor text');
});

test('split preview and live embeds preserve the author of a relative link at every depth', async () => {
  const host = 'Preview.md', outer = '架构/Note #roadmap & 100%.md', inner = 'Archive/Inner.md';
  files.set(host, '# Shared\n\n[[#Shared|host]]\n\n![[Outer]]');
  files.set(outer, '# Shared\n\n[[#Shared|outer]]\n\n![[Inner]]');
  files.set(inner, '# Shared\n\n[[#Shared|inner]]\n\n[[#^here|block]]\n\nTarget paragraph ^here');
  files.set('A.md', '# Shared'); // same heading also exists in the active editor
  await s().openFile('A.md');
  const resolveEmbed = async (name: string) => {
    const path = name === 'Outer' ? outer : name === 'Inner' ? inner : '';
    return files.has(path) ? { path, content: files.get(path)! } : null;
  };
  type Node = DefaultTreeAdapterMap['node'];
  const links = new Map<string, Pick<Element, 'getAttribute'>>();
  function scan(n: Node) {
    if ('tagName' in n && n.tagName === 'a') {
      const label = n.childNodes.map(c => 'value' in c ? c.value : '').join('');
      links.set(label, { getAttribute: name => n.attrs.find(a => a.name === name)?.value ?? null });
    }
    if ('childNodes' in n) n.childNodes.forEach(scan);
  }
  // These are the two render roots used by Preview and CodeMirror's embed provider.
  for (const path of [host, outer]) {
    links.clear();
    scan(parseFragment(await renderMarkdown(files.get(path)!, { rawUrl: x => x, sourcePath: path, resolveEmbed })));
    for (const [label, expected] of [...(path === host ? [['host', host]] : []), ['outer', outer], ['inner', inner], ['block', inner]]) {
      const anchor = links.get(label); assert.ok(anchor);
      let navigation: Promise<void> | undefined;
      followRenderedWikilink(anchor, path, (link, origin) => { navigation = s().openWikilink(link, origin); });
      await navigation;
      assert.equal(s().activePath, expected);
      assert.equal(consumeHeadingJump(s().headingJump!, s().content, line =>
        assert.equal(line, label === 'block' ? 7 : 1)), true);
    }
  }
  assert.deepEqual(resolves, []); assert.deepEqual(creates, []);
});

test('outgoing block links open the block itself, including following IDs for lists and quotes', async () => {
  files.set('Target.md', [
    '# Paragraph', '', '```md', 'ignore ^para', '```', '', 'First line', 'Second **line** ^Para', '',
    '- One', '- Two', '', '^my-list', '', '> Quote', '> continued', '', '^quote-id',
  ].join('\r\n'));
  await s().openFile('B.md');
  for (const [id, line] of [['para', 7], ['MY-list', 10], ['quote-id', 15]] as const) {
    await s().openWikilink('Target#^' + id + '|打开引用');
    assert.equal(s().activePath, 'Target.md');
    assert.equal(consumeHeadingJump(s().headingJump!, s().content.replace(/\r\n/g, '\n'), actual => assert.equal(actual, line)), true);
  }
  assert.deepEqual(creates, []);
  s().setContent('# Unsaved\n\nThis belongs to a new block ^draft'); const n = reads.length;
  await s().openWikilink('#^draft'); assert.equal(reads.length, n); assert.equal(s().dirty, true);
  assert.equal(consumeHeadingJump(s().headingJump!, s().content, line => assert.equal(line, 3)), true);
});

test('missing, invalid, or literal block IDs never flush the existing draft or create a note', async () => {
  files.set('Literal.md', ['---', 'title: ^literal', '---', '# literal', '', '~~~', 'code ^literal', '~~~', '',
    'inline `^literal`', '', 'escaped \\^literal', '', 'detached ^literal in prose'].join('\n'));
  await s().openFile('B.md'); s().setContent('Unsent!'); s().setMobileDrawer('right');
  for (const target of ['Missing#^id', 'Literal#^literal', 'B#^', 'Literal#^not a real ID']) {
    await s().openWikilink(target);
    assert.match(s().toast, /not found/i); assert.equal(s().activePath, 'B.md');
    assert.equal(s().content, 'Unsent!'); assert.equal(s().dirty, true); assert.equal(s().mobileDrawer, 'right');
  }
  assert.equal(findAnchor('^detached', { kind: 'block', text: 'detached' }), undefined);
  assert.equal(files.get('B.md'), '# B'); assert.deepEqual(creates, []);
});
