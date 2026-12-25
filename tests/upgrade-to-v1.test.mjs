// `update` from a 0.x install: what a release shipped goes, what the user wrote stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeTempProject, runCli } from './helpers.mjs';
import { PRUNE_BLAST_CAP } from '../lib/manifest.mjs';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const OLD = '# shipped by 0.33.1\n';
const OLD_BLOCK = '<!-- sdlc:start -->\nold rules: run /sdlc:new\n<!-- sdlc:end -->\n';

function oldProject(t) {
  const dir = makeTempProject(t);
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  const read = (rel) => fs.readFileSync(path.join(dir, rel), 'utf8');
  assert.equal(runCli(dir, ['init', '--tool', 'claude,agents-md,gemini']).status, 0);

  const stale = [
    '.claude/commands/sdlc/ship.md', '.claude/agents/sdlc-builder.md', '.claude/skills/contract-writing/SKILL.md',
    'sdlc/.hooks/journal.mjs', 'sdlc/.hooks/lib/delta.mjs',
    ...Array.from({ length: PRUNE_BLAST_CAP }, (_, i) => `sdlc/.playbook/old-${i}.md`),
  ];
  for (const rel of stale) write(rel, OLD);
  const edited = '.claude/agents/sdlc-quality.md';
  write(edited, `${OLD}my line\n`);
  fs.appendFileSync(path.join(dir, 'sdlc/.state/manifest'), [...stale, edited].map((p) => `${sha(OLD)}  ${p}\n`).join(''));

  const ledger = path.join(makeTempProject(t), 'ledger.json');
  fs.writeFileSync(ledger, JSON.stringify({ versions: ['0.33.1'], paths: {
    ...Object.fromEntries([...stale, edited].map((p) => [p, [sha(OLD)]])),
    'AGENTS.md': [sha(OLD_BLOCK)], 'GEMINI.md': [sha(OLD_BLOCK)],
  } }));
  const update = () => runCli(dir, ['update'], { env: { WARNYIN_SDLC_SHIPPED_HASHES: ledger, NO_UPDATE_NOTIFIER: '1' } });
  return { dir, write, read, stale, edited, update };
}

for (const manifest of ['with', 'without']) {
  test(`upgrade ${manifest} a manifest: every old file goes without --force, the user's stay`, (t) => {
    const { dir, write, read, stale, edited, update } = oldProject(t);
    if (manifest === 'without') fs.rmSync(path.join(dir, 'sdlc/.state'), { recursive: true });
    const mine = {
      'sdlc/specs/auth/spec.md': '# Spec: auth\n', 'sdlc/changes/add-2fa/change.md': '# Change\n',
      'sdlc/changes/archive/2026-01-01-x/change.md': '# Change\n', 'sdlc/evals/a/rubric.md': '# R\n',
      'sdlc/context/constitution.md': '# Constitution\n- specs change only in /sdlc:ship\n',
      '.claude/commands/mine.md': 'mine\n', '.claude/skills/mine/SKILL.md': 'mine\n',
    };
    for (const [rel, text] of Object.entries(mine)) write(rel, text);

    const res = update();
    assert.equal(res.status, 0, res.stderr);
    assert.deepEqual(stale.filter((p) => fs.existsSync(path.join(dir, p))), []);
    assert.ok(!fs.existsSync(path.join(dir, '.claude/skills/contract-writing')), 'its emptied folder goes too');
    assert.match(res.stdout, new RegExp(`pruned: ${stale.length}\\b`));
    for (const [rel, text] of Object.entries(mine)) assert.equal(read(rel), text, rel);
    assert.equal(read(edited), `${OLD}my line\n`);
    assert.ok(res.stderr.includes(`prune kept (modified): ${edited}`), res.stderr);
    assert.match(res.stderr, /context\/constitution\.md\] line 2 names "\/sdlc:ship"/);
    assert.match(res.stderr, /1 open change\(s\) in sdlc\/changes\/ \(add-2fa\)/);
  });
}

test('upgrade: our unedited block is replaced in place, an edited one is kept and named', (t) => {
  const { write, read, update } = oldProject(t);
  const crlf = (s) => s.replace(/\n/g, '\r\n');
  write('AGENTS.md', crlf(`# mine\n\n${OLD_BLOCK}\nafter\n`));
  const editedBlock = `# mine\n${OLD_BLOCK.replace('old rules', 'my own rules')}`;
  write('GEMINI.md', editedBlock);

  const res = update();
  assert.equal(res.status, 0, res.stderr);
  const agents = read('AGENTS.md');
  assert.ok(agents.startsWith('# mine\r\n\r\n<!-- sdlc:start -->') && agents.endsWith('<!-- sdlc:end -->\r\n\r\nafter\r\n'), agents);
  assert.ok(agents.includes('pr.md') && !agents.includes('/sdlc:new'), 'the new rules are in');
  assert.equal(agents.replace(/\r\n/g, '').includes('\n'), false, 'still all CRLF');
  assert.equal(read('GEMINI.md'), editedBlock);
  assert.match(res.stderr, /kept \(edited sdlc block, still the old rules\): GEMINI\.md/);
  assert.ok(!/edited sdlc block.*AGENTS\.md/.test(res.stderr));

  assert.equal(update().status, 0);
  assert.equal(read('AGENTS.md'), agents, 'a second update changes nothing');
});
