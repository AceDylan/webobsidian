import { promises as fs } from 'node:fs';
import MiniSearch from 'minisearch';
import { getSettings } from './settings.js';
import { INDEX_FILE, config } from '../config.js';
import { fileVersion, listMarkdownFiles, readFileText, readFileTextVersioned } from './vault.js';
import { parseNote } from './markdown.js';
import { TOKENIZER_ID, buildQuery, hasCjk, tokenize, type QueryNode } from './tokenize.js';

/**
 * QMD — the WebObsidian search engine.
 * A thin, opinionated layer over MiniSearch giving fielded, fuzzy, prefix and
 * boolean queries over the vault's markdown, with incremental updates and a
 * persisted on-disk index for fast cold starts. (PRD FR-7)
 */

interface QmdDoc {
  id: string; // vault-relative path
  title: string;
  headings: string;
  tags: string;
  path: string;
  body: string;
}

export interface SearchHit {
  path: string;
  title: string;
  score: number;
  tags: string[];
  snippet: string;
}

/** One match snippet within a note. `ranges` are [start,len] offsets into `text`
 *  marking where the query terms occur (for highlighting). */
export interface MatchContext {
  text: string;
  ranges: [number, number][];
  /** ellipsis flags — context is clipped from the surrounding body. */
  pre: boolean;
  post: boolean;
}

export interface NoteMatches {
  path: string;
  count: number; // total term occurrences in the note's body
  contexts: MatchContext[];
}

const FIELDS = ['title', 'headings', 'tags', 'path', 'body'] as const;

/**
 * On-disk index format. A persisted index whose format or tokenizer differs is not
 * trusted: the engine rebuilds (e.g. after an upgrade). 2 = CJK-aware tokenizer
 * (tokenize.ts) + per-note file versions for reconciling on restore.
 */
const INDEX_FORMAT = 2;

/** MiniSearch options — identical for a fresh index and for one loaded from disk. */
function miniOptions() {
  return {
    fields: FIELDS as unknown as string[],
    storeFields: ['title', 'path', 'tags'],
    tokenize: (text: string) => tokenize(text),
    // Auto-vacuum runs in a deferred task after discard/replace and has crashed
    // the process on large vaults (TreeIterator.dive → undefined). Disable it;
    // the index is fully rebuilt on restart, so stale terms never accumulate far.
    autoVacuum: false,
    searchOptions: {
      boost: { title: 4, headings: 2, tags: 3 },
      prefix: true,
      fuzzy: 0.2,
    },
  };
}

/** Query leaves are already single terms (see buildQuery). */
const SINGLE_TERM = (term: string) => [term];

// Obsidian's built-in properties are always List-typed.
const CORE_LIST_PROPS = new Set(['tags', 'aliases', 'cssclasses']);

/** Classify a frontmatter value into an Obsidian property type
 *  (text | list | number | checkbox | date | datetime). */
function inferPropType(key: string, v: unknown): string {
  if (CORE_LIST_PROPS.has(key)) return 'list';
  if (Array.isArray(v)) return 'list';
  if (typeof v === 'number') return 'number';
  if (typeof v === 'boolean') return 'checkbox';
  if (typeof v === 'string') {
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(v)) return 'datetime';
    if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'date';
  }
  return 'text';
}

/** Re-base highlight ranges after `text.trim()` drops leading whitespace. */
function shiftRanges(untrimmed: string, ranges: [number, number][]): [number, number][] {
  const lead = untrimmed.length - untrimmed.replace(/^\s+/, '').length;
  const trimmedLen = untrimmed.trim().length;
  return ranges
    .map(([s, l]) => [Math.max(0, s - lead), l] as [number, number])
    .filter(([s]) => s < trimmedLen);
}

class QmdEngine {
  private mini: MiniSearch<QmdDoc>;
  private snippets = new Map<string, string>();
  private tagSet = new Map<string, string[]>();
  // Per-note frontmatter key→type, for the vault-wide property suggestions list.
  private propMeta = new Map<string, Record<string, string>>();
  // Per-note file version at indexing time — lets a restored index catch up with the vault.
  private versions = new Map<string, string>();
  private ready = false;
  private persistTimer: NodeJS.Timeout | undefined;

  constructor() {
    this.mini = this.newIndex();
  }

  private newIndex() {
    return new MiniSearch<QmdDoc>(miniOptions());
  }

  // Cap how much of a single note's body we index (some notes are huge); the
  // tail rarely changes search relevance and very large bodies blow up memory.
  private static MAX_BODY = 100_000;

  private async toDoc(rel: string): Promise<QmdDoc> {
    const { content: raw, version } = await readFileTextVersioned(rel);
    this.versions.set(rel, version);
    const note = parseNote(rel, raw);
    const snippet = note.body.replace(/\s+/g, ' ').trim().slice(0, 280);
    this.snippets.set(rel, snippet);
    this.tagSet.set(rel, note.tags);
    const meta: Record<string, string> = {};
    for (const [k, v] of Object.entries(note.frontmatter ?? {})) meta[k] = inferPropType(k, v);
    this.propMeta.set(rel, meta);
    const body = note.body.length > QmdEngine.MAX_BODY ? note.body.slice(0, QmdEngine.MAX_BODY) : note.body;
    return {
      id: rel,
      title: note.title,
      headings: note.headings.join(' '),
      tags: note.tags.join(' '),
      path: rel,
      body,
    };
  }

  /** Full (re)build from the vault. Adds incrementally so we never hold every
   *  note's full text in a single array (keeps peak memory bounded). */
  async build(): Promise<void> {
    const files = await listMarkdownFiles();
    this.mini = this.newIndex();
    this.snippets.clear();
    this.tagSet.clear();
    this.propMeta.clear();
    this.versions.clear();
    for (const rel of files) {
      try {
        this.mini.add(await this.toDoc(rel));
      } catch {
        /* skip unreadable */
      }
    }
    this.ready = true;
    await this.persist();
  }

  async upsert(rel: string): Promise<void> {
    if (!/\.(md|markdown)$/i.test(rel)) return;
    try {
      const doc = await this.toDoc(rel);
      if (this.mini.has(rel)) this.mini.replace(doc);
      else this.mini.add(doc);
      this.schedulePersist();
    } catch {
      this.remove(rel);
    }
  }

  remove(rel: string): void {
    const had = this.mini.has(rel) || this.versions.has(rel);
    if (this.mini.has(rel)) this.mini.discard(rel);
    this.snippets.delete(rel);
    this.tagSet.delete(rel);
    this.propMeta.delete(rel);
    this.versions.delete(rel);
    if (had) this.schedulePersist();
  }

  /**
   * After restoring from disk: index notes that changed, appeared or disappeared while
   * the server was down (the watcher only reports changes made while it runs).
   * Returns how many notes were updated.
   */
  async reconcile(): Promise<number> {
    const indexed = [...this.versions.keys()]; // before listing: notes added meanwhile are kept
    const files = await listMarkdownFiles();
    const live = new Set(files);
    let changed = 0;
    for (const rel of indexed) {
      if (!live.has(rel)) {
        this.remove(rel);
        changed++;
      }
    }
    for (const rel of files) {
      let version: string;
      try {
        version = await fileVersion(rel);
      } catch {
        continue;
      }
      if (this.versions.get(rel) === version) continue;
      await this.upsert(rel);
      changed++;
    }
    if (changed) await this.persist();
    return changed;
  }

  /** Persist incremental updates a little later (one write per burst of changes). */
  private schedulePersist(): void {
    if (!this.ready) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = undefined;
      void this.persist();
    }, 30_000);
    this.persistTimer.unref?.();
  }

  async rename(from: string, to: string): Promise<void> {
    this.remove(from);
    await this.upsert(to);
  }

  /** `limit <= 0` returns every match (caller renders incrementally). */
  async search(query: string, limit = 0): Promise<SearchHit[]> {
    if (!this.ready) await this.build();
    const s = await getSettings();
    const { freeText, constraints } = parseFielded(query);
    const opts = { prefix: s.search.prefix, fuzzy: s.search.fuzzy };
    // Each qualifier is a separate condition, not a global restriction on
    // where every word is allowed to match. Preserve the usual OR/prefix/CJK
    // behavior *within* the unqualified part.
    const clauses: QueryNode[] = [];
    const free = buildQuery(freeText, opts);
    if (free) clauses.push(free);
    const tags: string[] = [];
    for (const { field, value } of constraints) {
      if (field === 'tags') {
        tags.push(value.replace(/^#/, '').toLowerCase());
        continue;
      }
      const clause = buildQuery(value, opts, 'AND');
      if (!clause) return [];
      clauses.push({ ...clause, fields: [field] });
    }
    if (!clauses.length && !tags.length) return [];
    const tree = clauses.length === 1 ? clauses[0]
      : clauses.length ? { combineWith: 'AND' as const, queries: clauses } : MiniSearch.wildcard;
    const results = this.mini.search(tree, {
      ...opts, tokenize: SINGLE_TERM,
      // Tags are identities: tag:idea does not mean #ideal or a fuzzy near miss.
      ...(tags.length && { filter: (hit) => {
        const declared = this.tagSet.get(hit.id)?.map((tag) => tag.toLowerCase()) ?? [];
        return tags.every((tag) => declared.includes(tag));
      } }),
    });

    const picked = limit > 0 ? results.slice(0, limit) : results;
    return picked.map((r) => ({
      path: r.id as string,
      title: (r as any).title ?? r.id,
      score: r.score,
      tags: this.tagSet.get(r.id as string) ?? [],
      snippet: this.snippets.get(r.id as string) ?? '',
    }));
  }

  /** Free-text terms from a query (operators like `tag:`/`path:` stripped),
   *  used to scan note bodies for highlightable occurrences. */
  queryTerms(query: string): string[] {
    const { freeText } = parseFielded(query);
    return freeText
      .split(/\s+/)
      .map((t) => t.replace(/^["']|["']$/g, '').trim())
      .filter((t) => t.length >= 2 || hasCjk(t));
  }

  /** Read a note's body and extract every occurrence of `terms`, grouped into
   *  context windows (Obsidian-style per-note match list). Reads from disk so
   *  it's called lazily for the notes actually rendered. */
  async matchesFor(
    rel: string,
    terms: string[],
    opts: { caseSensitive?: boolean; maxContexts?: number } = {},
  ): Promise<NoteMatches> {
    const needles = terms.map((t) => (opts.caseSensitive ? t : t.toLowerCase())).filter(Boolean);
    if (!needles.length) return { path: rel, count: 0, contexts: [] };

    let body = '';
    try {
      body = parseNote(rel, await readFileText(rel)).body;
    } catch {
      return { path: rel, count: 0, contexts: [] };
    }
    const hay = opts.caseSensitive ? body : body.toLowerCase();

    // Collect every occurrence, then drop overlaps (greedy left-to-right).
    const raw: { start: number; len: number }[] = [];
    for (const n of needles) {
      for (let i = hay.indexOf(n); i !== -1; i = hay.indexOf(n, i + n.length)) {
        raw.push({ start: i, len: n.length });
      }
    }
    if (!raw.length) return { path: rel, count: 0, contexts: [] };
    raw.sort((a, b) => a.start - b.start || b.len - a.len);
    const occ: { start: number; len: number }[] = [];
    let lastEnd = -1;
    for (const o of raw) {
      if (o.start >= lastEnd) {
        occ.push(o);
        lastEnd = o.start + o.len;
      }
    }

    const PAD = 32; // chars of context on each side
    const MERGE_GAP = 64; // merge occurrences closer than this into one window
    const MAX = opts.maxContexts ?? 20;
    const contexts: MatchContext[] = [];
    let group: { start: number; len: number }[] = [];

    const flush = () => {
      if (!group.length || contexts.length >= MAX) {
        group = [];
        return;
      }
      const winStart = Math.max(0, group[0].start - PAD);
      const lastOcc = group[group.length - 1];
      const winEnd = Math.min(body.length, lastOcc.start + lastOcc.len + PAD);
      // length-preserving newline/tab → space so range offsets stay valid
      const text = body.slice(winStart, winEnd).replace(/[\n\r\t]/g, ' ');
      const ranges = group.map((o) => [o.start - winStart, o.len] as [number, number]);
      contexts.push({ text: text.trim(), ranges: shiftRanges(text, ranges), pre: winStart > 0, post: winEnd < body.length });
      group = [];
    };

    for (const o of occ) {
      if (group.length && o.start - (group[group.length - 1].start + group[group.length - 1].len) > MERGE_GAP) {
        flush();
      }
      group.push(o);
    }
    flush();

    return { path: rel, count: occ.length, contexts };
  }

  allTags(): { tag: string; count: number }[] {
    const counts = new Map<string, number>();
    for (const tags of this.tagSet.values()) {
      for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
  }

  /** Vault-wide frontmatter property keys (for the property-name suggester). */
  allProperties(): { key: string; type: string; count: number }[] {
    const count = new Map<string, number>();
    const types = new Map<string, Map<string, number>>();
    // Always offer Obsidian's built-in List properties, even if unused yet.
    for (const k of CORE_LIST_PROPS) {
      count.set(k, 0);
      types.set(k, new Map([['list', 1]]));
    }
    for (const meta of this.propMeta.values()) {
      for (const [k, t] of Object.entries(meta)) {
        count.set(k, (count.get(k) ?? 0) + 1);
        const tm = types.get(k) ?? new Map<string, number>();
        tm.set(t, (tm.get(t) ?? 0) + 1);
        types.set(k, tm);
      }
    }
    return [...count.entries()]
      .map(([key, c]) => {
        let best = 'text';
        let bn = 0;
        for (const [t, n] of types.get(key) ?? []) if (n > bn) { bn = n; best = t; }
        return { key, type: best, count: c };
      })
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  }

  private async persist(): Promise<void> {
    try {
      await fs.mkdir(config.dataDir, { recursive: true });
      const payload = {
        format: INDEX_FORMAT,
        tokenizer: TOKENIZER_ID,
        mini: this.mini.toJSON(),
        snippets: [...this.snippets.entries()],
        tags: [...this.tagSet.entries()],
        propMeta: [...this.propMeta.entries()],
        versions: [...this.versions.entries()],
      };
      // Write-then-rename so a crash mid-write never leaves a truncated index behind.
      const tmp = `${INDEX_FILE}.tmp-${process.pid}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await fs.writeFile(tmp, JSON.stringify(payload));
      await fs.rename(tmp, INDEX_FILE);
    } catch {
      /* non-fatal */
    }
  }

  async restore(): Promise<boolean> {
    try {
      const raw = await fs.readFile(INDEX_FILE, 'utf8');
      const payload = JSON.parse(raw);
      // Built by another version (older tokenizer, no file versions): rebuild instead.
      if (payload?.format !== INDEX_FORMAT || payload?.tokenizer !== TOKENIZER_ID) {
        console.log('[search] persisted index is from another version; rebuilding');
        return false;
      }
      this.mini = MiniSearch.loadJSON<QmdDoc>(JSON.stringify(payload.mini), miniOptions());
      // A persisted *empty* index (e.g. a prior build ran while the vault was
      // briefly unreadable) must not be trusted — restoring it would leave the
      // engine ready=true with zero docs, so every query returns nothing and we
      // never rebuild. Treat it as a cache miss so initSearch() builds fresh.
      if (this.mini.documentCount === 0) return false;
      this.snippets = new Map(payload.snippets);
      this.tagSet = new Map(payload.tags);
      this.propMeta = new Map(payload.propMeta ?? []);
      this.versions = new Map(payload.versions ?? []);
      this.ready = true;
      return true;
    } catch {
      return false;
    }
  }

  async save(): Promise<void> {
    await this.persist();
  }
}

/** Only recognized operators are special; other text keeps its previous analysis. */
function parseFielded(query: string) {
  const fieldMap = new Map([
    ['tag', 'tags'], ['tags', 'tags'], ['title', 'title'], ['path', 'path'], ['heading', 'headings'],
  ]);
  const constraints: { field: string; value: string }[] = [];
  const rest: string[] = [];
  for (const token of query.split(/\s+/)) {
    const m = /^(\w+):(.+)$/.exec(token);
    const field = m && fieldMap.get(m[1].toLowerCase());
    if (m && field) constraints.push({ field, value: m[2] });
    else rest.push(token);
  }
  return { freeText: rest.join(' ').trim(), constraints };
}

export const qmd = new QmdEngine();

/**
 * Initialize the engine: restore from disk (then catch up with notes changed while the
 * server was down, in the background) or build fresh.
 */
export async function initSearch(): Promise<void> {
  const restored = await qmd.restore();
  if (!restored) {
    await qmd.build();
    return;
  }
  void qmd
    .reconcile()
    .then((n) => n && console.log(`[search] restored index caught up with ${n} changed note(s)`))
    .catch((error) => console.error('[search] reconcile failed:', error));
}
