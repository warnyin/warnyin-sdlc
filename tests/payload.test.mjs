import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempProject, runCli, PKG_ROOT } from './helpers.mjs';
import { CAPS } from '../lib/caps.mjs';

const COMMANDS = ['feedback', 'init', 'new', 'rea', 'steer', 'update'];
const AGENTS = ['sdlc-reviewer'];
const HOOKS = ['_shared.mjs', '_update-notice.mjs', 'check-update.mjs', 'gate.mjs', 'guard-writes.mjs',
  'inject-context.mjs', 'validate-artifact.mjs'];
const names = (dir, ext) => fs.readdirSync(dir).filter((f) => f.endsWith(ext)).sort();

test('init installs the full claude adapter: commands, agent, playbook, hooks', (t) => {
  const dir = makeTempProject(t);
  const res = runCli(dir, ['init', '--tool', 'claude']);
  assert.equal(res.status, 0, res.stderr);

  assert.deepEqual(names(path.join(dir, '.claude/commands/sdlc'), '.md'), COMMANDS.map((c) => `${c}.md`));
  assert.deepEqual(names(path.join(dir, '.claude/agents'), '.md'), AGENTS.map((a) => `${a}.md`));
  assert.deepEqual(names(path.join(dir, 'sdlc/.hooks'), '.mjs'), HOOKS);
  assert.ok(!fs.existsSync(path.join(dir, '.claude/skills')), 'no skills are shipped');
  assert.ok(fs.existsSync(path.join(dir, 'sdlc/.hooks/lib/validate.mjs')), 'hook lib mirror');
});

test('every command stub points at a playbook file that exists in the payload', () => {
  const cmdDir = path.join(PKG_ROOT, 'payload/adapters/claude/commands/sdlc');
  for (const f of fs.readdirSync(cmdDir)) {
    const text = fs.readFileSync(path.join(cmdDir, f), 'utf8');
    const m = text.match(/sdlc\/\.playbook\/([a-z-]+\.md)/);
    assert.ok(m, `${f}: no playbook reference`);
    assert.ok(fs.existsSync(path.join(PKG_ROOT, 'payload/playbook', m[1])),
      `${f} references missing playbook ${m[1]}`);
  }
});

test('every playbook stage named in README exists, and command stubs stay thin (CAPS.commandStub)', () => {
  const playbookDir = path.join(PKG_ROOT, 'payload/playbook');
  const readme = fs.readFileSync(path.join(playbookDir, 'README.md'), 'utf8');
  for (const m of readme.matchAll(/\/sdlc:([a-z]+)/g)) {
    assert.ok(fs.existsSync(path.join(playbookDir, `${m[1]}.md`)), `playbook ${m[1]}.md missing`);
  }
  const cmdDir = path.join(PKG_ROOT, 'payload/adapters/claude/commands/sdlc');
  for (const f of fs.readdirSync(cmdDir)) {
    const body = fs.readFileSync(path.join(cmdDir, f), 'utf8').split('---').slice(2).join('---');
    const lines = body.split('\n').filter((l) => l.trim()).length;
    assert.ok(lines <= CAPS.commandStub, `${f}: command body has ${lines} lines (thin-adapter rule: ≤${CAPS.commandStub})`);
  }
});

test('agents declare model + tools frontmatter; reviewers are read-only', () => {
  const agentsDir = path.join(PKG_ROOT, 'payload/adapters/claude/agents');
  for (const f of fs.readdirSync(agentsDir)) {
    const text = fs.readFileSync(path.join(agentsDir, f), 'utf8');
    assert.match(text, /^model: (haiku|sonnet)$/m, `${f}: model`);
    assert.match(text, /^tools: /m, `${f}: tools`);
    assert.ok(!/tools: .*(Write|Edit|Bash)/.test(text), `${f} must be read-only`);
  }
});
