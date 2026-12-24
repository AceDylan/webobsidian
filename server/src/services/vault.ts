import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { destinationExists, renameNoReplace } from '../lib/renameNoReplace.js';
import { getSettings } from './settings.js';

export interface TreeNode {
  name: string;
  path: string; // vault-relative, posix style
  type: 'file' | 'folder';
  ext?: string;
  size?: number;
  mtime?: number; // last-modified (ms) — for sort-by-modified-time
  ctime?: number; // created/birth (ms) — for sort-by-created-time
  children?: TreeNode[];
}

/**
 * In-memory mtime/ctime cache so sort-by-time costs ONE stat per file total,
 * not 27k stats on every tree fetch (the tree is refetched on each fs event).
 * Filled lazily during listTree(); the file watcher invalidates changed paths
 * (see invalidateStat), so steady-state tree fetches do zero extra syscalls.
 */
const statCache = new Map<string, { m: number; c: number }>();

export function invalidateStat(rel: string): void {
  statCache.delete(rel);
}

async function fileStat(abs: string, rel: string): Promise<{ m: number; c: number }> {
  const hit = statCache.get(rel);
  if (hit) return hit;
  let v = { m: 0, c: 0 };
  try {
    const st = await fs.stat(abs);
    // birthtime can be 0 on some Linux filesystems → fall back to mtime.
    v = { m: st.mtimeMs, c: st.birthtimeMs || st.mtimeMs };
  } catch { /* file vanished mid-walk — leave zeros */ }
  statCache.set(rel, v);
  return v;
}

const TEXT_EXTS = new Set([
  '.md', '.markdown', '.txt', '.json', '.csv', '.canvas', '.css', '.js', '.yml', '.yaml',
]);

const IGNORED = new Set(['.git', 'node_modules']);

function unavailableVault(root: string): Error {
  return Object.assign(new Error(`Vault directory unavailable: ${root}. Check the path or restore the mount; no replacement was created.`),
    { status: 409, code: 'VAULT_UNAVAILABLE' });
}

/** The target directory is provisioned by the operator (or the desktop picker).
 * Never create it on behalf of a request: a missing path may be a lost mount. */
export async function getVaultRoot(): Promise<string> {
  const configured = (await getSettings()).vault.path;
  if (!configured.trim()) throw unavailableVault('(not configured)');
  const root = path.resolve(configured);
  let stat;
  try {
    stat = await fs.stat(root);
  } catch (err: any) {
    if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') throw unavailableVault(root);
    throw err;
  }
  if (!stat.isDirectory()) throw unavailableVault(root);
  return root;
}

/** Resolve a vault-relative path to an absolute one, refusing traversal. */
export async function resolveInVault(relPath: string): Promise<string> {
  const root = await getVaultRoot();
  const clean = relPath.replace(/^[/\\]+/, '');
  const abs = path.resolve(root, clean);
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;
  if (abs !== root && !abs.startsWith(rootWithSep)) {
    throw Object.assign(new Error('Path escapes vault'), { status: 400 });
  }
  // Never resolve into the vault's own git metadata: an authenticated write to
  // e.g. .git/hooks/post-merge would execute on the next git sync.
  if (path.relative(root, abs).split(path.sep).includes('.git')) {
    throw Object.assign(new Error('Path not allowed'), { status: 400 });
  }
  // Symlink guard: a symlink *inside* the vault could point outside it, which the
  // string-prefix check above can't catch. Resolve the real path of the deepest
  // existing ancestor and confirm it still lives under the vault root.
  await assertRealpathInVault(abs, root);
  return abs;
}

async function assertRealpathInVault(abs: string, root: string): Promise<void> {
  const realRoot = await fs.realpath(root).catch(() => root);
  const realRootSep = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  let probe = abs;
  for (;;) {
    try {
      const real = await fs.realpath(probe);
      if (real !== realRoot && !real.startsWith(realRootSep)) {
        throw Object.assign(new Error('Path escapes vault'), { status: 400 });
      }
      return; // deepest existing ancestor is inside the vault; the rest is new
    } catch (e: any) {
      if (e?.status === 400) throw e; // our own escape error — propagate
      const parent = path.dirname(probe);
      if (parent === probe) return; // reached fs root without resolving — nothing to verify
      probe = parent;
    }
  }
}

export function toRel(root: string, abs: string): string {
  return path.relative(root, abs).split(path.sep).join('/');
}

interface OwnershipPolicy {
  uid: number;
  gid: number;
  mode: number;
}

const textWriteLocks = new Map<string, Promise<void>>();

function metadataFromStat(stat: import('node:fs').BigIntStats): OwnershipPolicy {
  return {
    uid: Number(stat.uid),
    gid: Number(stat.gid),
    mode: Number(stat.mode & 0o7777n),
  };
}

function directoryModeFromAncestor(mode: number): number {
  // Keep ordinary permissions and setgid (important for group-shared vaults),
  // but do not copy file-only setuid or sticky semantics to every descendant.
  return mode & 0o2777;
}

function fileModeFromDirectory(mode: number): number {
  // Directory execute bits are traversal permissions, not a reason to make a
  // newly uploaded note or attachment executable.
  return mode & 0o666;
}

async function applyMetadata(target: string, policy: OwnershipPolicy, mode: number): Promise<void> {
  const current = await fs.stat(target, { bigint: true });
  if (Number(current.uid) !== policy.uid || Number(current.gid) !== policy.gid) {
    await fs.chown(target, policy.uid, policy.gid);
  }
  // chown may clear special bits, so mode is always applied last.
  await fs.chmod(target, mode);
}

/**
 * Create each missing directory separately and inherit uid/gid/mode from the
 * nearest directory that already exists inside the vault.
 */
export async function ensureDirectoryTree(absDir: string): Promise<OwnershipPolicy> {
  const root = await getVaultRoot();
  const target = path.resolve(absDir);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw Object.assign(new Error('Path escapes vault'), { status: 400 });
  }

  const missing: string[] = [];
  let probe = target;
  let policy: OwnershipPolicy | null = null;
  for (;;) {
    try {
      const stat = await fs.stat(probe, { bigint: true });
      if (!stat.isDirectory()) throw Object.assign(new Error('Path is not a directory'), { code: 'ENOTDIR' });
      policy = metadataFromStat(stat);
      break;
    } catch (error: any) {
      if (error?.code !== 'ENOENT') throw error;
      if (probe === root) throw unavailableVault(root);
      missing.unshift(probe);
      probe = path.dirname(probe);
    }
  }

  for (const dir of missing) {
    const desiredMode = directoryModeFromAncestor(policy.mode);
    let created = false;
    try {
      await fs.mkdir(dir, { mode: desiredMode });
      created = true;
    } catch (error: any) {
      if (error?.code !== 'EEXIST') throw error;
    }
    if (created) await applyMetadata(dir, policy, desiredMode);
    const stat = await fs.stat(dir, { bigint: true });
    if (!stat.isDirectory()) throw Object.assign(new Error('Path is not a directory'), { code: 'ENOTDIR' });
    policy = metadataFromStat(stat);
  }
  return policy;
}

async function statOrNull(abs: string): Promise<import('node:fs').BigIntStats | null> {
  try {
    return await fs.stat(abs, { bigint: true });
  } catch (error: any) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

function versionFromStat(stat: import('node:fs').BigIntStats): string {
  const metadata = [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs]
    .map((value) => value.toString())
    .join(':');
  return createHash('sha256').update(metadata).digest('base64url');
}

function conflictError(): Error & { status: number; code: string } {
  return Object.assign(new Error('File changed since it was opened'), {
    status: 409,
    code: 'VERSION_CONFLICT',
  });
}

async function assertExpectedVersion(abs: string, expectedVersion?: string): Promise<void> {
  if (expectedVersion === undefined) return;
  const current = await statOrNull(abs);
  if (!current || !current.isFile() || versionFromStat(current) !== expectedVersion) throw conflictError();
}

async function withTextWriteLock<T>(abs: string, action: () => Promise<T>): Promise<T> {
  const previous = textWriteLocks.get(abs) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = previous.catch(() => {}).then(() => gate);
  textWriteLocks.set(abs, queued);
  await previous.catch(() => {});
  try {
    return await action();
  } finally {
    release();
    if (textWriteLocks.get(abs) === queued) textWriteLocks.delete(abs);
  }
}

/** Build the full tree (folders + files), skipping ignored dirs. */
export async function listTree(): Promise<TreeNode> {
  const root = await getVaultRoot();

  async function walk(absDir: string): Promise<TreeNode[]> {
    const entries = await fs.readdir(absDir, { withFileTypes: true });
    // Stat files concurrently per directory (cached) so the one-time fill is fast;
    // steady state reads from statCache → no syscalls. mtime/ctime power sort-by-time.
    const nodes = await Promise.all(
      entries
        .filter((e) => !(IGNORED.has(e.name) || e.name.startsWith('.'))) // hide dotfiles like Obsidian
        .map(async (e): Promise<TreeNode | null> => {
          const abs = path.join(absDir, e.name);
          const rel = toRel(root, abs);
          if (e.isDirectory()) {
            return { name: e.name, path: rel, type: 'folder', children: await walk(abs) };
          }
          if (e.isFile()) {
            const { m, c } = await fileStat(abs, rel);
            return { name: e.name, path: rel, type: 'file', ext: path.extname(e.name).toLowerCase(), mtime: m, ctime: c };
          }
          return null;
        }),
    );
    const out = nodes.filter((n): n is TreeNode => n !== null);
    // folders first, then alphabetical (client re-sorts by the chosen order)
    out.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    return out;
  }

  return { name: path.basename(root), path: '', type: 'folder', children: await walk(root) };
}

export function isTextFile(rel: string): boolean {
  return TEXT_EXTS.has(path.extname(rel).toLowerCase());
}

export async function readFileText(rel: string): Promise<string> {
  const abs = await resolveInVault(rel);
  return fs.readFile(abs, 'utf8');
}

export interface VersionedText {
  content: string;
  version: string;
}

/** Read content and metadata from the same open inode so the token matches the bytes. */
export async function readFileTextVersioned(rel: string): Promise<VersionedText> {
  const abs = await resolveInVault(rel);
  const handle = await fs.open(abs, 'r');
  try {
    const stat = await handle.stat({ bigint: true });
    const content = await handle.readFile({ encoding: 'utf8' });
    return { content, version: versionFromStat(stat) };
  } finally {
    await handle.close();
  }
}

export async function readFileBuffer(rel: string): Promise<Buffer> {
  const abs = await resolveInVault(rel);
  return fs.readFile(abs);
}

export async function fileVersion(rel: string): Promise<string> {
  const abs = await resolveInVault(rel);
  return versionFromStat(await fs.stat(abs, { bigint: true }));
}

export async function writeFileText(
  rel: string,
  content: string,
  expectedVersion?: string,
): Promise<{ version: string }> {
  const abs = await resolveInVault(rel);
  return withTextWriteLock(abs, () => writeTextLocked(abs, content, expectedVersion));
}

/** Create a complete note without ever replacing an existing path. */
export async function createFileText(rel: string, content: string): Promise<{ version: string }> {
  const abs = await resolveInVault(rel);
  return withTextWriteLock(abs, () => writeTextLocked(abs, content, undefined, true));
}

/**
 * Read-modify-write a text file under its per-path write lock, so no other write
 * through this process (web saves, agent PUT/PATCH) can interleave. `update` gets the
 * current text (null when the file does not exist) and returns the new text, or null
 * to leave the file alone. `onWritten` runs inside the lock right after a successful
 * write (e.g. to remember an idempotency key before the next queued request looks).
 */
export async function updateFileText(
  rel: string,
  update: (current: string | null) => string | null | Promise<string | null>,
  onWritten?: (content: string) => void,
): Promise<{ written: boolean; content: string | null; version: string | null }> {
  const abs = await resolveInVault(rel);
  return withTextWriteLock(abs, async () => {
    const stat = await statOrNull(abs);
    if (stat && !stat.isFile()) throw Object.assign(new Error('Path is not a file'), { code: 'EISDIR' });
    const current = stat ? await fs.readFile(abs, 'utf8') : null;
    const next = await update(current);
    if (next === null) return { written: false, content: current, version: stat ? versionFromStat(stat) : null };
    const { version } = await writeTextLocked(abs, next);
    onWritten?.(next);
    return { written: true, content: next, version };
  });
}

/** Atomic replace of a text file; the caller holds the path's write lock. */
async function writeTextLocked(abs: string, content: string, expectedVersion?: string, createOnly = false): Promise<{ version: string }> {
  await assertExpectedVersion(abs, expectedVersion);
  const parentMetadata = await ensureDirectoryTree(path.dirname(abs));
  const tmp = path.join(path.dirname(abs), `.wo-write-${randomBytes(8).toString('hex')}`);
  const handle = await fs.open(tmp, 'wx');
  let renamed = false;
  try {
    await handle.writeFile(content, { encoding: 'utf8' });

    // Check again immediately before replacement. The in-process lock closes
    // races between web/agent requests; this second check also catches an
    // external editor changing the file while the temp file was prepared.
    const current = await statOrNull(abs);
    if (createOnly && current) throw destinationExists();
    if (expectedVersion !== undefined && (!current || versionFromStat(current) !== expectedVersion)) {
      throw conflictError();
    }
    if (current && !current.isFile()) {
      throw Object.assign(new Error('Path is not a file'), { code: 'EISDIR' });
    }

    const metadata = current ? metadataFromStat(current) : parentMetadata;
    const mode = current ? Number(current.mode & 0o7777n) : fileModeFromDirectory(metadata.mode);
    await applyMetadata(tmp, metadata, mode);
    if (createOnly) {
      // Publish a fully written inode. link() is atomic and fails on any existing
      // directory entry (including a dangling symlink); never open the target for writing.
      try { await fs.link(tmp, abs); }
      catch (e: any) {
        if (e.code === 'EEXIST') throw destinationExists();
        if (!['ENOTSUP', 'EOPNOTSUPP', 'EPERM', 'ENOSYS'].includes(e.code)) throw e;
        await renameNoReplace(tmp, abs); // e.g. a filesystem without hard links
        renamed = true;
      }
      if (!renamed) await fs.unlink(tmp); // before stat: unlink changes inode ctime
    } else {
      // Metadata preparation may yield; recheck after it as close to publication as possible.
      await assertExpectedVersion(abs, expectedVersion);
      await fs.rename(tmp, abs);
    }
    renamed = true;
    // Stat our own inode, never a different note swapped into the path before the response.
    return { version: versionFromStat(await handle.stat({ bigint: true })) };
  } finally {
    await handle.close();
    if (!renamed) await fs.rm(tmp, { force: true }).catch(() => {});
  }
}

/** Stores an upload without ever replacing a file: a taken name becomes "name 1.ext", "name 2.ext"…
 *  (as Obsidian does). Returns the path actually written. */
export async function createFileBuffer(rel: string, buf: Buffer): Promise<string> {
  const { dir, name, ext } = path.posix.parse(rel);
  for (let n = 0; ; n++) {
    const candidate = n === 0 ? rel : path.posix.join(dir, `${name} ${n}${ext}`);
    const abs = await resolveInVault(candidate);
    const parentMetadata = await ensureDirectoryTree(path.dirname(abs));
    let created = false;
    try {
      // Exclusive create, so two uploads at the same moment cannot share a name either.
      const handle = await fs.open(abs, 'wx');
      created = true;
      try {
        await handle.writeFile(buf);
      } finally {
        await handle.close();
      }
      await applyMetadata(abs, parentMetadata, fileModeFromDirectory(parentMetadata.mode));
      return candidate;
    } catch (error: any) {
      if (!created && error?.code === 'EEXIST') continue;
      if (created) await fs.rm(abs, { force: true }).catch(() => {});
      throw error;
    }
  }
}

export async function createFolder(rel: string): Promise<void> {
  const abs = await resolveInVault(rel);
  if (abs === await getVaultRoot()) throw destinationExists();
  const policy = await ensureDirectoryTree(path.dirname(abs));
  const mode = directoryModeFromAncestor(policy.mode);
  try { await fs.mkdir(abs, { mode }); }
  catch (e: any) { if (e.code === 'EEXIST') throw destinationExists(); throw e; }
  await applyMetadata(abs, policy, mode);
}

/**
 * Resolve a directory path against the folders that already exist, matching each
 * segment case-insensitively. Prevents creating a case-duplicate folder (e.g. a
 * new `attachments` next to an existing `Attachments`) on case-sensitive
 * filesystems. Segments with no existing match are kept verbatim.
 */
export async function resolveDirCaseInsensitive(rel: string): Promise<string> {
  const root = await getVaultRoot();
  const segs = rel.split('/').filter(Boolean);
  const out: string[] = [];
  let curAbs = root;
  for (const seg of segs) {
    let actual = seg;
    try {
      const entries = await fs.readdir(curAbs, { withFileTypes: true });
      const exact = entries.find((e) => e.isDirectory() && e.name === seg);
      const ci = exact ?? entries.find((e) => e.isDirectory() && e.name.toLowerCase() === seg.toLowerCase());
      if (ci) actual = ci.name;
    } catch {
      /* directory doesn't exist yet — keep the requested casing */
    }
    out.push(actual);
    curAbs = path.join(curAbs, actual);
  }
  return out.join('/');
}

export async function exists(rel: string): Promise<boolean> {
  try {
    await fs.access(await resolveInVault(rel));
    return true;
  } catch (err: any) {
    if (err?.code === 'VAULT_UNAVAILABLE') throw err;
    return false;
  }
}

export async function rename(from: string, to: string, expectedVersion?: string): Promise<void> {
  const absFrom = await resolveInVault(from);
  const absTo = await resolveInVault(to);
  const root = await getVaultRoot();
  assertMovePaths(root, absFrom, absTo);
  await ensureDirectoryTree(path.dirname(absTo));
  // Coordinate with this process's versioned editors on both names as well.
  const [a, b] = [absFrom, absTo].sort();
  await withTextWriteLock(a, () => withTextWriteLock(b, async () => {
    await assertExpectedVersion(absFrom, expectedVersion);
    await renameNoReplace(absFrom, absTo);
  }));
}

function assertMovePaths(root: string, from: string, to: string) {
  if (from === root || to === root || to === from || to.startsWith(from + path.sep)) {
    throw Object.assign(new Error('Cannot move or copy into itself'), { status: 400 });
  }
}

/** Stage off-tree; publish exactly one complete entry without merging or replacing. */
export async function copy(
  from: string, requested: string, numbered = false,
): Promise<{ to: string; files: string[] }> {
  const root = await getVaultRoot();
  const absFrom = await resolveInVault(from);
  const absTo = await resolveInVault(requested);
  if (absFrom !== absTo || !numbered) assertMovePaths(root, absFrom, absTo);
  else if (absFrom === root) throw Object.assign(new Error('Cannot copy the vault root'), { status: 400 });
  const parent = path.dirname(absTo);
  await ensureDirectoryTree(parent);
  const staging = await fs.mkdtemp(path.join(parent, '.wo-copy-'));
  try {
    const staged = path.join(staging, 'item');
    await fs.cp(absFrom, staged, { recursive: true, force: false, errorOnExist: true, verbatimSymlinks: true });
    const files: string[] = [];
    async function collect(dir: string) {
      for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
        if (IGNORED.has(ent.name)) continue;
        const child = path.join(dir, ent.name);
        if (ent.isDirectory()) await collect(child);
        else if (ent.isFile()) files.push(toRel(staged, child));
      }
    }
    if ((await fs.lstat(staged)).isDirectory()) await collect(staged);
    else files.push('');
    const name = path.basename(absTo);
    const ext = path.extname(name);
    const stem = name.slice(0, name.length - ext.length);
    const taken = numbered ? new Set((await fs.readdir(parent)).map((n) => n.toLowerCase())) : null;
    for (let i = 0; ; i++) {
      const candidate = i === 0 ? name : `${stem} copy${i === 1 ? '' : ' ' + (i - 1)}${ext}`;
      if ((i === 0 && absFrom === absTo) || taken?.has(candidate.toLowerCase())) continue;
      const dest = path.join(parent, candidate);
      try { await renameNoReplace(staged, dest); }
      catch (e: any) {
        if (numbered && e.code === 'EEXIST') continue; // another process won this name
        throw e;
      }
      const to = toRel(root, dest);
      return { to, files: files.map((suffix) => suffix ? path.posix.join(to, suffix) : to) };
    }
  } finally {
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

/** Permanently delete a file or folder (no trash). */
export async function remove(rel: string): Promise<void> {
  const abs = await resolveInVault(rel);
  await fs.rm(abs, { recursive: true, force: true });
}

/** Move a path into the vault trash folder, preserving relative layout. */
export async function trash(rel: string): Promise<string> {
  const s = await getSettings();
  const root = await getVaultRoot();
  const absFrom = await resolveInVault(rel);
  const trashRoot = path.join(root, s.vault.trash);
  const dest = path.join(trashRoot, rel);
  await ensureDirectoryTree(path.dirname(dest));
  // avoid collision
  let finalDest = dest;
  if (await pathExists(finalDest)) {
    const ext = path.extname(dest);
    finalDest = `${dest.slice(0, dest.length - ext.length)}.${Date.now()}${ext}`;
  }
  await fs.rename(absFrom, finalDest);
  return toRel(root, finalDest);
}

async function pathExists(abs: string): Promise<boolean> {
  try {
    await fs.access(abs);
    return true;
  } catch {
    return false;
  }
}

/** ---- Trash (FR-1) -------------------------------------------------------- */

export interface TrashItem {
  name: string; // basename
  path: string; // vault-relative, including the trash prefix, e.g. ".trash/folder/note.md"
  original: string; // where it restores to, e.g. "folder/note.md"
  ext: string;
  size: number;
  mtime: number; // deletion time (file mtime when it landed in trash)
}

async function getTrashRoot(): Promise<string> {
  const s = await getSettings();
  const root = await getVaultRoot();
  return path.join(root, s.vault.trash);
}

/** Confirm `abs` lives inside the trash folder; return its trash-relative path. */
function assertInTrash(abs: string, trashRoot: string): string {
  const rel = path.relative(trashRoot, abs);
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw Object.assign(new Error('Not a trash item'), { status: 400 });
  }
  return rel;
}

/** Remove now-empty directories upward from `dir`, stopping at (and keeping) `stopAt`. */
async function pruneEmptyDirs(dir: string, stopAt: string): Promise<void> {
  let cur = path.resolve(dir);
  const root = path.resolve(stopAt);
  while (cur !== root && cur.startsWith(root + path.sep)) {
    try {
      const remaining = await fs.readdir(cur);
      if (remaining.length > 0) break;
      await fs.rmdir(cur);
    } catch {
      break;
    }
    cur = path.dirname(cur);
  }
}

/** List every file currently in the trash, newest deletion first. */
export async function listTrash(): Promise<TrashItem[]> {
  const root = await getVaultRoot();
  const trashRoot = await getTrashRoot();
  const out: TrashItem[] = [];
  async function walk(dir: string) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return; // trash folder doesn't exist yet
    }
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        await walk(abs);
      } else if (e.isFile()) {
        const st = await fs.stat(abs).catch(() => null);
        out.push({
          name: e.name,
          path: toRel(root, abs),
          original: path.relative(trashRoot, abs).split(path.sep).join('/'),
          ext: path.extname(e.name).toLowerCase(),
          size: st?.size ?? 0,
          mtime: st ? st.mtimeMs : 0,
        });
      }
    }
  }
  await walk(trashRoot);
  out.sort((a, b) => b.mtime - a.mtime);
  return out;
}

/** Move a trashed item back to its original location. Returns the restored rel path. */
export async function restoreFromTrash(trashRel: string): Promise<string> {
  const trashRoot = await getTrashRoot();
  const absFrom = await resolveInVault(trashRel);
  const relInTrash = assertInTrash(absFrom, trashRoot);
  let destRel = relInTrash.split(path.sep).join('/');
  let absTo = await resolveInVault(destRel);
  // Don't clobber a file that was recreated at the same path after deletion.
  if (await pathExists(absTo)) {
    const ext = path.extname(destRel);
    destRel = `${destRel.slice(0, destRel.length - ext.length)}.restored-${Date.now()}${ext}`;
    absTo = await resolveInVault(destRel);
  }
  await ensureDirectoryTree(path.dirname(absTo));
  await fs.rename(absFrom, absTo);
  await pruneEmptyDirs(path.dirname(absFrom), trashRoot);
  return destRel;
}

/** Permanently delete a single trashed item. */
export async function deleteFromTrash(trashRel: string): Promise<void> {
  const trashRoot = await getTrashRoot();
  const abs = await resolveInVault(trashRel);
  assertInTrash(abs, trashRoot);
  await fs.rm(abs, { recursive: true, force: true });
  await pruneEmptyDirs(path.dirname(abs), trashRoot);
}

/** Permanently delete everything in the trash. */
export async function emptyTrash(): Promise<void> {
  const trashRoot = await getTrashRoot();
  let entries;
  try {
    entries = await fs.readdir(trashRoot);
  } catch {
    return; // nothing to empty
  }
  for (const name of entries) {
    await fs.rm(path.join(trashRoot, name), { recursive: true, force: true });
  }
}

/** List all markdown files (vault-relative) for indexing. */
export async function listMarkdownFiles(): Promise<string[]> {
  const root = await getVaultRoot();
  const out: string[] = [];
  async function walk(dir: string) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      // Skip dotfiles/dot-dirs (`.trash`, `.obsidian`, …) like the tree view and
      // file index do — a note moved to `.trash` must not stay a live link target
      // (and would otherwise shadow a real file with the same basename).
      if (IGNORED.has(e.name) || e.name.startsWith('.')) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) await walk(abs);
      else if (e.isFile() && /\.(md|markdown)$/i.test(e.name)) out.push(toRel(root, abs));
    }
  }
  await walk(root);
  return out;
}
