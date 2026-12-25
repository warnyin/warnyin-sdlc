import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeTempProject, runCli } from './helpers.mjs';

function initProject(t) {
  const dir = makeTempProject(t);
  runCli(dir, ['init', '--tool', 'claude']);
  return dir;
}

function runHook(projectRoot, script, stdinObj, extraArgs = []) {
  // NO_UPDATE_NOTIFIER: SessionStart would otherwise ask the real npm registry (update-notice).
  const env = { ...process.env, CLAUDE_CODE_SESSION_ID: undefined, NO_UPDATE_NOTIFIER: '1' };
  const res = spawnSync(process.execPath, [path.join(projectRoot, 'sdlc/.hooks', script), ...extraArgs], {
    cwd: projectRoot,
    input: stdinObj == null ? '' : JSON.stringify(stdinObj),
    encoding: 'utf8',
    env,
  });
  if (res.error) throw res.error;
  return res;
}

const editInput = (projectRoot, rel) => ({
  hook_event_name: 'PreToolUse',
  tool_name: 'Edit',
  tool_input: { file_path: path.join(projectRoot, rel) },
  session_id: 'sess-1',
});

// ---------- guard-writes ----------

test('guard-writes: specs are plain files a pull request may edit; .state is machine-owned', (t) => {
  const dir = initProject(t);
  let res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'sdlc/specs/auth/spec.md'));
  assert.equal(res.status, 0);
  assert.equal(res.stdout.trim(), '');
  res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'sdlc/.state/phase.json'));
  assert.match(res.stdout, /machine-owned/);
});

test('guard-writes: constitution locked without steer gate, open after open-steer', (t) => {
  const dir = initProject(t);
  let res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'sdlc/context/constitution.md'));
  assert.match(res.stdout, /\/sdlc:steer/);
  runHook(dir, 'gate.mjs', null, ['open-steer']);
  res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'sdlc/context/constitution.md'));
  assert.equal(res.stdout.trim(), '');

  const phasePath = path.join(dir, 'sdlc/.state/phase.json');
  const phase = JSON.parse(fs.readFileSync(phasePath, 'utf8'));
  fs.writeFileSync(phasePath, JSON.stringify({ ...phase, expires: new Date(Date.now() - 1000).toISOString() }));
  res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'sdlc/context/constitution.md'));
  assert.match(res.stdout, /"permissionDecision":"deny"/, 'an expired gate locks again');

  runHook(dir, 'gate.mjs', null, ['open-steer']);
  runHook(dir, 'gate.mjs', null, ['close']);
  res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'sdlc/context/constitution.md'));
  assert.match(res.stdout, /"permissionDecision":"deny"/, 'close locks it');
  assert.equal(runHook(dir, 'gate.mjs', null, ['open-ship']).status, 2, 'no other gate exists');
});

test('guard-writes: ignores files outside sdlc/', (t) => {
  const dir = initProject(t);
  const res = runHook(dir, 'guard-writes.mjs', editInput(dir, 'src/app.js'));
  assert.equal(res.stdout.trim(), '');
});

// ---------- inject-context ----------

test('inject-context: emits constitution + always-steering, not paths steering', (t) => {
  const dir = initProject(t);
  fs.writeFileSync(path.join(dir, 'sdlc/context/constitution.md'), '# Constitution — demo\n- rule one\n');
  fs.writeFileSync(path.join(dir, 'sdlc/context/steering/db.md'),
    '---\nname: db\ninclusion: always\n---\n# Steering: db\n- use migrations\n');
  fs.writeFileSync(path.join(dir, 'sdlc/context/steering/api.md'),
    '---\nname: api\ninclusion: paths\npathMatch: ["src/api/**"]\n---\n# Steering: api\n- rest rules\n');

  const res = runHook(dir, 'inject-context.mjs', { hook_event_name: 'SessionStart' });
  assert.match(res.stdout, /Constitution — demo/);
  assert.match(res.stdout, /use migrations/);
  assert.ok(!res.stdout.includes('rest rules'), 'paths steering must NOT be injected');
});

test('inject-context: truncates beyond the always-budget with a warning', (t) => {
  const dir = initProject(t);
  const big = '# Constitution\n' + Array.from({ length: 80 }, (_, i) => `- rule ${i}`).join('\n');
  fs.writeFileSync(path.join(dir, 'sdlc/context/constitution.md'), big);
  const res = runHook(dir, 'inject-context.mjs', {});
  const lines = res.stdout.trim().split('\n');
  assert.equal(lines.length, 61); // 60 + warning line
  assert.match(lines.at(-1), /truncated at 60 lines/);
});

// ---------- validate-artifact ----------

test('validate-artifact: sdlc write with violations returns additionalContext', (t) => {
  const dir = initProject(t);
  const filler = Array.from({ length: 45 }, (_, i) => `- filler ${i}`).join('\n');
  fs.writeFileSync(path.join(dir, 'sdlc/context/steering/big.md'), `# Steering\n${filler}\n`);
  const res = runHook(dir, 'validate-artifact.mjs', {
    tool_name: 'Write',
    tool_input: { file_path: path.join(dir, 'sdlc/context/steering/big.md') },
    session_id: 'sess-1',
  });
  const out = JSON.parse(res.stdout);
  assert.match(out.hookSpecificOutput.additionalContext, /46 lines \(cap 40\)/);
});

test('validate-artifact: steering pointer fires once per session', (t) => {
  const dir = initProject(t);
  fs.writeFileSync(path.join(dir, 'sdlc/context/steering/db.md'),
    '---\nname: db\ninclusion: paths\npathMatch: ["src/db/**"]\n---\n# Steering: db\n- x\n');
  const input = {
    tool_name: 'Edit',
    tool_input: { file_path: path.join(dir, 'src/db/users.sql') },
    session_id: 'sess-9',
  };
  let res = runHook(dir, 'validate-artifact.mjs', input);
  assert.match(JSON.parse(res.stdout).hookSpecificOutput.additionalContext, /steering\/db\.md/);
  res = runHook(dir, 'validate-artifact.mjs', input);
  assert.equal(res.stdout.trim(), '', 'second hit in same session is silent');
});
