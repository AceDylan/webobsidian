import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'webobsidian-vault-compat-'));
const vaultRoot = path.join(testRoot, 'vault');
const dataRoot = path.join(testRoot, 'data');

process.env.VAULT_PATH = vaultRoot;
process.env.DATA_DIR = dataRoot;

const vault = await import('../src/services/vault.js');

const owner = typeof process.getuid === 'function' && process.getuid() === 0 ? 1000 : process.getuid?.() ?? 0;
const group = typeof process.getgid === 'function' && process.getuid?.() === 0 ? 1000 : process.getgid?.() ?? 0;

async function setMetadata(target: string, mode: number): Promise<void> {
  if (typeof process.getuid === 'function' && process.getuid() === 0) {
    await fs.chown(target, owner, group);
  }
  await fs.chmod(target, mode);
}

async function assertMetadata(target: string, mode: number): Promise<void> {
  const stat = await fs.stat(target);
  assert.equal(stat.uid, owner, `${target} should inherit uid`);
  assert.equal(stat.gid, group, `${target} should inherit gid`);
  assert.equal(stat.mode & 0o777, mode, `${target} should inherit mode policy`);
}

before(async () => {
  await fs.mkdir(vaultRoot, { recursive: true });
  await setMetadata(vaultRoot, 0o770);
});

after(async () => {
  await fs.rm(testRoot, { recursive: true, force: true });
});

test('atomic text saves preserve an existing file owner, group, and mode', async () => {
  const target = path.join(vaultRoot, 'existing.md');
  await fs.writeFile(target, 'before');
  await setMetadata(target, 0o640);

  await vault.writeFileText('existing.md', 'after');

  assert.equal(await fs.readFile(target, 'utf8'), 'after');
  await assertMetadata(target, 0o640);
});

test('new text, binary, and folder paths inherit from the nearest existing vault ancestor', async () => {
  const ancestor = path.join(vaultRoot, 'team');
  await fs.mkdir(ancestor);
  await setMetadata(ancestor, 0o750);

  await vault.writeFileText('team/text/parents/note.md', 'text');
  await assertMetadata(path.join(ancestor, 'text'), 0o750);
  await assertMetadata(path.join(ancestor, 'text/parents'), 0o750);
  await assertMetadata(path.join(ancestor, 'text/parents/note.md'), 0o640);

  await vault.createFileBuffer('team/uploads/parents/image.bin', Buffer.from([1, 2, 3]));
  await assertMetadata(path.join(ancestor, 'uploads'), 0o750);
  await assertMetadata(path.join(ancestor, 'uploads/parents'), 0o750);
  await assertMetadata(path.join(ancestor, 'uploads/parents/image.bin'), 0o640);

  await vault.createFolder('team/folders/parents/leaf');
  await assertMetadata(path.join(ancestor, 'folders'), 0o750);
  await assertMetadata(path.join(ancestor, 'folders/parents'), 0o750);
  await assertMetadata(path.join(ancestor, 'folders/parents/leaf'), 0o750);
});

test('an upload never replaces a file: a taken name gets the next free number', async () => {
  const target = path.join(vaultRoot, 'taken.png');
  await fs.writeFile(target, Buffer.from([0]));
  await setMetadata(target, 0o600);

  assert.equal(await vault.createFileBuffer('taken.png', Buffer.from([1])), 'taken 1.png');
  // at the same moment: each gets a name of its own
  const names = await Promise.all([2, 3, 4].map((n) => vault.createFileBuffer('taken.png', Buffer.from([n]))));

  assert.deepEqual([...names].sort(), ['taken 2.png', 'taken 3.png', 'taken 4.png']);
  assert.deepEqual(await fs.readFile(target), Buffer.from([0]));
  await assertMetadata(target, 0o600);
  for (const [i, name] of names.entries()) {
    assert.deepEqual(await fs.readFile(path.join(vaultRoot, name)), Buffer.from([i + 2]));
  }
  // a folder of that name is in the way just the same
  await fs.mkdir(path.join(vaultRoot, 'folder.png'));
  assert.equal(await vault.createFileBuffer('folder.png', Buffer.from([5])), 'folder 1.png');
});

test('failed atomic text saves remove their temporary file', async () => {
  const blocked = path.join(vaultRoot, 'blocked.md');
  await fs.mkdir(blocked);
  await fs.writeFile(path.join(blocked, 'child'), 'keep directory non-empty');

  await assert.rejects(vault.writeFileText('blocked.md', 'cannot replace a directory'));

  const leftovers = (await fs.readdir(vaultRoot)).filter((name) => name.startsWith('.wo-write-'));
  assert.deepEqual(leftovers, []);
});

test('an external creator at the publication boundary wins without losing its bytes', async () => {
  const target = path.join(vaultRoot, 'photo notes.md');
  const link = fs.link;
  fs.link = async (old, dest) => {
    if (dest === target) await fs.writeFile(target, 'written by another app', { flag: 'wx' });
    return link(old, dest);
  };
  try {
    await assert.rejects(vault.createFileText('photo notes.md', 'template'), { status: 409, code: 'EEXIST' });
    assert.equal(await fs.readFile(target, 'utf8'), 'written by another app');
    assert.deepEqual((await fs.readdir(vaultRoot)).filter((n) => n.startsWith('.wo-write-')), []);
  } finally { fs.link = link; }
});

test('versioned rename rejects a changed source before moving it', async () => {
  await fs.writeFile(path.join(vaultRoot, 'source.md'), 'previewed');
  const opened = await vault.fileVersion('source.md');
  await fs.writeFile(path.join(vaultRoot, 'source.md'), 'edited outside the app');
  await assert.rejects(vault.rename('source.md', 'destination.md', opened), { status: 409 });
  assert.equal(await fs.readFile(path.join(vaultRoot, 'source.md'), 'utf8'), 'edited outside the app');
  await assert.rejects(fs.stat(path.join(vaultRoot, 'destination.md')), { code: 'ENOENT' });
});
