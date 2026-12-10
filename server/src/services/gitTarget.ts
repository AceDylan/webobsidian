import { promises as fs } from 'node:fs';
import path from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { getSettings, type Settings } from './settings.js';

export class GitTargetError extends Error {
  readonly status = 409;
  constructor(message: string, readonly chinese: string) { super(message); }
}

export interface GitTarget {
  root: string;
  g: SimpleGit;
  settings: Settings;
  branch: string;
}

function staleTarget(): GitTargetError {
  return new GitTargetError(
    'The vault or Git sync target changed. Check Settings and retry.',
    '知识库或 Git 同步目标已变更，请核对设置后重试。',
  );
}

export async function openTarget(settings: Settings): Promise<GitTarget> {
  const root = path.resolve(settings.vault.path);
  if (!settings.vault.path.trim() || !(await fs.stat(root).catch(() => null))?.isDirectory()) {
    throw new GitTargetError('Vault directory not found. Check the vault path or mount.', '找不到知识库目录，请检查知识库路径或挂载点。');
  }
  return {
    root, settings, branch: settings.git.branch || 'main',
    g: simpleGit({ baseDir: root, trimmed: true, timeout: { block: 120_000 } }),
  };
}

/** Do not run a queued operation against a different vault/target than requested. */
export async function assertCurrentTarget(ctx: GitTarget): Promise<void> {
  const now = await getSettings();
  if (path.resolve(now.vault.path) !== ctx.root || (now.git.branch || 'main') !== ctx.branch ||
      now.git.remote !== ctx.settings.git.remote || now.git.token !== ctx.settings.git.token) throw staleTarget();
}

export async function assertBranch(ctx: GitTarget): Promise<void> {
  const { g, root, branch } = ctx;
  await assertCurrentTarget(ctx);
  // Git discovers repositories in ancestor directories; "is inside work tree" is
  // not sufficient. Compare canonical paths (also works for linked worktrees).
  const top = await g.raw(['rev-parse', '--show-toplevel']).catch(() => '');
  if (!top || await fs.realpath(top) !== await fs.realpath(root)) {
    throw new GitTargetError('The vault must be the root of its own Git working tree. Check the vault path.',
      '知识库目录必须是 Git 工作区的根目录，请核对知识库路径。');
  }
  // Unlike rev-parse HEAD, symbolic-ref also works on an unborn initial branch.
  const ref = await g.raw(['symbolic-ref', '--quiet', 'HEAD']).catch(() => '');
  if (!ref.startsWith('refs/heads/')) {
    throw new GitTargetError(`HEAD is not on a local branch. Check out "${branch}" in the vault before syncing.`,
      `HEAD 不在本地分支上，请先在知识库中手动切换到“${branch}”再同步。`);
  }
  const actual = ref.slice('refs/heads/'.length);
  if (actual !== branch) {
    throw new GitTargetError(`Git is on "${actual}", but Settings specify "${branch}". Make the branches match before syncing.`,
      `当前 Git 分支是“${actual}”，设置的同步分支是“${branch}”。请先核对并使两者一致，再同步。`);
  }
}
