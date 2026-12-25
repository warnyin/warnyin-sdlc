// How files land in a user's project: whole or not at all, never through a link, imports first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeTempProject, runCli, PKG_ROOT } from './helpers.mjs';
import { writeFileContained } from '../lib/safe-path.mjs';
import { formatIssues } from '../lib/validate.mjs';
import * as cli from '../bin/cli.mjs';

const CHECK = path.join(PKG_ROOT, '.github', 'scripts', 'release-check.mjs');
const LINK_SKIP = new Set(['EPERM', 'EACCES', 'ENOSYS']);

function linkOrSkip(t, target, linkPath, type) {
  try {
    fs.symlinkSync(target, linkPath, type);
    return true;
  } catch (err) {
    if (!LINK_SKIP.has(err.code)) throw err;
    t.skip(`symlinks unavailable here (${err.code})`);
    return false;
  }
}

function outside(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wsdlc-out-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function folder(t) {
  const root = makeTempProject(t);
  const dir = path.join(root, 'd');
  fs.mkdirSync(dir);
  return { root, dir, file: path.join(dir, 'f.txt') };
}

test('a write that throws part way leaves the old content and no temp file', (t) => {
  const { root, dir, file } = folder(t);
  fs.writeFileSync(file, 'old');
  const realWrite = fs.writeFileSync;
  const realWriteSync = fs.writeSync;
  const partial = (fd) => { realWriteSync.call(fs, fd, 'new'.slice(0, 1)); throw Object.assign(new Error('disk gone'), { code: 'EIO' }); };
  t.mock.method(fs, 'writeFileSync', function (target, ...rest) {
    if (typeof target === 'number' || target === file) {
      if (typeof target === 'number') return partial(target);
      realWrite.call(fs, target, 'n');
      throw Object.assign(new Error('disk gone'), { code: 'EIO' });
    }
    return realWrite.call(this, target, ...rest);
  });
  t.mock.method(fs, 'writeSync', function (fd, ...rest) { return partial(fd); });
  assert.throws(() => writeFileContained(root, file, 'new content'), /disk gone/);
  t.mock.restoreAll();
  assert.equal(fs.readFileSync(file, 'utf8'), 'old', 'the previous content is whole');
  assert.deepEqual(fs.readdirSync(dir), ['f.txt'], 'no temporary file left behind');
});

test('a write lands whole, leaves only the file, and keeps an existing mode', (t) => {
  const { root, dir, file } = folder(t);
  assert.equal(writeFileContained(root, file, 'first'), true);
  assert.equal(fs.readFileSync(file, 'utf8'), 'first');
  assert.equal(writeFileContained(root, file, 'second'), true);
  assert.equal(fs.readFileSync(file, 'utf8'), 'second');
  assert.deepEqual(fs.readdirSync(dir), ['f.txt']);
  // Runs on every platform: the mode handed to fchmod is the existing file's own.
  const before = fs.statSync(file).mode & 0o7777;
  const real = fs.fchmodSync;
  const modes = [];
  t.mock.method(fs, 'fchmodSync', function (fd, mode) { modes.push(mode); return real.call(fs, fd, mode); });
  assert.equal(writeFileContained(root, file, 'again'), true);
  t.mock.restoreAll();
  assert.deepEqual(modes, [before], 'the temp gets exactly the existing mode');
  if (process.platform === 'win32') return;
  fs.chmodSync(file, 0o755);
  assert.equal(writeFileContained(root, file, 'third'), true);
  assert.equal(fs.statSync(file).mode & 0o777, 0o755, 'an executable keeps its mode');
});

test('a refused rename falls back on EPERM and fails cleanly otherwise', (t) => {
  {
    const { root, dir, file } = folder(t);
    fs.writeFileSync(file, 'old');
    const real = fs.renameSync;
    let calls = 0;
    t.mock.method(fs, 'renameSync', function (...args) {
      calls += 1;
      if (calls === 1) throw Object.assign(new Error('held open'), { code: 'EPERM' });
      return real.apply(this, args);
    });
    assert.equal(writeFileContained(root, file, 'new'), true);
    t.mock.restoreAll();
    assert.ok(calls >= 1, 'a rename was attempted');
    assert.equal(fs.readFileSync(file, 'utf8'), 'new');
    assert.deepEqual(fs.readdirSync(dir), ['f.txt']);
  }
  {
    // The fallback re-checks containment: the folder became a link to OUT while the rename failed.
    const { root, dir, file } = folder(t);
    fs.writeFileSync(file, 'old');
    const out = outside(t);
    const realRename = fs.renameSync;
    let swapped = true;
    t.mock.method(fs, 'renameSync', function () {
      realRename.call(fs, dir, `${dir}-real`);
      try { fs.symlinkSync(out, dir, 'junction'); } catch (err) { if (!LINK_SKIP.has(err.code)) throw err; swapped = false; }
      throw Object.assign(new Error('held open'), { code: 'EPERM' });
    });
    if (!swapped) { t.mock.restoreAll(); t.skip('junctions unavailable'); return; }
    assert.throws(() => writeFileContained(root, file, 'new'), /held open/);
    t.mock.restoreAll();
    assert.deepEqual(fs.readdirSync(out), [], 'nothing written through the swapped link');
    // The temp was made in the folder that was moved aside; cleanup now resolves through the link
    // and cannot reach it. A swap mid-write is an attack, and it gains nothing: OUT stays empty.
    assert.equal(fs.readFileSync(path.join(`${dir}-real`, 'f.txt'), 'utf8'), 'old');
  }
  {
    const { root, dir, file } = folder(t);
    fs.writeFileSync(file, 'old');
    t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); });
    assert.throws(() => writeFileContained(root, file, 'new'), /no space/);
    t.mock.restoreAll();
    assert.equal(fs.readFileSync(file, 'utf8'), 'old');
    assert.deepEqual(fs.readdirSync(dir), ['f.txt']);
  }
});

test('a taken temp name is never removed, and a failing chmod or close leaves no temp', (t) => {
  {
    const { root, dir, file } = folder(t);
    fs.writeFileSync(file, 'old');
    const realOpen = fs.openSync;
    let taken = null;
    t.mock.method(fs, 'openSync', function (p, ...rest) {
      if (typeof p === 'string' && p !== file && taken === null) {
        taken = p;
        fs.writeFileSync(p, 'precious');
        throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      }
      return realOpen.call(this, p, ...rest);
    });
    assert.throws(() => writeFileContained(root, file, 'new'), /exists/);
    t.mock.restoreAll();
    assert.ok(taken, 'a temp path was asked for');
    assert.equal(fs.readFileSync(taken, 'utf8'), 'precious', 'someone else\'s file at the temp name survives');
    assert.equal(fs.readFileSync(file, 'utf8'), 'old');
  }
  for (const method of ['fchmodSync', 'closeSync']) {
    const { root, dir, file } = folder(t);
    fs.writeFileSync(file, 'old');
    const real = fs[method];
    let thrown = false;
    t.mock.method(fs, method, function (...args) {
      if (!thrown) { thrown = true; if (method === 'closeSync') real.apply(fs, args); throw Object.assign(new Error(`${method} failed`), { code: 'EIO' }); }
      return real.apply(this, args);
    });
    assert.throws(() => writeFileContained(root, file, 'new'), new RegExp(`${method} failed`));
    t.mock.restoreAll();
    assert.equal(fs.readFileSync(file, 'utf8'), 'old', `${method}: target kept`);
    assert.deepEqual(fs.readdirSync(dir), ['f.txt'], `${method}: no temp left`);
  }
});

test('a linked target or folder is refused and nothing lands anywhere', (t) => {
  {
    // A link inside the project is refused too (the containment rule), never replaced or followed.
    const { root, dir, file } = folder(t);
    fs.writeFileSync(path.join(dir, 'real.txt'), 'inside');
    if (!linkOrSkip(t, path.join(dir, 'real.txt'), file, 'file')) return;
    assert.equal(writeFileContained(root, file, 'mine'), false);
    assert.equal(fs.readFileSync(path.join(dir, 'real.txt'), 'utf8'), 'inside');
    assert.ok(fs.lstatSync(file).isSymbolicLink(), 'the link is left as it was');
    assert.deepEqual(fs.readdirSync(dir).sort(), ['f.txt', 'real.txt']);
  }
  {
    const { root, dir, file } = folder(t);
    const out = outside(t);
    if (!linkOrSkip(t, path.join(out, 'missing'), file, 'file')) return;
    assert.equal(writeFileContained(root, file, 'mine'), false, 'a dangling link is refused');
    assert.deepEqual(fs.readdirSync(out), []);
    assert.deepEqual(fs.readdirSync(dir), ['f.txt']);
  }
  {
    const { root, dir, file } = folder(t);
    const out = outside(t);
    fs.writeFileSync(path.join(out, 'x'), 'theirs');
    if (!linkOrSkip(t, path.join(out, 'x'), file, 'file')) return;
    assert.equal(writeFileContained(root, file, 'mine'), false);
    assert.equal(fs.readFileSync(path.join(out, 'x'), 'utf8'), 'theirs');
    assert.deepEqual(fs.readdirSync(dir), ['f.txt']);
    assert.deepEqual(fs.readdirSync(out), ['x']);
  }
  {
    const root = makeTempProject(t);
    const out = outside(t);
    if (!linkOrSkip(t, out, path.join(root, 'd'), 'junction')) return;
    assert.equal(writeFileContained(root, path.join(root, 'd', 'f.txt'), 'mine'), false);
    assert.deepEqual(fs.readdirSync(out), []);
  }
});

test('installOrder reads side-effect, dynamic and re-export imports', (t) => {
  const fx = makeTempProject(t);
  fs.writeFileSync(path.join(fx, 'a.mjs'), "import './b.mjs';\n");
  fs.writeFileSync(path.join(fx, 'b.mjs'), 'export const b = 1;\n');
  fs.writeFileSync(path.join(fx, 'c.mjs'), "const m = await import('./d.mjs');\n");
  fs.writeFileSync(path.join(fx, 'd.mjs'), 'export const d = 1;\n');
  fs.writeFileSync(path.join(fx, 'e.mjs'), "export { x } from './f.mjs';\n");
  fs.writeFileSync(path.join(fx, 'f.mjs'), 'export const x = 1;\n');
  const order = cli.installOrder(fx);
  for (const [importer, target] of [['a.mjs', 'b.mjs'], ['c.mjs', 'd.mjs'], ['e.mjs', 'f.mjs']]) {
    assert.ok(order.indexOf(target) < order.indexOf(importer), `${target} before ${importer}: ${order.join(', ')}`);
  }
});

function importsOf(file) {
  return [...fs.readFileSync(file, 'utf8').matchAll(/from\s+['"]\.\/([^'"/]+\.mjs)['"]/g)].map((m) => m[1]);
}

function assertImportsFirst(dir, order) {
  const files = order.filter((n) => n.endsWith('.mjs'));
  for (const [i, name] of files.entries()) {
    for (const dep of importsOf(path.join(dir, name))) {
      if (!fs.existsSync(path.join(dir, dep))) continue;
      const at = files.indexOf(dep);
      assert.ok(at !== -1 && at < i, `${name} imports ${dep}, which must come first: ${files.join(', ')}`);
    }
  }
}

test('installOrder is a permutation that puts every module before the siblings that import it', (t) => {
  assert.equal(typeof cli.installOrder, 'function', 'installOrder is exported from bin/cli.mjs');
  for (const rel of ['lib', 'payload/hooks', 'payload/playbook']) {
    const dir = path.join(PKG_ROOT, rel);
    const order = cli.installOrder(dir);
    assert.deepEqual([...order].sort(), fs.readdirSync(dir).sort(), `${rel}: every entry, once`);
    assertImportsFirst(dir, order);
  }
  const fx = makeTempProject(t);
  fs.writeFileSync(path.join(fx, 'a.mjs'), "import { b } from './b.mjs';\nimport { z } from './gone.mjs';\n");
  fs.writeFileSync(path.join(fx, 'b.mjs'), "import { c } from './c.mjs';\nexport const b = 1;\n");
  fs.writeFileSync(path.join(fx, 'c.mjs'), 'export const c = 1;\n');
  fs.mkdirSync(path.join(fx, 'sub'));
  fs.writeFileSync(path.join(fx, 'notes.md'), '# x\n');
  assert.deepEqual(cli.installOrder(fx), ['c.mjs', 'b.mjs', 'a.mjs', 'notes.md', 'sub'], 'an import of a missing file drops nothing');
  const cy = makeTempProject(t);
  fs.writeFileSync(path.join(cy, 'y.mjs'), "import { x } from './x.mjs';\nexport const y = 1;\n");
  fs.writeFileSync(path.join(cy, 'x.mjs'), "import { y } from './y.mjs';\nexport const x = 1;\n");
  assert.deepEqual(cli.installOrder(cy), ['y.mjs', 'x.mjs'], 'a cycle installs both, deterministically, without throwing');
});

test('init writes lib before the hooks, each module after its imports; an unchanged update keeps the manifest', async (t) => {
  const root = makeTempProject(t);
  const seen = [];
  const record = (p) => {
    if (typeof p !== 'string') return;
    const rel = path.relative(root, p).split(path.sep).join('/');
    if (rel.startsWith('sdlc/.hooks/') && rel.endsWith('.mjs') && !seen.includes(rel)) seen.push(rel);
  };
  const realOpen = fs.openSync;
  const realWrite = fs.writeFileSync;
  t.mock.method(fs, 'openSync', function (p, ...rest) { record(p); return realOpen.call(this, p, ...rest); });
  t.mock.method(fs, 'writeFileSync', function (p, ...rest) { record(p); return realWrite.call(this, p, ...rest); });
  // A contained write lands by renaming a temp file onto the path.
  const realRename = fs.renameSync;
  t.mock.method(fs, 'renameSync', function (from, to) { record(to); return realRename.call(this, from, to); });
  t.mock.method(console, 'log', () => {});
  await cli.main(['init', '--tool', 'claude'], root);
  t.mock.restoreAll();
  const isLib = (r) => r.startsWith('sdlc/.hooks/lib/');
  const firstLib = seen.findIndex(isLib);
  const firstHook = seen.findIndex((r) => !isLib(r));
  assert.ok(firstLib !== -1 && firstHook !== -1, `both trees written: ${seen.join(', ')}`);
  assert.ok(firstLib < firstHook, `lib before hooks: ${seen.join(', ')}`);
  assertImportsFirst(path.join(PKG_ROOT, 'lib'), seen.filter(isLib).map((r) => r.slice('sdlc/.hooks/lib/'.length)));
  assertImportsFirst(path.join(PKG_ROOT, 'payload/hooks'), seen.filter((r) => !isLib(r)).map((r) => r.slice('sdlc/.hooks/'.length)));

  const manifest = path.join(root, 'sdlc/.state/manifest');
  const before = fs.readFileSync(manifest, 'utf8');
  const res = runCli(root, ['update']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /pruned: 0\b/);
  assert.match(res.stdout, /written: 0\b/);
  assert.equal(fs.readFileSync(manifest, 'utf8'), before, 'an unchanged update leaves the manifest byte-identical');
});

function runCheck(t, changelog, { version = '1.2.3' } = {}) {
  const dir = makeTempProject(t);
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: '@warnyin/sdlc', version }));
  if (changelog !== null) fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), changelog);
  const res = spawnSync(process.execPath, [CHECK], {
    cwd: dir, env: { ...process.env, GITHUB_REF_NAME: `v${version}` }, input: '11.5.1', encoding: 'utf8',
  });
  if (res.error) throw res.error;
  return res;
}

test('release-check needs CHANGELOG.md to open with the version heading', (t) => {
  const unreleased = runCheck(t, '# Changelog\n\n## Unreleased\n\n- x\n\n## 1.2.2 (2026-01-01)\n');
  assert.notEqual(unreleased.status, 0);
  assert.ok(unreleased.stderr.includes('## Unreleased'), unreleased.stderr);
  assert.ok(unreleased.stderr.includes('1.2.3'), unreleased.stderr);
  for (const [label, text] of [
    ['missing', null],
    ['older version', '# Changelog\n\n## 1.2.2 (2026-01-01)\n'],
    ['no date', '# Changelog\n\n## 1.2.3\n'],
    ['no sections', '# Changelog\n'],
    ['a longer version', '# Changelog\n\n## 1.2.30 (2026-01-01)\n'],
  ]) {
    const res = runCheck(t, text);
    assert.notEqual(res.status, 0, `${label}: ${res.stdout}`);
    assert.match(res.stderr, /^release-check: .*CHANGELOG/m, `${label}: refused by the CHANGELOG check, not a crash`);
  }
  const ok = runCheck(t, '# Changelog\r\n\r\n## 1.2.3 (2026-10-26)\r\n\r\n- x\r\n');
  assert.equal(ok.status, 0, ok.stderr);
});

test('formatIssues prints a file name with C1 and bidi characters escaped', () => {
  const text = formatIssues([{ level: 'error', where: 'steering/a\u009b\u202e.md', msg: 'x\u001b[2K' }]);
  assert.equal(text, '✖ [steering/a\\u{9b}\\u{202e}.md] x\\u{1b}[2K');
});
