// Regression: a hook must exit promptly even when stdin is open but idle; found by dogfood, where
// a playbook-driven hook call hung a scripted shell for 2 minutes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { makeTempProject, runCli } from './helpers.mjs';

test('a hook exits within grace period when stdin stays open', async (t) => {
  const dir = makeTempProject(t);
  runCli(dir, ['init', '--tool', 'claude']);

  const child = spawn(process.execPath, [path.join(dir, 'sdlc/.hooks/guard-writes.mjs')], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  // Deliberately keep child.stdin open — this used to hang forever.
  const code = await new Promise((resolve, reject) => {
    const killer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('hook hung with open stdin')); }, 5000);
    child.on('exit', (c) => { clearTimeout(killer); resolve(c); });
  });
  assert.equal(code, 0);
});
