import { promises as fs } from 'node:fs';
import path from 'node:path';
import { simpleGit, CheckRepoActions, type SimpleGit, type StatusResult } from 'simple-git';
import { getSettings, type Settings } from './settings.js';
import { openTarget, assertCurrentTarget, assertBranch, type GitTarget, GitTargetError } from './gitTarget.js';
import { getVaultRoot, isTextFile, resolveInVault, writeFileText } from './vault.js';
import { redactUrlCreds } from '../lib/redact.js';

/** GitHub-native sync with Git LFS support (PRD FR-4). */

export interface GitStatus {
  enabled: boolean;
  isRepo: boolean;
  branch: string;
  checkedOutBranch: string | null;
  ahead: number;
  behind: number;
  staged: number;
  modified: number;
  notAdded: number;
  conflicted: string[];
  lfsAvailable: boolean;
  remote: string;
  clean: boolean;
}

async function git(): Promise<SimpleGit> {
  const root = await getVaultRoot();
  // `timeout.block`: abort a command that produces no output for this long, so a
  // dead network push/pull can't hang forever and wedge the serial queue below.
  return simpleGit({ baseDir: root, trimmed: true, timeout: { block: 120_000 } });
}

// ---------------------------------------------------------------------------
// Serialized git access + stale-lock self-healing
//
// Auto-sync (every 30s), the debounced commit-on-save, and the manual /git/*
// routes all drive git on the SAME repo. Run two at once and their `git add`/
// `commit` collide on `.git/index.lock` ("Another git process seems to be
// running") — and a command killed mid-write leaves that lock behind, which then
// wedges EVERY later op (the "completely dead" state). Funnelling all mutating
// ops through one async queue removes the race; clearing a stale lock at the head
// of each op heals a leftover from a crash or an external Obsidian-git process.
// ---------------------------------------------------------------------------
let gitQueue: Promise<unknown> = Promise.resolve();

/** A lock a live git process holds is gone within a second for a notes vault; one
 *  older than this is orphaned. Generous enough that even an external LFS commit
 *  in flight is never yanked, small enough that a crash leftover self-heals fast. */
const STALE_LOCK_MS = 15_000;

async function clearStaleLocks(root: string): Promise<void> {
  const gitDir = path.join(root, '.git');
  for (const name of ['index.lock', 'HEAD.lock', 'config.lock']) {
    const lock = path.join(gitDir, name);
    try {
      const { mtimeMs } = await fs.stat(lock);
      const age = Date.now() - mtimeMs;
      if (age >= STALE_LOCK_MS) {
        await fs.rm(lock, { force: true });
        console.warn(`[git] cleared stale ${name} (age ${Math.round(age / 1000)}s)`);
      }
    } catch {
      /* lock absent — nothing to clear */
    }
  }
}

/** Ops queue (never overlap); a rejecting op doesn't poison the queue. */
function withGitLock<T>(fn: () => Promise<T>): Promise<T> {
  const result = gitQueue.then(fn);
  gitQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

// Public, serialized git operations. Each delegates to its private *Impl below;
// callers that already hold the lock (e.g. syncImpl) call the *Impl directly to
// avoid re-entering the queue and dead-locking.
export const status = (): Promise<GitStatus> => withGitLock(statusImpl);

// Capture settings at request time, not when an earlier sync releases the queue.
async function withTarget<T>(fn: (ctx: GitTarget) => Promise<T>, allowInit = false, savedAt?: Settings): Promise<T> {
  const requested = savedAt ?? await getSettings();
  return withGitLock(async () => {
    const ctx = await openTarget(requested);
    await assertCurrentTarget(ctx);
    if (await ctx.g.checkIsRepo()) {
      await assertBranch(ctx);
      await clearStaleLocks(ctx.root);
    } else if (!allowInit || await ctx.g.checkIsRepo(CheckRepoActions.BARE)) {
      await assertBranch(ctx); // Reject a missing or bare working tree.
    }
    return fn(ctx);
  });
}
export const pull = (): Promise<string> => withTarget(pullImpl);
export const push = (): Promise<string> => withTarget(pushImpl);
export const commitAll = (message?: string): Promise<string> => withTarget((ctx) => commitAllImpl(ctx, message));
export const init = (): Promise<void> => withTarget(initImpl, true);
export const clone = (): Promise<void> => withTarget(cloneImpl, true);
export const sync = (message?: string): Promise<{ ok: boolean; log: string[] }> =>
  withTarget((ctx) => syncImpl(ctx, message), true);

// vault.copy() constructs a complete file or directory under mkdtemp('.wo-copy-')/item
// before publishing it by rename. Restrict the pathspec to that generated layout:
// other hidden files and user directories with a similar prefix are normal vault data.
const copyItems = ['**/.wo-copy-??????/item', '**/.wo-copy-??????/item/**'];
const vaultPaths = ['--', '.', ...copyItems.map(p => `:(exclude,glob)${p}`)];
async function hasTrackedCopyChanges(g: SimpleGit): Promise<boolean> {
  const st = await g.status(['--untracked-files=no', '--', ...copyItems.map(p => `:(glob)${p}`)]);
  return !st.isClean();
}
async function guardCopyIndex(g: SimpleGit): Promise<void> {
  // Git commit includes entries that were already staged even if git add excludes
  // them. Older versions could also have tracked an unfinished copy. Don't silently
  // reset, untrack, delete or mask changes to those entries: leave them for review.
  if (await hasTrackedCopyChanges(g)) throw new GitTargetError(
    'A temporary copy path has staged or tracked changes. Review it in Git before syncing.',
    '临时复制路径已有暂存或跟踪的改动，请先在 Git 中检查后再同步。',
  );
}

/** Compose an authenticated remote URL from settings (PAT embedded). */
function authedRemote(s: Settings): string {
  const url = s.git.remote.trim();
  if (!url) return '';
  if (s.git.token && url.startsWith('https://')) {
    // https://<token>@github.com/owner/repo.git
    const without = url.replace(/^https:\/\//, '');
    if (without.includes('@')) return url; // already has creds
    return `https://${s.git.token}@${without}`;
  }
  return url;
}

async function isRepo(g: SimpleGit): Promise<boolean> {
  try {
    return await g.checkIsRepo();
  } catch {
    return false;
  }
}

async function lfsAvailable(g: SimpleGit): Promise<boolean> {
  try {
    await g.raw(['lfs', 'version']);
    return true;
  } catch {
    return false;
  }
}

async function configureIdentity({ g, settings: s }: GitTarget): Promise<void> {
  await g.addConfig('user.name', s.git.authorName || 'WebObsidian');
  await g.addConfig('user.email', s.git.authorEmail || 'webobsidian@localhost');
}

/** Write/refresh .gitattributes so LFS patterns are tracked. */
async function ensureLfsAttributes({ root, g, settings: s }: GitTarget): Promise<void> {
  if (!s.git.lfsPatterns.length) return;
  const file = path.join(root, '.gitattributes');
  let existing = '';
  try {
    existing = await fs.readFile(file, 'utf8');
  } catch {
    /* none */
  }
  const lines = new Set(
    existing
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      // Drop any leftover git merge-conflict markers so resolving a .gitattributes
      // conflict by regenerating never bakes `<<<<<<<`/`=======`/`>>>>>>>` into the file.
      .filter((l) => !/^(<{7}|={7}|>{7})/.test(l)),
  );
  for (const p of s.git.lfsPatterns) {
    lines.add(`${p} filter=lfs diff=lfs merge=lfs -text`);
  }
  // Write a CANONICAL (sorted) .gitattributes so every device/instance produces a
  // byte-identical file. Otherwise each side rewrites it in a different order and
  // every sync conflicts on .gitattributes — which silently wedges the repo in an
  // unfinished merge and stops sync entirely. Only write when content changes.
  const content = [...lines].sort().join('\n') + '\n';
  if (content !== existing) await fs.writeFile(file, content);

  // Install the LFS filters locally, but DON'T `git lfs track`: that rewrites
  // .gitattributes itself (non-deterministically), reintroducing the conflict above.
  if (await lfsAvailable(g)) {
    await g.raw(['lfs', 'install', '--local']).catch(() => {});
  }
}

async function initImpl(ctx: GitTarget): Promise<void> {
  const { g, settings: s, branch } = ctx;
  if (!(await g.checkIsRepo())) await g.raw(['init', `--initial-branch=${branch}`]);
  await assertBranch(ctx);
  await configureIdentity(ctx);
  const remote = authedRemote(s);
  if (remote) {
    const remotes = await g.getRemotes(true);
    if (remotes.find((r) => r.name === 'origin')) {
      await g.remote(['set-url', 'origin', remote]);
    } else {
      await g.addRemote('origin', remote);
    }
  }
  await ensureLfsAttributes(ctx);
}

/** Clone the configured remote into the (empty) vault dir. */
async function cloneImpl(ctx: GitTarget): Promise<void> {
  const { root, settings: s, branch, g } = ctx;
  const remote = authedRemote(s);
  if (!remote) throw new Error('No remote configured');
  const entries = await fs.readdir(root).catch(() => []);
  if (entries.filter((e) => e !== '.git').length > 0) {
    throw new Error('Vault directory not empty; cannot clone into it');
  }
  await g.clone(remote, root, ['--branch', branch]);
  await assertBranch(ctx);
  await configureIdentity(ctx);
  if (await lfsAvailable(g)) await g.raw(['lfs', 'pull']).catch(() => {});
}

async function statusImpl(): Promise<GitStatus> {
  const s = await getSettings();
  const { g } = await openTarget(s);
  const repo = await isRepo(g);
  if (!repo) {
    return {
      enabled: s.git.enabled,
      isRepo: false,
      branch: s.git.branch,
      checkedOutBranch: null,
      ahead: 0,
      behind: 0,
      staged: 0,
      modified: 0,
      notAdded: 0,
      conflicted: [],
      lfsAvailable: await lfsAvailable(g),
      remote: s.git.remote,
      clean: true,
    };
  }
  // Keep legacy tracked or explicitly staged reserved entries visible for review.
  const st = await g.status(await hasTrackedCopyChanges(g) ? [] : vaultPaths);
  const ref = await g.raw(['symbolic-ref', '--quiet', 'HEAD']).catch(() => '');
  const checkedOutBranch = ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : null;
  return {
    enabled: s.git.enabled,
    isRepo: true,
    branch: checkedOutBranch ?? 'HEAD',
    checkedOutBranch,
    ahead: st.ahead,
    behind: st.behind,
    staged: st.staged.length,
    modified: st.modified.length,
    notAdded: st.not_added.length,
    conflicted: st.conflicted,
    lfsAvailable: await lfsAvailable(g),
    remote: s.git.remote,
    clean: st.isClean(),
  };
}

export interface GitCommit {
  hash: string;
  date: string;
  message: string;
  author: string;
}

/** Keep the displayed note, Git's literal tree path and the vault write target identical. */
async function checkHistoryPath(filePath: string): Promise<void> {
  if (!filePath || filePath.includes('\\') || filePath.includes('\0') ||
      filePath.split('/').some(part => !part || part === '.' || part === '..')) {
    throw Object.assign(new Error('Expected a vault-relative file path'), { status: 400 });
  }
  await resolveInVault(filePath);
}

export async function log(filePath: string, limit = 50): Promise<GitCommit[]> {
  await checkHistoryPath(filePath);
  const g = await git();
  if (!(await isRepo(g)) || (await g.raw(['rev-parse', '--show-prefix'])) !== '') return [];
  // Do not follow a rename: an older name isn't the exact path this dialog can restore.
  // No HEAD yet is normal in a newly initialized vault.
  if (!(await g.revparse(['--verify', '--quiet', 'HEAD']).catch(() => ''))) return [];
  const res = await g.log([`--max-count=${limit}`, '--', `:(literal)${filePath}`]);
  return res.all.map((c) => ({
    hash: c.hash,
    date: c.date,
    message: c.message,
    author: c.author_name,
  }));
}

const objectId = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const missingVersion = () => Object.assign(new Error('This version of the file is unavailable'), { status: 404 });

/** Read the exact regular text blob. Never treat Git diagnostics, a directory
 *  listing, a binary attachment, or an LFS pointer as editable note text. */
export async function showFile(hash: string, filePath: string): Promise<string> {
  await checkHistoryPath(filePath);
  if (!objectId.test(hash)) throw Object.assign(new Error('Expected a full commit ID'), { status: 400 });
  if (!isTextFile(filePath)) throw Object.assign(new Error('Only text file versions can be restored'), { status: 415 });
  const g = await git();
  if (!(await isRepo(g)) || (await g.raw(['rev-parse', '--show-prefix'])) !== '') throw missingVersion();
  if ((await g.catFile(['-t', hash]).catch(() => '')).trim() !== 'commit') throw missingVersion();
  const entry = await g.raw(['ls-tree', '-z', hash, '--', `:(literal)${filePath}`]);
  const tab = entry.indexOf('\t');
  const [mode, kind, oid] = entry.slice(0, tab).split(' ');
  if (tab < 0 || entry.slice(tab + 1) !== filePath + '\0' || !/^100(?:644|755)$/.test(mode) ||
      kind !== 'blob' || !objectId.test(oid)) throw missingVersion();
  const bytes: Buffer = await g.binaryCatFile(['blob', oid]);
  const content = bytes.toString('utf8');
  if (content.includes('\0') || !Buffer.from(content, 'utf8').equals(bytes) ||
      /^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\n/.test(content)) {
    throw Object.assign(new Error('This version is not a UTF-8 text file'), { status: 415 });
  }
  return content;
}

export function restoreFile(hash: string, filePath: string, expectedVersion: string) {
  if (typeof expectedVersion !== 'string' || !expectedVersion.length) {
    throw Object.assign(new Error('expectedVersion required'), { status: 400 });
  }
  return withGitLock(async () => {
    const content = await showFile(hash, filePath);
    const { version } = await writeFileText(filePath, content, expectedVersion);
    return { path: filePath, hash, version, content };
  });
}

async function pullImpl(ctx: GitTarget, allowFirstPush = false): Promise<string> {
  const { g, settings: s, branch } = ctx;
  await assertBranch(ctx);
  await ensureLfsAttributes(ctx);
  // Pull must use the authenticated remote too. push() set-urls before pushing but
  // pull() didn't, so a fresh clone's tokenless origin made pull fail auth → "Pull
  // skipped" → the subsequent push hit a diverged remote → "fetch first" forever.
  const remote = authedRemote(s);
  if (remote) await g.remote(['set-url', 'origin', remote]);
  // `--allow-unrelated-histories`: a vault that was `git init`'d locally and a
  // remote that already has commits have no common ancestor; without this, the
  // first pull aborts with "refusing to merge unrelated histories" and sync can
  // never converge. Harmless (no-op) once the histories share a base.
  const ref = `refs/heads/${branch}`;
  await assertBranch(ctx);
  let res;
  try {
    res = await g.pull('origin', ref, {
      '--no-rebase': null,
      '--allow-unrelated-histories': null,
    });
  } catch (err) {
    // A new remote branch legitimately has nothing to pull. Confirm absence
    // against the live remote, not an empty conflict list or stale tracking ref.
    if (allowFirstPush && await g.listRemote(['--heads', 'origin', ref]).catch(() => null) === '') {
      return 'Remote branch does not exist yet; first push will create it';
    }
    throw err;
  }
  if (await lfsAvailable(g)) await g.raw(['lfs', 'pull']).catch(() => {});
  return `Pulled: ${res.summary.changes} changes, +${res.summary.insertions}/-${res.summary.deletions}`;
}

/**
 * Build a human-readable commit message from what `git add .` staged, so the
 * vault history (and the Version History UI) shows exactly which notes synced
 * instead of a generic "WebObsidian auto-sync". Returns a one-line subject that
 * names the notes plus a body listing every changed path grouped by kind.
 */
export function describeChanges(st: Pick<StatusResult, 'files'>): { subject: string; body: string } {
  const added: string[] = [];
  const modified: string[] = [];
  const deleted: string[] = [];
  const renamed: string[] = [];
  for (const f of st.files) {
    const x = f.index.trim().toUpperCase();
    if (x === 'A' || x === 'C') added.push(f.path);
    else if (x === 'D') deleted.push(f.path);
    else if (x === 'R') renamed.push(f.path);
    else modified.push(f.path);
  }
  const all = [...added, ...modified, ...deleted, ...renamed];
  const total = all.length;
  // Display name: basename without the .md extension (notes read best that way).
  const name = (p: string) => (p.split('/').pop() || p).replace(/\.md$/i, '');

  let subject: string;
  if (total === 0) {
    subject = 'Vault sync';
  } else if (total === 1) {
    const verb = added.length ? 'Add' : deleted.length ? 'Delete' : renamed.length ? 'Rename' : 'Update';
    subject = `${verb} ${name(all[0])}`;
  } else {
    const counts = [
      added.length && `${added.length} new`,
      modified.length && `${modified.length} edited`,
      deleted.length && `${deleted.length} deleted`,
      renamed.length && `${renamed.length} renamed`,
    ].filter(Boolean).join(', ');
    const names = all.slice(0, 3).map(name).join(', ');
    const more = total > 3 ? ` +${total - 3} more` : '';
    subject = `Sync ${total} notes (${counts}): ${names}${more}`;
  }
  // Keep the subject a sane git title length.
  if (subject.length > 72) subject = subject.slice(0, 71) + '…';

  const section = (label: string, arr: string[]): string => {
    if (!arr.length) return '';
    const CAP = 100;
    const lines = arr.slice(0, CAP).map((p) => `  ${p}`);
    if (arr.length > CAP) lines.push(`  …and ${arr.length - CAP} more`);
    return `${label} (${arr.length}):\n${lines.join('\n')}`;
  };
  const body = [
    section('Added', added),
    section('Modified', modified),
    section('Deleted', deleted),
    section('Renamed', renamed),
  ].filter(Boolean).join('\n\n');

  return { subject, body };
}

async function commitAllImpl(ctx: GitTarget, message?: string): Promise<string> {
  const { g } = ctx;
  await assertBranch(ctx);
  await guardCopyIndex(g);
  await configureIdentity(ctx);
  await ensureLfsAttributes(ctx);
  await assertBranch(ctx);
  await g.add(vaultPaths);
  const st = await g.status(vaultPaths);
  // A copy can finish *after* add. Report only what actually entered the index;
  // the next pass can pick up the completed destination. st.staged misses renames.
  const files = st.files.filter(f => f.index.trim() && f.index !== '?');
  if (!files.length) return st.isClean() ? 'Nothing to commit' : 'New changes are pending the next commit';
  const { subject, body } = describeChanges({ files });
  // A caller-supplied message (e.g. a manual commit with a typed message) wins
  // as the subject; otherwise auto-derive one naming the notes. The file list
  // always goes in the body so `git log` shows precisely what was synced.
  const finalSubject = message?.trim() || subject;
  const full = body ? `${finalSubject}\n\n${body}` : finalSubject;
  await assertBranch(ctx);
  const res = await g.commit(full);
  return `Committed ${res.commit || ''} (${res.summary.changes} files): ${finalSubject}`;
}

async function pushImpl(ctx: GitTarget): Promise<string> {
  const { g, settings: s, branch } = ctx;
  await assertBranch(ctx);
  const remote = authedRemote(s);
  if (remote) await g.remote(['set-url', 'origin', remote]);
  const ref = `refs/heads/${branch}`;
  await assertBranch(ctx);
  await g.push('origin', `${ref}:${ref}`, ['--set-upstream']);
  return 'Pushed to origin';
}

// Debounced auto-commit (+push) after saves, when enabled in settings.
let autoCommitTimer: NodeJS.Timeout | null = null;
export function scheduleAutoCommitOnSave(): void {
  if (autoCommitTimer) clearTimeout(autoCommitTimer);
  const requested = getSettings().catch((e) => {
    console.warn('[git] could not schedule auto-commit:', redactUrlCreds(e?.message));
    return null;
  });
  autoCommitTimer = setTimeout(async () => {
    try {
      const savedAt = await requested;
      const s = await getSettings();
      if (!savedAt || !s.git.enabled || !s.git.autoCommitOnSave) return;
      // Full sync (pull→merge→push), not a bare push: pushing without first
      // integrating the remote is exactly what left the repo permanently rejected
      // ("fetch first") once another device had pushed in the meantime.
      if (s.git.remote) {
        const res = await withTarget((ctx) => syncImpl(ctx), true, savedAt);
        if (!res.ok) console.warn('[git] auto-sync failed:', res.log.at(-1));
      } else await withTarget((ctx) => commitAllImpl(ctx), false, savedAt);
    } catch (e: any) {
      console.warn('[git] auto-commit failed:', redactUrlCreds(e.message));
    }
  }, 5000);
}

/** Auto-resolve conflicts in machine-generated files so multi-device sync converges
 *  without manual intervention: regenerate .gitattributes, keep our copy of Obsidian
 *  UI state (.obsidian/**). Returns true only if ALL conflicts were resolved. */
async function resolveNoiseConflicts(ctx: GitTarget): Promise<boolean> {
  const { g } = ctx;
  await assertBranch(ctx);
  const st = await g.status();
  if (!st.conflicted.length) return true;
  let remaining = 0;
  for (const f of st.conflicted) {
    if (f === '.gitattributes') {
      await ensureLfsAttributes(ctx);
      await assertBranch(ctx);
      await g.add(['.gitattributes']);
    } else if (f.startsWith('.obsidian/')) {
      await g.raw(['checkout', '--ours', '--', f]).catch(() => {});
      await assertBranch(ctx);
      await g.add([f]);
    } else {
      remaining++;
    }
  }
  return remaining === 0;
}

/** If a previous sync left an unfinished/conflicted merge, get back to a clean state
 *  so the next sync isn't permanently stuck on "you have unmerged files". */
async function inMerge(g: SimpleGit): Promise<boolean> {
  return !!(await g.raw(['rev-parse', '--verify', '--quiet', 'MERGE_HEAD']).catch(() => ''));
}

async function recoverMerge(ctx: GitTarget): Promise<void> {
  const { g } = ctx;
  if (!(await inMerge(g))) return;
  await assertBranch(ctx);
  await guardCopyIndex(g);
  if (await resolveNoiseConflicts(ctx)) {
    await assertBranch(ctx);
    // A previous sync may have stopped after resolving the merge but before its
    // commit. Recovery needs the app author even on a headless host with no global config.
    await configureIdentity(ctx);
    await g.raw(['commit', '--no-edit']);
  } else {
    await assertBranch(ctx);
    await g.raw(['merge', '--abort']).catch(() => g.raw(['reset', '--merge']));
  }
}

/** Convenience: stage+commit+pull+push in one go. Reports conflicts. Runs entirely
 *  inside the git queue (via the exported `sync` wrapper), so it calls the unlocked
 *  *Impl helpers directly — re-entering withGitLock here would dead-lock. */
async function syncImpl(ctx: GitTarget, message?: string): Promise<{ ok: boolean; log: string[] }> {
  const log: string[] = [];
  const { g } = ctx;
  if (!(await g.checkIsRepo())) {
    await initImpl(ctx);
    log.push('Initialized repository');
  }
  await assertBranch(ctx);
  await recoverMerge(ctx);
  log.push(await commitAllImpl(ctx, message || ''));
  try {
    log.push(await pullImpl(ctx, true));
  } catch (e: any) {
    if (e instanceof GitTargetError) throw e;
    await assertBranch(ctx);
    if (!(await inMerge(g)) || !(await g.status()).conflicted.length) {
      return { ok: false, log: [...log, `Pull failed: ${redactUrlCreds(e.message)}`] };
    }
    if (await resolveNoiseConflicts(ctx)) {
      await assertBranch(ctx);
      await guardCopyIndex(g);
      await g.raw(['commit', '--no-edit']);
      if (await lfsAvailable(g)) await g.raw(['lfs', 'pull']).catch(() => {});
      log.push('Pulled (auto-resolved generated-file conflicts)');
    } else {
      const st = await g.status();
      await assertBranch(ctx);
      await g.raw(['merge', '--abort']);
      return { ok: false, log: [...log, `Conflicts need manual resolution: ${st.conflicted.join(', ')}`] };
    }
  }
  try {
    log.push(await pushImpl(ctx));
  } catch (e: any) {
    if (e instanceof GitTargetError) throw e;
    log.push(`Push failed: ${redactUrlCreds(e.message)}`);
    return { ok: false, log };
  }
  return { ok: true, log };
}
