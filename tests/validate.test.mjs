import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempProject, runCli } from './helpers.mjs';
import { validateContext } from '../scripts/validate.mjs';

function initProject(t) {
  const dir = makeTempProject(t);
  runCli(dir, ['init', '--tool', 'claude']);
  return dir;
}

test('validate CLI: clean project exits 0', (t) => {
  const dir = initProject(t);
  const res = runCli(dir, ['validate']);
  assert.equal(res.status, 0, res.stdout + res.stderr);
});

test('context: constitution over cap and always-budget breach are errors', (t) => {
  const dir = initProject(t);
  const sdlcRoot = path.join(dir, 'sdlc');
  const big = '# Constitution\n' + Array.from({ length: 35 }, (_, i) => `- rule ${i}`).join('\n');
  fs.writeFileSync(path.join(sdlcRoot, 'context/constitution.md'), big);
  let issues = validateContext(sdlcRoot);
  assert.ok(issues.some((i) => /constitution\.md is 36 lines \(cap 30\)/.test(i.msg)), JSON.stringify(issues));

  const steering = `---\nname: db\ninclusion: always\n---\n# Steering: db\n` +
    Array.from({ length: 30 }, (_, i) => `- convention ${i}`).join('\n');
  fs.writeFileSync(path.join(sdlcRoot, 'context/steering/db.md'), steering);
  issues = validateContext(sdlcRoot);
  assert.ok(issues.some((i) => /always-loaded budget/.test(i.msg)), JSON.stringify(issues));
});

test('context: steering with inclusion paths but no pathMatch is an error', (t) => {
  const dir = initProject(t);
  const sdlcRoot = path.join(dir, 'sdlc');
  fs.writeFileSync(path.join(sdlcRoot, 'context/steering/api.md'),
    '---\nname: api\ninclusion: paths\n---\n# Steering: api\n- x\n');
  const issues = validateContext(sdlcRoot);
  assert.ok(issues.some((i) => /requires pathMatch/.test(i.msg)));
});

test('rules that name a removed command are warned about with file and line; --strict fails on them', (t) => {
  const dir = initProject(t);
  fs.writeFileSync(path.join(dir, 'sdlc/context/constitution.md'), [
    '# Constitution', '- edit specs only in `/sdlc:ship`', '- Changes flow: new → [design] → contract', '- `/sdlc:new` and `/sdlc:steer` stay', '',
  ].join('\n'));
  fs.writeFileSync(path.join(dir, 'sdlc/harness.md'), '# Harness\n- run `journal.mjs note x`\n- npx @warnyin/sdlc archive x\n');
  const issues = validateContext(path.join(dir, 'sdlc'));
  assert.deepEqual(issues.map((i) => `${i.level} ${i.where} ${i.msg.match(/^line \d+/)}`), [
    'warn context/constitution.md line 2', 'warn context/constitution.md line 3', 'warn harness.md line 2', 'warn harness.md line 3',
  ]);
  assert.equal(runCli(dir, ['validate']).status, 0);
  assert.equal(runCli(dir, ['validate', '--strict']).status, 1);
});

test('the templates we ship name nothing that was removed', (t) => {
  const dir = initProject(t);
  assert.deepEqual(validateContext(path.join(dir, 'sdlc')), []);
});
