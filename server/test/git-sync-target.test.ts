import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import express from 'express';

const fixtureRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-sync-target-'));
process.env.DATA_DIR = path.join(fixtureRoot, 'data');
process.env.VAULT_PATH = path.join(fixtureRoot, 'vault');
process.env.GIT_CONFIG_GLOBAL = path.join(fixtureRoot, 'no-global-config');
process.env.GIT_CONFIG_NOSYSTEM = '1';
process.env.GIT_ALLOW_PROTOCOL = 'file'; // Fixtures must never contact a network remote.

const { updateSettings } = await import('../src/services/settings.js');
const { gitRouter } = await import('../src/routes/git.js');
const { issueToken } = await import('../src/services/auth.js');
const { errorHandler } = await import('../src/middleware/error.js');
const service = await import('../src/services/git.js');
const run = promisify(execFile);
const git = async (cwd: string, ...args: string[]) => (await run('git', ['-C', cwd, ...args])).stdout.trim();
let server: http.Server, url: string, bearer: string;
before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/git', gitRouter);
  app.use(errorHandler);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  url = `http://127.0.0.1:${addr.port}/api/git`;
  bearer = await issueToken();
});
after(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  await fs.rm(fixtureRoot, { recursive: true, force: true });
});

async function api(action: string, lang = 'en') {
  const res = await fetch(`${url}/${action}`, {
    method: action === 'status' ? 'GET' : 'POST',
    headers: { authorization: `Bearer ${bearer}`, 'accept-language': lang },
  });
  return { status: res.status, body: await res.json() };
}

async function repos(branch = 'main') {
  const tmp = await fs.mkdtemp(path.join(fixtureRoot, 'case-'));
  const vault = path.join(tmp, 'vault'), remote = path.join(tmp, 'origin.git');
  await fs.mkdir(vault);
  await git(tmp, 'init', '--bare', '-b', branch, remote);
  await updateSettings((s) => {
    s.vault.path = vault;
    Object.assign(s.git, { enabled: true, branch, remote, lfsPatterns: ['*.pdf'] });
  });
  return { tmp, vault, remote };
}

async function seed(branch = 'main') {
  const r = await repos(branch);
  await fs.writeFile(path.join(r.vault, 'note.md'), 'initial\n');
  const sync = await api('sync');
  assert.equal(sync.status, 200, JSON.stringify(sync));
  assert.equal(sync.body.ok, true, JSON.stringify(sync));
  assert.equal(await git(r.remote, 'show', `${branch}:note.md`), 'initial');
  return r;
}

test('new non-main branch bootstraps, imports remote edits and publishes the checked-out commit', async () => {
  const { tmp, vault, remote } = await seed('notes/live');
  assert.equal(await git(vault, 'branch', '--show-current'), 'notes/live');
  assert.match(await git(remote, 'show', 'notes/live:.gitattributes'), /\*\.pdf filter=lfs/);
  const peer = path.join(tmp, 'peer');
  await git(tmp, 'clone', remote, peer);
  await fs.writeFile(path.join(peer, 'remote.md'), 'from peer');
  await git(peer, 'add', 'remote.md');
  await git(peer, '-c', 'user.name=Peer', '-c', 'user.email=peer@example.test', 'commit', '-m', 'peer');
  await git(peer, 'push');
  await fs.writeFile(path.join(vault, 'local.md'), 'from vault');
  const r = await api('sync');
  assert.equal(r.body.ok, true, JSON.stringify(r));
  assert.equal(await fs.readFile(path.join(vault, 'remote.md'), 'utf8'), 'from peer');
  assert.equal(await git(remote, 'show', 'notes/live:local.md'), 'from vault');
  assert.equal(await git(remote, 'rev-parse', 'refs/heads/notes/live'), await git(vault, 'rev-parse', 'HEAD'));
});

for (const detached of [false, true]) {
  test(`${detached ? 'detached' : 'mismatched'} HEAD: all manual writes refuse before touching refs, index, files, or origin`, async () => {
    const { vault, remote } = await seed();
    await git(vault, 'switch', ...(detached ? ['--detach'] : ['-c', 'draft']));
    await fs.writeFile(path.join(vault, 'note.md'), 'staged');
    await git(vault, 'add', 'note.md');
    await fs.writeFile(path.join(vault, 'note.md'), 'not staged');
    // Would be silently repointed/rewritten by previous init, pull or push logic.
    const beforeOrigin = remote + '.old';
    await git(vault, 'remote', 'set-url', 'origin', beforeOrigin);
    await updateSettings((s) => { s.git.lfsPatterns = ['*.new-pattern']; });
    const before = {
      local: await git(vault, 'show-ref'), remote: await git(remote, 'show-ref'),
      index: await git(vault, 'write-tree'), head: await git(vault, 'rev-parse', 'HEAD'),
      attrs: await fs.readFile(path.join(vault, '.gitattributes'), 'utf8'),
    };
    const status = (await api('status')).body;
    assert.equal(status.checkedOutBranch, detached ? null : 'draft');
    for (const action of ['sync', 'commit', 'pull', 'push', 'init']) {
      const result = await api(action, 'zh-CN,zh;q=0.9,en;q=0.8');
      assert.equal(result.status, 409, JSON.stringify(result));
      assert.match(result.body.error, detached ? /HEAD.*main.*同步/ : /draft.*main.*同步/);
    }
    assert.equal(await git(vault, 'branch', '--show-current'), detached ? '' : 'draft');
    assert.equal(await git(vault, 'rev-parse', 'HEAD'), before.head);
    assert.equal(await git(vault, 'show-ref'), before.local);
    assert.equal(await git(remote, 'show-ref'), before.remote);
    assert.equal(await git(vault, 'write-tree'), before.index);
    assert.equal(await git(vault, 'remote', 'get-url', 'origin'), beforeOrigin);
    assert.equal(await fs.readFile(path.join(vault, 'note.md'), 'utf8'), 'not staged');
    assert.equal(await fs.readFile(path.join(vault, '.gitattributes'), 'utf8'), before.attrs);
  });
}

test('wrong vault path: refuse a parent repo or missing directory, without initializing a replacement', async () => {
  const { tmp, vault, remote } = await seed();
  const nested = path.join(vault, 'nested');
  await fs.mkdir(nested);
  const before = await git(remote, 'show-ref');
  await updateSettings((s) => { s.vault.path = nested; });
  const result = await api('sync');
  assert.equal(result.status, 409);
  assert.match(result.body.error, /root of its own Git working tree/);
  assert.deepEqual(await fs.readdir(nested), []);
  const missing = path.join(tmp, 'not-mounted');
  await updateSettings((s) => { s.vault.path = missing; });
  assert.equal((await api('status')).status, 409);
  assert.equal((await api('sync')).status, 409);
  await assert.rejects(fs.stat(missing), { code: 'ENOENT' });
  assert.equal(await git(remote, 'show-ref'), before);
});

test('pending commit is not redirected into a newly selected vault', async () => {
  const a = await seed();
  const b = await seed();
  await updateSettings((s) => { s.vault.path = a.vault; s.git.remote = a.remote; });
  await fs.writeFile(path.join(a.vault, 'pending.md'), 'A');
  await fs.writeFile(path.join(b.vault, 'pending.md'), 'B');
  const headA = await git(a.vault, 'rev-parse', 'HEAD'), headB = await git(b.vault, 'rev-parse', 'HEAD');
  const waiting = service.commitAll();
  const refusal = assert.rejects(waiting, /target changed/);
  await updateSettings((s) => { s.vault.path = b.vault; s.git.remote = b.remote; });
  await refusal;
  assert.equal(await git(a.vault, 'rev-parse', 'HEAD'), headA);
  assert.equal(await git(b.vault, 'rev-parse', 'HEAD'), headB);
  assert.equal(await git(a.vault, 'diff', '--cached', '--name-only'), '');
  assert.equal(await git(b.vault, 'diff', '--cached', '--name-only'), '');
});

test('failed fetch without a merge cannot be reported as an auto-resolved conflict or followed by a push', async () => {
  const { tmp, vault, remote } = await seed();
  const before = await git(remote, 'show-ref');
  // Receive-pack remains available on the same local remote: an erroneous push
  // would succeed. Only its upload-pack (fetch/pull) is unavailable.
  await git(vault, 'config', 'remote.origin.uploadpack', path.join(tmp, 'missing-upload-pack'));
  await fs.writeFile(path.join(vault, 'unsynced.md'), 'local');
  const result = await api('sync');
  assert.equal(result.body.ok, false, JSON.stringify(result));
  assert.match(result.body.log.at(-1), /Pull failed/);
  assert.equal(await git(remote, 'show-ref'), before);
  assert.equal(await git(vault, 'show', 'HEAD:unsynced.md'), 'local');
});

test('clone of a matching non-main branch restores an LFS-tracked attachment', async (t) => {
  if (!await git(fixtureRoot, 'lfs', 'version').then(() => true, () => false)) {
    t.skip('git-lfs not installed');
    return;
  }
  // Simulate a normal installation, but write only to this test's Git config.
  await git(fixtureRoot, 'lfs', 'install', '--skip-repo');
  const { tmp, vault, remote } = await seed('notes/live');
  const attachment = Buffer.from('synthetic attachment\n');
  await fs.writeFile(path.join(vault, 'file.pdf'), attachment);
  assert.equal((await api('sync')).body.ok, true);
  assert.match(await git(remote, 'show', 'notes/live:file.pdf'), /oid sha256:/);
  const clonePath = path.join(tmp, 'dest');
  await fs.mkdir(clonePath);
  await updateSettings(s => { s.vault.path = clonePath; });
  const result = await api('clone');
  assert.equal(result.status, 200, JSON.stringify(result));
  assert.equal(result.body.checkedOutBranch, 'notes/live');
  assert.deepEqual(await fs.readFile(path.join(clonePath, 'file.pdf')), attachment);
});

for (const generated of [false, true]) {
  test(`a real ${generated ? 'generated-file' : 'note'} conflict is ${generated ? 'resolved' : 'reported without pushing'}`, async () => {
    const { tmp, vault, remote } = await seed();
    const file = generated ? '.obsidian/state.json' : 'note.md';
    if (generated) {
      await fs.mkdir(path.join(vault, '.obsidian'));
      await fs.writeFile(path.join(vault, file), 'base\n');
      assert.equal((await api('sync')).body.ok, true);
    }
    const peer = path.join(tmp, 'peer');
    await git(tmp, 'clone', remote, peer);
    await fs.writeFile(path.join(peer, file), 'remote version\n');
    await git(peer, '-c', 'user.name=Peer', '-c', 'user.email=peer@example.test', 'commit', '-am', 'peer edit');
    await git(peer, 'push');
    const remoteHead = await git(remote, 'rev-parse', 'main');
    await fs.writeFile(path.join(vault, file), 'local version\n');
    const r = await api('sync');
    assert.equal(r.status, 200, JSON.stringify(r));
    assert.equal(r.body.ok, generated, JSON.stringify(r));
    if (generated) {
      assert.match(r.body.log.join('\n'), /auto-resolved generated-file conflicts/);
      assert.equal(await git(remote, 'show', `main:${file}`), 'local version');
    } else {
      assert.match(r.body.log.at(-1), /Conflicts need manual resolution: note.md/);
      assert.equal(await git(remote, 'rev-parse', 'main'), remoteHead);
      assert.equal(await git(remote, 'show', `main:${file}`), 'remote version');
      assert.equal(await git(vault, 'show', `HEAD:${file}`), 'local version');
    }
  });
}
