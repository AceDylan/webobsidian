import { Router, type ErrorRequestHandler } from 'express';
import { GitTargetError } from '../services/gitTarget.js';
import { asyncHandler } from '../middleware/error.js';
import { requireAuth } from '../middleware/auth.js';
import * as git from '../services/git.js';
import { qmd } from '../services/search.js';
import { updateLinkGraphForFile } from '../services/links.js';

export const gitRouter = Router();
gitRouter.use(requireAuth);

gitRouter.get('/status', asyncHandler(async (_req, res) => res.json(await git.status())));

gitRouter.get(
  '/log',
  asyncHandler(async (req, res) => {
    const path = typeof req.query.path === 'string' ? req.query.path : '';
    if (!path) return res.status(400).json({ error: 'path required' });
    res.json({ commits: await git.log(path) });
  }),
);

gitRouter.get(
  '/show',
  asyncHandler(async (req, res) => {
    const hash = typeof req.query.hash === 'string' ? req.query.hash : '';
    const path = typeof req.query.path === 'string' ? req.query.path : '';
    if (!hash || !path) return res.status(400).json({ error: 'hash and path required' });
    res.json({ path, hash, content: await git.showFile(hash, path) });
  }),
);

gitRouter.post(
  '/restore',
  asyncHandler(async (req, res) => {
    const { hash, path, expectedVersion } = req.body ?? {};
    if (typeof hash !== 'string' || typeof path !== 'string' || !hash || !path) {
      return res.status(400).json({ error: 'hash and path required' });
    }
    const restored = await git.restoreFile(hash, path, expectedVersion);
    // Same post-write hooks as an editor save, only after the conditional write succeeds.
    void qmd.upsert(path).catch(() => {});
    if (/\.(md|markdown)$/i.test(path)) void updateLinkGraphForFile(path).catch(() => {});
    git.scheduleAutoCommitOnSave();
    res.json(restored);
  }),
);

gitRouter.post(
  '/init',
  asyncHandler(async (_req, res) => {
    await git.init();
    res.json(await git.status());
  }),
);

gitRouter.post(
  '/clone',
  asyncHandler(async (_req, res) => {
    await git.clone();
    res.json(await git.status());
  }),
);

gitRouter.post(
  '/pull',
  asyncHandler(async (_req, res) => {
    const message = await git.pull();
    console.log('[git] pull:', message);
    res.json({ message });
  }),
);

gitRouter.post(
  '/commit',
  asyncHandler(async (req, res) => {
    const message = await git.commitAll(String(req.body?.message ?? ''));
    console.log('[git] commit:', message);
    res.json({ message });
  }),
);

gitRouter.post(
  '/push',
  asyncHandler(async (_req, res) => {
    const message = await git.push();
    console.log('[git] push:', message);
    res.json({ message });
  }),
);

gitRouter.post(
  '/sync',
  asyncHandler(async (req, res) => {
    console.log('[git] manual sync requested');
    const result = await git.sync(req.body?.message);
    console.log(`[git] sync ${result.ok ? 'ok' : 'not-ok'}:`, result.log.join(' | '));
    res.json(result);
  }),
);

// Match the UI's browser language for actionable target errors; other Git errors
// still go through the normal credential-redacting error handler.
const targetErrorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (!(err instanceof GitTargetError)) return next(err);
  res.vary('Accept-Language').status(err.status).json({
    error: req.acceptsLanguages('en', 'zh') === 'zh' ? err.chinese : err.message,
  });
};
gitRouter.use(targetErrorHandler);
