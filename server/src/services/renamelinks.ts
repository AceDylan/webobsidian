import { createHash } from 'node:crypto';
import path from 'node:path';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import { exists, fileVersion, getVaultRoot, listMarkdownFiles, readFileTextVersioned, writeFileText } from './vault.js';

const md = /\.(?:md|markdown)$/i;
const strip = (p: string) => p.replace(md, '');
const base = (p: string) => path.posix.basename(p);
const digest = (s: string) => createHash('sha256').update(s).digest('base64url');
const fail = (status: number, s: string) => Object.assign(new Error(s), { status });
const parser = unified().use(remarkParse);
type Warning = 'ambiguous' | 'unsupported' | 'unreadable' | 'changed';
export interface LinkWarning { path: string; reason: Warning; count: number }
interface Edit { start: number; end: number; put: string }
interface Candidate { path: string; version: string; edits: Edit[]; selfHash?: string }
interface Plan {
  id: string; sourceVersion: string; notes: Candidate[]; skipped: LinkWarning[];
}

/** Only the identifiers actually resolvable by this app: bare note names and
 * full vault-relative paths. Never guess between duplicate (even case-only)
 * names, or count an explicitly qualified link to a different file. */
function makeLookup(files: string[]) {
  const names = new Map<string, Set<string>>();
  for (const file of files) {
    for (const key of new Set([strip(base(file)).toLowerCase(), strip(file).toLowerCase()])) {
      if (!names.has(key)) names.set(key, new Set());
      names.get(key)!.add(file);
    }
  }
  return (target: string) => names.get(strip(target).toLowerCase());
}

function safePath(s: string) {
  return !!s && !s.includes('\\') && !s.split('/').some(seg => !seg || seg.startsWith('.') || seg === 'node_modules');
}

type Span = [number, number];

// Match the Reading view's preprocessing (markdown.ts): stash code, remove
// comments, then stash display math *before* looking for inline math. A dollar
// inside any of those must not open/close a different formula. The temporary
// masks contain no delimiters; edits still use offsets in the untouched source.
function mathSpans(body: string): Span[] {
  if (!body.includes('$')) return [];
  const opaque = (s: string) => '\0'.repeat(s.length);
  const ranges = (text: string, re: RegExp): Span[] =>
    Array.from(text.matchAll(re), m => [m.index!, m.index! + m[0].length]);
  const masked = body.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, opaque).replace(/`[^`\n]+`/g, opaque);
  const blockComment = /^%%[ \t]*\n[\s\S]*?\n%%[ \t]*$/gm;
  const block = ranges(masked, blockComment);
  // Each removed block comment occupies whole lines. Blank out its delimiters
  // without allowing an inline comment to bridge the surrounding line breaks.
  const comments = [...block, ...ranges(
    block.length ? masked.replace(blockComment, m => '\n'.repeat(m.length)) : masked, /%%.+?%%/g,
  )].sort((a, b) => a[0] - b[0]);
  const pieces: string[] = [];
  let end = 0;
  for (const [a, b] of comments) { pieces.push(masked.slice(end, a)); end = b; }
  const src = pieces.join('') + masked.slice(end);
  const displayMath = /\$\$[\s\S]+?\$\$/g;
  const display = ranges(src, displayMath);
  const inline = ranges(display.length ? src.replace(displayMath, opaque) : src, /(?<![$\\])\$(?![\s$])(?:\\\$|[^$\n])+?(?<![\s\\])\$(?!\d|\$)/g);
  // Translate the two surviving delimiter characters back across any deleted
  // comments. Walking source order avoids a character map for large notes.
  let j = 0, deleted = 0;
  const original = (offset: number) => {
    while (j < comments.length && comments[j][0] - deleted <= offset) {
      deleted += comments[j][1] - comments[j][0];
      j++;
    }
    return offset + deleted;
  };
  const spans: Span[] = [];
  for (const [a, b] of [...display, ...inline].sort((x, y) => x[0] - y[0])) {
    const prev = spans.at(-1);
    if (prev && a <= prev[1]) prev[1] = Math.max(prev[1], b);
    else spans.push([a, b]);
  }
  return spans.map(([a, b]) => [original(a), original(b - 1) + 1]);
}

interface AstNode {
  type: string; children?: AstNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
}

/** Take offsets from the parser but slice the original bytes' text, not AST
 * values (which unescape markdown). This preserves frontmatter, line endings,
 * aliases, heading/block fragments, embeds and arbitrary untouched formatting. */
function inspect(raw: string, from: string, to: string, before: ReturnType<typeof makeLookup>, after: ReturnType<typeof makeLookup>) {
  const edits: Edit[] = [];
  let ambiguous = 0, unsupported = 0;
  if (!raw.includes('[[') || !raw.toLowerCase().includes(strip(base(from)).toLowerCase())) return { edits, ambiguous, unsupported };
  const open = /^\uFEFF?---[ \t]*\r?\n/.exec(raw);
  let offset = 0;
  if (open) {
    const end = /^(?:---|\.\.\.)[ \t]*\r?$/m.exec(raw.slice(open[0].length));
    if (!end) return { edits, ambiguous, unsupported: 1 }; // malformed frontmatter
    offset = open[0].length + end.index + end[0].length;
  }
  const body = raw.slice(offset);
  const protectedSpans: Span[] = [];
  const skip = new Set(['code', 'inlineCode', 'html', 'link', 'image', 'imageReference', 'linkReference', 'definition']);
  const visit = (node: AstNode) => {
    if (skip.has(node.type) && node.position) {
      protectedSpans.push([node.position.start.offset!, node.position.end.offset!]);
    } else node.children?.forEach(visit);
  };
  visit(parser.parse(body));
  // Obsidian comments are not CommonMark nodes. Ignore delimiters inside
  // existing protected nodes (e.g. a fenced code example containing %%).
  const comments: Span[] = [];
  let openComment = -1, protectedIndex = 0;
  for (const m of body.matchAll(/%%/g)) {
    const i = m.index!;
    while (protectedIndex < protectedSpans.length && protectedSpans[protectedIndex][1] <= i) protectedIndex++;
    if (protectedIndex < protectedSpans.length && protectedSpans[protectedIndex][0] <= i) continue;
    if (openComment < 0) openComment = i;
    else { comments.push([openComment, i + 2]); openComment = -1; }
  }
  if (openComment >= 0) comments.push([openComment, body.length]);
  for (const range of comments) protectedSpans.push(range);
  for (const range of mathSpans(body)) protectedSpans.push(range);
  protectedSpans.sort((a, b) => a[0] - b[0]);
  let span = 0;
  for (const match of body.matchAll(/\[\[([^\[\]\n\r|#]+)(?:[#|][^\[\]\n\r]*)?\]\]/g)) {
    const i = match.index!;
    while (span < protectedSpans.length && protectedSpans[span][1] <= i) span++;
    if (span < protectedSpans.length && protectedSpans[span][0] < i + match[0].length) continue;
    let k = i - 1;
    while (k >= 0 && body[k] === '\\') k--;
    if ((i - k - 1) % 2) continue;
    const target = match[1].trim();
    const found = before(target);
    if (!found?.has(from)) {
      // Relative or abbreviated folder spellings are not resolved by this app.
      if (!found && strip(base(target)).toLowerCase() === strip(base(from)).toLowerCase()) unsupported++;
      continue;
    }
    if (found.size !== 1) { ambiguous++; continue; }
    const withExt = md.test(target);
    const short = target.includes('/') ? to : base(to);
    const put = [short, to].map(p => withExt ? p : strip(p)).find(p => {
      const resolved = after(p);
      return p.trim() === p && !/[#|\[\]\\\r\n]/.test(p) && resolved?.size === 1 && resolved.has(to);
    });
    if (!put) { unsupported++; continue; }
    if (put === target) continue;
    const at = offset + i + 2 + match[1].indexOf(target);
    edits.push({ start: at, end: at + target.length, put });
  }
  return { edits, ambiguous, unsupported };
}

/** Stateless preview token: confirm regenerates from disk and must match the
 * exact vault, paths, source revision and approved set of per-file edits. No
 * retained note bodies, unbounded plan cache or stale link-graph dependency. */
async function planRename(from: string, to: string): Promise<Plan | null> {
  if (!md.test(from) || !md.test(to)) return null;
  if (!safePath(from) || !safePath(to)) throw fail(400, 'Expected visible vault-relative note paths');
  const files = (await listMarkdownFiles()).sort();
  if (!files.includes(from)) {
    if (await exists(from)) return null; // e.g. a folder with a .md suffix
    throw fail(404, 'Source note not found');
  }
  if (from === to || await exists(to)) throw fail(409, 'Destination already exists');
  const sourceVersion = await fileVersion(from);
  const before = makeLookup(files), after = makeLookup(files.map(p => p === from ? to : p));
  const notes: Candidate[] = [], skipped: LinkWarning[] = [];
  for (const p of files) {
    try {
      const { content, version } = await readFileTextVersioned(p);
      if (p === from && version !== sourceVersion) throw fail(409, 'Source changed during preview');
      const { edits, ambiguous, unsupported } = inspect(content, from, to, before, after);
      if (ambiguous) skipped.push({ path: p, reason: 'ambiguous', count: ambiguous });
      if (unsupported) skipped.push({ path: p, reason: 'unsupported', count: unsupported });
      if (edits.length) {
        // A lossy UTF-8 decode must never be written back to the user's file.
        if (content.includes('\uFFFD')) skipped.push({ path: p, reason: 'unreadable', count: edits.length });
        else notes.push({ path: p, version, edits, ...(p === from && { selfHash: digest(content) }) });
      }
    } catch (e) {
      if (p === from) throw e;
      skipped.push({ path: p, reason: 'unreadable', count: 0 });
    }
  }
  const id = digest(JSON.stringify([await getVaultRoot(), from, to, sourceVersion, notes, skipped]));
  return { id, sourceVersion, notes, skipped };
}

export async function previewRenameLinks(from: string, to: string) {
  const plan = await planRename(from, to);
  if (!plan) return null;
  return { id: plan.id, notes: plan.notes.map(n => ({ path: n.path, count: n.edits.length })), skipped: plan.skipped };
}

export async function confirmRenameLinks(
  from: string, to: string, id: string, updateLinks: boolean,
  move: (sourceVersion: string) => Promise<void>,
) {
  const plan = await planRename(from, to);
  if (!plan || plan.id !== id) throw fail(409, 'Rename preview changed. Review it again before renaming.');
  // No incoming reference is touched until the non-overwriting rename succeeds.
  await move(plan.sourceVersion);
  const updated: string[] = [];
  const skipped = plan.skipped.map(w => w.path === from ? { ...w, path: to } : w);
  if (updateLinks) for (const note of plan.notes) {
    const dest = note.path === from ? to : note.path;
    try {
      const { content, version } = await readFileTextVersioned(dest);
      // Moving the source changes its stat token. Its exact previewed content
      // hash binds self-links; the subsequent write is still version-conditional.
      if (note.selfHash ? digest(content) !== note.selfHash : version !== note.version) throw fail(409, 'Note changed');
      const chunks: string[] = [];
      let pos = 0;
      for (const e of note.edits) { chunks.push(content.slice(pos, e.start), e.put); pos = e.end; }
      chunks.push(content.slice(pos));
      await writeFileText(dest, chunks.join(''), version);
      updated.push(dest);
    } catch {
      // Never roll back unrelated edits or describe an already moved note as
      // not renamed. A partial batch is explicit and remains manually repairable.
      skipped.push({ path: dest, reason: 'changed', count: note.edits.length });
    }
  }
  return { updated, skipped };
}
