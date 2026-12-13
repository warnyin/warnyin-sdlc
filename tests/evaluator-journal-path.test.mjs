// Contract rows 1-8 of sdlc/changes/evaluator-journal-path/contract/tests.md (issue #23): verify.md,
// review.md and sdlc-evaluator.md name the change's journal by path and no other journal path, and
// the path they name is where the journal really is (lib/journal.mjs and a real journal.mjs note).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempProject, runCli, runHook, writeChange, STANDARD_BODY } from './helpers.mjs';
import { oneLine, payload, nonEmpty, body, assertSentence } from './rule-pins.mjs';
import { liveJournalPath, legacyJournalPath, globalJournalPath } from '../lib/journal.mjs';

// Exact sentences from contract/tests.md (top of file).
const J = "The change's journal is `sdlc/.state/journal/<id>.ndjson`, plus `sdlc/changes/<id>/journal.ndjson` when that file exists; `sdlc/.state/journal.ndjson` holds only events with no active change and is never read as the change's journal.";
const S1 = "It is handed the rubric + the Delta + `contract/tests.md` + the diff + this round's test output + the change's journal, and returns a score per rubric line.";
const S3 = "Input: `contract/evals.md` (the rubric), the change's Delta, `contract/tests.md`, the diff, this round's test output and the change's journal; score only from those.";
const PICK = "Pick the gate from the change's journal";
const R5 = "Once the change's journal shows a fast pass";

const VERIFY_REL = ['playbook', 'verify.md'];
const EVALUATOR_REL = ['adapters', 'claude', 'agents', 'sdlc-evaluator.md'];
const REVIEW_REL = ['playbook', 'review.md'];

// How many times `sentence` occurs in the collapsed text.
const countOf = (text, sentence) => oneLine(nonEmpty(text, 'file text')).split(oneLine(sentence)).length - 1;
const at = (text, s) => oneLine(text).indexOf(oneLine(s));

test('row 1: verify.md states J once, before the gate is picked from the journal', () => {
  const text = payload(...VERIFY_REL);
  assertSentence(text, J, 'verify.md');
  assert.equal(countOf(text, J), 1, 'verify.md must state J exactly once');
  assert.notEqual(at(text, PICK), -1, `verify.md must still say "${PICK}"`);
  assert.ok(at(text, J) < at(text, PICK), 'J must come before the gate is picked from the journal');
});

test('row 2: sdlc-evaluator.md states J once, after its input list (S3)', () => {
  const text = body(payload(...EVALUATOR_REL), 'sdlc-evaluator.md');
  assertSentence(text, J, 'sdlc-evaluator.md');
  assert.equal(countOf(text, J), 1, 'sdlc-evaluator.md must state J exactly once');
  assert.ok(at(text, S3) !== -1 && at(text, S3) < at(text, J), 'J must come after S3');
});

test('row 3: S1 and S3 are unchanged, each a bounded sentence stated exactly once', () => {
  const verify = payload(...VERIFY_REL);
  const evaluator = body(payload(...EVALUATOR_REL), 'sdlc-evaluator.md');
  assertSentence(verify, S1, 'verify.md');
  assertSentence(evaluator, S3, 'sdlc-evaluator.md');
  assert.equal(countOf(verify, S1), 1, 'verify.md must state S1 exactly once');
  assert.equal(countOf(evaluator, S3), 1, 'sdlc-evaluator.md must state S3 exactly once');
});

test('row 4: the paths J names are the ones lib/journal.mjs uses', () => {
  const root = path.join('proj', 'sdlc');
  const rel = (p) => path.relative(root, p).split(path.sep).join('/');
  const live = rel(liveJournalPath(root, 'x'));
  const legacy = rel(legacyJournalPath(root, 'x'));
  const global = rel(globalJournalPath(root));
  assert.equal(live, '.state/journal/x.ndjson');
  assert.equal(legacy, 'changes/x/journal.ndjson');
  assert.equal(global, '.state/journal.ndjson');
  for (const p of [live, legacy, global]) {
    const named = `\`sdlc/${p.replace('/x/', '/<id>/').replace('/x.', '/<id>.')}\``;
    assert.ok(J.includes(named), `J must name ${named}`);
  }
});

test('row 5: a note on an open change lands in sdlc/.state/journal/<id>.ndjson, not the global journal', (t) => {
  const dir = makeTempProject(t);
  assert.equal(runCli(dir, ['init', '--tool', 'claude']).status, 0);
  writeChange(dir, 'demo', { body: STANDARD_BODY });
  assert.equal(runHook(dir, 'journal.mjs', { args: ['set-active', 'demo'] }).status, 0);
  assert.equal(runHook(dir, 'journal.mjs', { args: ['note', 'verify', 'result=pass'] }).status, 0);
  const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
  const live = read(path.join(dir, 'sdlc/.state/journal/demo.ndjson'));
  assert.match(live, /"event":"verify"/, 'the verify note must be in the change journal');
  const global = read(path.join(dir, 'sdlc/.state/journal.ndjson'));
  assert.doesNotMatch(global, /"event":"verify"/, 'the global journal must hold no verify note');
});

test('row 6: init installs J in verify.md, review.md and sdlc-evaluator.md', (t) => {
  const dir = makeTempProject(t);
  assert.equal(runCli(dir, ['init', '--tool', 'claude']).status, 0);
  assertSentence(fs.readFileSync(path.join(dir, 'sdlc/.playbook/verify.md'), 'utf8'), J, 'installed verify.md');
  assertSentence(fs.readFileSync(path.join(dir, 'sdlc/.playbook/review.md'), 'utf8'), J, 'installed review.md');
  assertSentence(fs.readFileSync(path.join(dir, '.claude/agents/sdlc-evaluator.md'), 'utf8'), J, 'installed sdlc-evaluator.md');
});

test('row 7: review.md states J once, before it decides the panel from the journal (R5)', () => {
  const text = payload(...REVIEW_REL);
  assertSentence(text, J, 'review.md');
  assert.equal(countOf(text, J), 1, 'review.md must state J exactly once');
  assert.notEqual(at(text, R5), -1, `review.md must still say "${R5}"`);
  assert.ok(at(text, J) < at(text, R5), 'J must come before review decides from the journal');
});

test('row 8: outside J, none of the three files names a journal path (.ndjson or .state/journal)', () => {
  for (const rel of [VERIFY_REL, REVIEW_REL, EVALUATOR_REL]) {
    const text = oneLine(payload(...rel));
    const rest = text.split(oneLine(J)).join(' ');
    assert.equal(text.split(oneLine(J)).length - 1, 1, `${rel.join('/')} must state J exactly once`);
    assert.ok(!rest.includes('.ndjson'), `${rel.join('/')} names a journal path outside J`);
    assert.ok(!rest.includes('.state/journal'), `${rel.join('/')} names the journal folder outside J`);
  }
});
