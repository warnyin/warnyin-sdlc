// Contract rows 1-16 for late-archive-guards: sdlc/changes/late-archive-guards/contract/tests.md.
// Every row runs the real `archive` CLI in a mkdtemp project. The live journal is
// sdlc/.state/journal/<id>.ndjson, the legacy one is sdlc/changes/<id>/journal.ndjson.
// "warns X" = one stderr line names the change id and X; "silent" = no guard line for that id.
// Every silent assertion is judged next to a control change in the same project that must
// warn first, so a guard that is missing cannot pass as quiet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempProject, runCli, writeChange, writeContractTests, STANDARD_BODY } from './helpers.mjs';

const NO_FILES = 'does not say what the panel saw';
const NO_PANEL = 'no review panel saw';
const LATE = 'contract came after the build';
const NONE = 'no contract was recorded before the build';
const GUARDS = [NO_FILES, NO_PANEL, LATE, NONE];
const ANY_LATE = 'late-archive warning(s)';
const COUNT = (n) => `⚠ ${n} late-archive warning(s) above — name each in the digest`;

// A second capability, so a control change archived first does not collide with the target's spec.
const CONTROL_BODY = STANDARD_BODY.replace(/auth/g, 'billing').replace(/Two-factor login/g, 'Card login');

// A Delta whose MODIFIED target is not in any existing spec: phase 1 refuses the whole ship.
const MISSING_TARGET_BODY = `# Change: Trim 2FA

## Why
Follow-up.

## Delta: auth

### MODIFIED Requirement: Nope
The system SHALL do nothing.

#### Scenario: none
- WHEN nothing happens
- THEN nothing happens

## Tasks
- [ ] T1 adjust [tier:balanced]
`;

// A Superseded line lives under ## Assumptions, outside the Delta, so it must never merge.
const SUPERSEDED_BODY = STANDARD_BODY.replace(
  '## Delta: auth',
  '## Assumptions\n- Superseded at ship (2026-08-10): Two-factor login — replaced by a later change\n\n## Delta: auth',
);

const at = (hm) => `2026-08-10T${hm}:00Z`;
const ev = (hm, event, fields = {}) => ({ ts: at(hm), event, ...fields });
const review = (hm, fields) => ev(hm, 'review', fields);

function initProject(t) {
  const dir = makeTempProject(t);
  const res = runCli(dir, ['init', '--tool', 'claude']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  return dir;
}

function writeStream(file, events) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, events.map((e) => JSON.stringify(e) + '\n').join(''));
}

// Stages a verified change. `events` go to the live stream, `opts.legacyEvents` to the legacy one.
function stage(dir, id, events, opts = {}) {
  const { tier = 'standard', body = STANDARD_BODY, legacyEvents = [], evals = false, noTier = false } = opts;
  const changeDir = writeChange(dir, id, { tier, status: 'verified', body });
  writeContractTests(changeDir);
  if (noTier) {
    const file = path.join(changeDir, 'change.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^tier: .*\n/m, ''));
  }
  if (evals) fs.writeFileSync(path.join(changeDir, 'contract', 'evals.md'), '# Evals\n\n- none\n');
  if (events.length) writeStream(path.join(dir, 'sdlc', '.state', 'journal', `${id}.ndjson`), events);
  if (legacyEvents.length) writeStream(path.join(changeDir, 'journal.ndjson'), legacyEvents);
  return changeDir;
}

function guardLinesFor(text, id) {
  return text.split('\n').filter((l) => GUARDS.some((g) => l.includes(g)) && l.includes(id));
}

function expectWarns(res, id, phrase) {
  const hit = res.stderr.split('\n').some((l) => l.includes(phrase) && l.includes(id));
  assert.ok(hit, `archive ${id} must warn on stderr with "${phrase}" on a line naming ${id}:\n${res.stderr}`);
}

function expectWarnsAny(res, id, phrases) {
  const hit = res.stderr.split('\n').some((l) => l.includes(id) && phrases.some((p) => l.includes(p)));
  assert.ok(hit, `archive ${id} must warn on stderr with one of ${JSON.stringify(phrases)}:\n${res.stderr}`);
}

function expectSilent(res, id) {
  assert.deepEqual(guardLinesFor(res.stderr, id), [], `archive ${id} must not warn:\n${res.stderr}`);
}

function stdoutHasLine(res, line) {
  return res.stdout.split('\n').some((l) => l.trim() === line);
}

function specPath(dir, capability) {
  return path.join(dir, 'sdlc', 'specs', capability, 'spec.md');
}

// Control: a change whose last review note has files=0 must warn in this project. Silence in the
// target is only meaningful when this holds.
const CONTROL_EVENTS = [
  ev('00:10', 'contract'),
  ev('00:20', 'build'),
  review('00:30', { blockers: '0', mode: 'solo', files: '0' }),
];

function controlledProject(t) {
  const dir = initProject(t);
  stage(dir, 'control', CONTROL_EVENTS, { body: CONTROL_BODY });
  const res = runCli(dir, ['archive', 'control']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'control', NO_PANEL);
  return dir;
}

function archiveSilently(dir, id, events, opts) {
  stage(dir, id, events, opts);
  const res = runCli(dir, ['archive', id]);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectSilent(res, id);
  return res;
}

// ---- review guard: rows 1-6 ----

test('row 1: last review files=0 closed=human warns no review panel saw, merges, exits 0, prints COUNT(1)', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', closed: 'human', files: '0' }),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NO_PANEL);
  assert.ok(stdoutHasLine(res, COUNT(1)), `stdout must carry "${COUNT(1)}":\n${res.stdout}`);
  assert.match(fs.readFileSync(specPath(dir, 'auth'), 'utf8'), /Two-factor login/);
});

test('row 2: last review with no files key warns does not say what the panel saw, not no review panel saw, and ships', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo' }),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NO_FILES);
  assert.ok(!res.stderr.split('\n').some((l) => l.includes(NO_PANEL) && l.includes('add-2fa')), res.stderr);
  assert.match(fs.readFileSync(specPath(dir, 'auth'), 'utf8'), /Two-factor login/);
});

test('row 3: last-wins: files=7 alone is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
  ]);
});

test('row 3: last-wins: files=0 then a later files=7 is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '0' }),
    review('00:40', { blockers: '0', mode: 'solo', files: '7' }),
  ]);
});

test('row 3: last-wins: files=7 then a later files=0 warns no review panel saw', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
    review('00:40', { blockers: '0', mode: 'solo', files: '0' }),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NO_PANEL);
});

test('row 3: last-wins: files=7 then a later skipped=no-signal note is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
    review('00:40', { blockers: '0', skipped: 'no-signal' }),
  ]);
});

test('row 3: last-wins: files=7 then a later skipped="" note is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
    review('00:40', { blockers: '0', skipped: '' }),
  ]);
});

// Row 4: `files` as a string. The trimmed value must match ^[1-9][0-9]*$.
const SILENT_STRING_FILES = ['3', ' 3 ', '99999999999999999999'];
const WARN_STRING_FILES = ['0', '-1', '3x', '007', '3.0', '+3', '1e3', '0x3', '٣', ''];

for (const value of SILENT_STRING_FILES) {
  test(`row 4: files=${JSON.stringify(value)} (string) is silent`, (t) => {
    const dir = controlledProject(t);
    archiveSilently(dir, 'add-2fa', [
      ev('00:10', 'contract'),
      ev('00:20', 'build'),
      review('00:30', { blockers: '0', mode: 'solo', files: value }),
    ]);
  });
}

for (const value of WARN_STRING_FILES) {
  test(`row 4: files=${JSON.stringify(value)} (string) warns no review panel saw`, (t) => {
    const dir = initProject(t);
    stage(dir, 'add-2fa', [
      ev('00:10', 'contract'),
      ev('00:20', 'build'),
      review('00:30', { blockers: '0', mode: 'solo', files: value }),
    ]);
    const res = runCli(dir, ['archive', 'add-2fa']);
    assert.equal(res.status, 0, res.stderr + res.stdout);
    expectWarns(res, 'add-2fa', NO_PANEL);
  });
}

// Row 5: `files` as a non-string JSON value. A number is read as its decimal string.
test('row 5: files as the JSON number 7 is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: 7 }),
  ]);
});

const WARN_JSON_FILES = [
  ['null', null],
  ['the array [7]', [7]],
  ['the object {}', {}],
  ['the boolean true', true],
];

for (const [label, value] of WARN_JSON_FILES) {
  test(`row 5: files as ${label} warns no review panel saw`, (t) => {
    const dir = initProject(t);
    stage(dir, 'add-2fa', [
      ev('00:10', 'contract'),
      ev('00:20', 'build'),
      review('00:30', { blockers: '0', mode: 'solo', files: value }),
    ]);
    const res = runCli(dir, ['archive', 'add-2fa']);
    assert.equal(res.status, 0, res.stderr + res.stdout);
    expectWarns(res, 'add-2fa', NO_PANEL);
  });
}

// Row 6: event names are trimmed and case-folded before they are compared.
test('row 6: a review event named " Review " with files=0 warns no review panel saw', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    ev('00:30', ' Review ', { blockers: '0', mode: 'solo', files: '0' }),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NO_PANEL);
});

test('row 6: no review event at all gives no review warning', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [ev('00:10', 'contract'), ev('00:20', 'build')]);
});

test('row 6: only skipped review notes give no review warning', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', skipped: 'no-signal' }),
  ]);
});

// ---- contract guard: rows 7-11 ----

test('row 7: build then contract in ts order, with tests.md present, warns the contract came after the build, and ships', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    review('00:05', { blockers: '0', mode: 'panel', files: '7' }),
    ev('00:10', 'build'),
    ev('00:20', 'contract'),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', LATE);
  assert.match(fs.readFileSync(specPath(dir, 'auth'), 'utf8'), /Two-factor login/);
});

test('row 8: no contract event with a build warns no contract was recorded before the build', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    review('00:05', { blockers: '0', mode: 'panel', files: '7' }),
    ev('00:10', 'build'),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NONE);
});

test('row 8: no contract event and no build at all warns no contract was recorded before the build', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [review('00:05', { blockers: '0', mode: 'panel', files: '7' })]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NONE);
});

// Row 9: order is judged by the parsed ts, not by the file order of the lines.
test('row 9: a contract written first in the file but with a later ts than the build warns', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    review('00:05', { blockers: '0', mode: 'panel', files: '7' }),
    ev('00:30', 'contract'),
    ev('00:20', 'build'),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', LATE);
});

test('row 9: a contract with no ts warns', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    review('00:05', { blockers: '0', mode: 'panel', files: '7' }),
    { event: 'contract' },
    ev('00:20', 'build'),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarnsAny(res, 'add-2fa', [LATE, NONE]);
});

test('row 9: a build with no ts counts as earliest, so a valid contract after it warns', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    review('00:05', { blockers: '0', mode: 'panel', files: '7' }),
    ev('00:10', 'contract'),
    { event: 'build' },
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', LATE);
});

test('row 9: a contract with the same ts as the build warns', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    review('00:05', { blockers: '0', mode: 'panel', files: '7' }),
    ev('00:20', 'contract'),
    ev('00:20', 'build'),
  ]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', LATE);
});

test('row 10: a contract strictly before every build, with a later second build, is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    ev('00:30', 'build'),
  ]);
});

test('row 10: event names " Contract " and "BUILD" fold to the same names and are silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [
    ev('00:10', ' Contract '),
    ev('00:20', 'BUILD'),
  ]);
});

test('row 11: tier vibe with no contract event gives no contract warning', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa', [ev('00:10', 'build')], { tier: 'vibe' });
});

test('row 11: tier deep with evals.md present and no contract event warns no contract was recorded before the build', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [ev('00:10', 'build')], { tier: 'deep', evals: true });
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NONE);
});

// ---- both streams, both guards, and the summary: rows 12-16 ----

test('row 12: a legacy-only stream with review files=0 warns no review panel saw', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [], {
    legacyEvents: [review('00:30', { blockers: '0', mode: 'solo', files: '0' })],
  });
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NO_PANEL);
});

test('row 12: a contract in the legacy stream and a later-ts build in the live stream is silent', (t) => {
  const dir = controlledProject(t);
  archiveSilently(dir, 'add-2fa',
    [ev('00:20', 'build'), review('00:30', { blockers: '0', mode: 'solo', files: '7' })],
    { legacyEvents: [ev('00:10', 'contract')] });
});

test('row 13: a change tripping both guards warns twice and prints COUNT(2)', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [review('00:30', { blockers: '0', mode: 'solo', closed: 'human', files: '0' })]);
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  expectWarns(res, 'add-2fa', NO_PANEL);
  expectWarns(res, 'add-2fa', NONE);
  assert.ok(stdoutHasLine(res, COUNT(2)), `stdout must carry "${COUNT(2)}":\n${res.stdout}`);
});

test('row 13: a change tripping neither guard prints no late-archive warning line on stdout', (t) => {
  const dir = controlledProject(t);
  const res = archiveSilently(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
  ]);
  assert.ok(!res.stdout.split('\n').some((l) => l.includes(ANY_LATE)), `stdout must not carry a late-archive line:\n${res.stdout}`);
});

test('row 14: a journal tripping both guards plus a MODIFIED of a missing requirement refuses before any write', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
  ]);
  assert.equal(runCli(dir, ['archive', 'add-2fa']).status, 0, 'seeding the auth spec must ship');
  const before = fs.readFileSync(specPath(dir, 'auth'));

  stage(dir, 'trim', [review('00:30', { blockers: '0', mode: 'solo', closed: 'human', files: '0' })], {
    body: MISSING_TARGET_BODY,
  });
  const res = runCli(dir, ['archive', 'trim']);
  assert.notEqual(res.status, 0, res.stdout + res.stderr);
  // The guards read the journal in phase 1, before any write, so both warnings are already out when the merge refuses.
  expectWarns(res, 'trim', NO_PANEL);
  expectWarns(res, 'trim', NONE);
  assert.ok(fs.readFileSync(specPath(dir, 'auth')).equals(before), 'the auth spec must be byte-equal after the refusal');
  assert.match(fs.readFileSync(path.join(dir, 'sdlc', 'changes', 'trim', 'change.md'), 'utf8'), /^status: verified$/m);
  assert.ok(!res.stdout.split('\n').some((l) => l.trim().startsWith('archived:')), res.stdout);
});

test('row 15: an archive whose target dir already exists exits non-zero and leaves the specs untouched', (t) => {
  const dir = initProject(t);
  const changeDir = stage(dir, 'add-2fa', [review('00:30', { blockers: '0', mode: 'solo', closed: 'human', files: '0' })]);
  const date = new Date().toISOString().slice(0, 10);
  fs.mkdirSync(path.join(dir, 'sdlc', 'changes', 'archive', `${date}-add-2fa`), { recursive: true });

  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.notEqual(res.status, 0, res.stdout + res.stderr);
  assert.ok(!fs.existsSync(specPath(dir, 'auth')), 'no spec may be merged');
  assert.match(fs.readFileSync(path.join(changeDir, 'change.md'), 'utf8'), /^status: verified$/m);
});

test('row 16: a Superseded at ship line under ## Assumptions does not reach the merged spec', (t) => {
  const dir = initProject(t);
  stage(dir, 'add-2fa', [
    ev('00:10', 'contract'),
    ev('00:20', 'build'),
    review('00:30', { blockers: '0', mode: 'solo', files: '7' }),
  ], { body: SUPERSEDED_BODY });
  const res = runCli(dir, ['archive', 'add-2fa']);
  assert.equal(res.status, 0, res.stderr + res.stdout);
  const spec = fs.readFileSync(specPath(dir, 'auth'), 'utf8');
  assert.match(spec, /Two-factor login/, 'the Delta must still merge');
  assert.ok(!spec.includes('Superseded at ship'), 'the Assumptions line must not merge into the living spec');
});
