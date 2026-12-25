import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempProject, runCli, PKG_ROOT } from './helpers.mjs';

test('init: scaffolds sdlc/, records tools, appends .gitignore, writes manifest', (t) => {
  const dir = makeTempProject(t);
  const res = runCli(dir, ['init', '--tool', 'claude']);
  assert.equal(res.status, 0, res.stderr);

  for (const rel of [
    'sdlc/config.yaml',
    'sdlc/context/constitution.md',
    'sdlc/harness.md',
    'sdlc/context/steering',
    'sdlc/specs',
    'sdlc/.state/manifest',
  ]) {
    assert.ok(fs.existsSync(path.join(dir, rel)), `missing ${rel}`);
  }
  assert.match(fs.readFileSync(path.join(dir, 'sdlc/config.yaml'), 'utf8'), /tools: \[claude\]/);
  assert.match(fs.readFileSync(path.join(dir, '.gitignore'), 'utf8'), /sdlc\/\.state\//);
});

test('init: is idempotent and never clobbers user-edited files', (t) => {
  const dir = makeTempProject(t);
  runCli(dir, ['init', '--tool', 'claude']);
  const constitutionPath = path.join(dir, 'sdlc/context/constitution.md');
  fs.writeFileSync(constitutionPath, '# Constitution — mine\n- my rule\n');
  const res = runCli(dir, ['init', '--tool', 'claude']);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(fs.readFileSync(constitutionPath, 'utf8'), '# Constitution — mine\n- my rule\n');
});

test('init: rejects unknown tools', (t) => {
  const dir = makeTempProject(t);
  const res = runCli(dir, ['init', '--tool', 'notepad']);
  assert.equal(res.status, 1);
  assert.match(res.stderr, /unknown tool/);
});

// contract rows 14–15 — the version a bug report has to carry must be readable
test('version: prints the package version and exits 0', (t) => {
  const dir = makeTempProject(t);
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
  const res = runCli(dir, ['version']);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), pkg.version);
});

test('version: --version is the same string, not the help text', (t) => {
  const dir = makeTempProject(t);
  const res = runCli(dir, ['--version']);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.stdout.trim(), runCli(dir, ['version']).stdout.trim());
  assert.doesNotMatch(res.stdout, /usage:/);
});

test('a command removed in 1.0.0 fails and names the version that still has it', (t) => {
  const dir = makeTempProject(t);
  for (const cmd of ['status', 'observe', 'archive', 'artifact', 'overlap', 'skills']) {
    const res = runCli(dir, [cmd]);
    assert.equal(res.status, 1, cmd);
    assert.match(res.stderr, new RegExp(`"${cmd}" was removed in 1\\.0\\.0.*@0\\.33\\.1 ${cmd}`));
  }
});
