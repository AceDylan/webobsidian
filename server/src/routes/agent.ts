import { Router } from 'express';
import { asyncHandler } from '../middleware/error.js';
import { requireApiKey } from '../middleware/apikey.js';
import * as vault from '../services/vault.js';
import { qmd } from '../services/search.js';
import { backlinksFor, buildLinkGraph } from '../services/links.js';
import { parseNote } from '../services/markdown.js';
import { IdempotencyCache, cleanIdempotencyKey } from '../services/idempotency.js';

/**
 * Agent API (PRD FR-6) — REST surface for AI agents, authenticated by API key.
 * All note paths are vault-relative. Scopes: read / write / search.
 */
export const agentRouter = Router();

function reindex(rel?: string) {
  if (rel) void qmd.upsert(rel).catch(() => {});
  void buildLinkGraph().catch(() => {});
}

agentRouter.get('/health', (_req, res) => res.json({ ok: true, service: 'webobsidian-agent-api', version: 'v1', capabilities: { conditionalNoteWrites: true } }));

// List notes
agentRouter.get(
  '/notes',
  requireApiKey('read'),
  asyncHandler(async (req, res) => {
    const all = await vault.listMarkdownFiles();
    const offset = Number(req.query.offset ?? 0) || 0;
    const limit = Math.min(Number(req.query.limit ?? 100) || 100, 500);
    res.json({ total: all.length, offset, limit, notes: all.slice(offset, offset + limit) });
  }),
);

// Read a note (path can contain slashes)
agentRouter.get(
  '/notes/*',
  requireApiKey('read'),
  asyncHandler(async (req, res) => {
    const rel = decodeURIComponent((req.params as any)[0]);
    let opened: vault.VersionedText;
    try {
      opened = await vault.readFileTextVersioned(rel);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw err;
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const { content, version } = opened;
    const note = parseNote(rel, content);
    res.json({
      path: rel,
      content,
      version,
      title: note.title,
      frontmatter: note.frontmatter,
      tags: note.tags,
      links: note.links,
    });
  }),
);

// Create / update a note
agentRouter.put(
  '/notes/*',
  requireApiKey('write'),
  asyncHandler(async (req, res) => {
    const rel = decodeURIComponent((req.params as any)[0]);
    const { content, expectedVersion } = req.body ?? {};
    if (typeof content !== 'string') {
      res.status(400).json({ error: 'content must be a string' });
      return;
    }
    if (expectedVersion !== undefined && (typeof expectedVersion !== 'string' || !expectedVersion)) {
      res.status(400).json({ error: 'expectedVersion must be a non-empty string' });
      return;
    }
    // A legacy PUT without a version may still create, but never replace.
    let saved: { version: string };
    try {
      saved = expectedVersion === undefined
        ? await vault.createFileText(rel, content)
        : await vault.writeFileText(rel, content, expectedVersion);
    } catch (err) {
      if (expectedVersion !== undefined || (err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      res.status(409).json({ error: 'Note already exists. Read it and send expectedVersion to update it.' });
      return;
    }
    reindex(rel);
    res.json({ ok: true, path: rel, version: saved.version });
  }),
);

// Appends already done, per API key + note + Idempotency-Key (1 h, at most 2000).
const appendKeys = new IdempotencyCache(2000, 60 * 60 * 1000);

// Append to a note (creates if missing). Read → join → write happens under the note's
// write lock, so concurrent appends (Hub quick notes) never drop one another. With an
// `Idempotency-Key` header the same append arriving twice (retry, double submit, both at
// once) is written once; the repeat answers 200 with `deduped: true`.
agentRouter.patch(
  '/notes/*',
  requireApiKey('write'),
  asyncHandler(async (req, res) => {
    const rel = decodeURIComponent((req.params as any)[0]);
    const append = typeof req.body?.append === 'string' ? req.body.append : '';
    const key = cleanIdempotencyKey(req.get('Idempotency-Key'));
    const seenKey = key ? JSON.stringify([req.apiKey?.id ?? '', rel, key]) : null;
    let deduped = false;
    const result = await vault.updateFileText(
      rel,
      (existing) => {
        if (seenKey && appendKeys.has(seenKey)) {
          deduped = true;
          return null;
        }
        const base = existing ?? '';
        return base && !base.endsWith('\n') ? base + '\n' + append : base + append;
      },
      () => {
        if (seenKey) appendKeys.remember(seenKey); // only after the write succeeded
      },
    );
    if (result.written) reindex(rel);
    res.json({ ok: true, path: rel, size: (result.content ?? '').length, ...(deduped ? { deduped: true } : {}) });
  }),
);

// Delete a note (to trash)
agentRouter.delete(
  '/notes/*',
  requireApiKey('write'),
  asyncHandler(async (req, res) => {
    const rel = decodeURIComponent((req.params as any)[0]);
    if (!(await vault.exists(rel))) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    const trashed = await vault.trash(rel);
    qmd.remove(rel);
    reindex();
    res.json({ ok: true, trashed });
  }),
);

// Search
agentRouter.get(
  '/search',
  requireApiKey('search'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? '');
    const limit = Math.min(Number(req.query.limit ?? 20) || 20, 100);
    res.json({ query: q, hits: await qmd.search(q, limit) });
  }),
);

// Backlinks
agentRouter.get(
  '/backlinks',
  requireApiKey('read'),
  asyncHandler(async (req, res) => {
    const rel = String(req.query.path ?? '');
    res.json({ path: rel, backlinks: backlinksFor(rel) });
  }),
);

// Tags
agentRouter.get(
  '/tags',
  requireApiKey('read'),
  asyncHandler(async (_req, res) => {
    res.json({ tags: qmd.allTags() });
  }),
);
