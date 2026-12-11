// Contract rows 1-8 of sdlc/changes/contract-rereview-round/contract/tests.md: contract.md step 4
// gives a blocker-raising contract one more attack round before build, and step 5's `contract`
// note carries `round=` and `blockers=`. Row 5 (C5) is already pinned by
// tests/scoped-test-commands.test.mjs; it is re-pinned here only as step 5's tail, unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PKG_ROOT, makeTempProject, runCli } from './helpers.mjs';
import { oneLine, payload, nonEmpty, step, assertSentence, assertAbsent } from './rule-pins.mjs';

// Exact sentences from contract/tests.md (top of file).
const S4 = "When an attack round raised a blocker, the fixed contract gets one more attack round by `sdlc-quality` before build; two rounds max.";
const S4C = "When an attack round raises no blocker, the contract goes on to step 5.";
const S5 = "The note's `round` is the number of attack rounds run before build and `blockers` the number of blockers they raised in total, so a clean first round records `round=1 blockers=0`.";
const N5 = "`node sdlc/.hooks/journal.mjs note contract tests=<n> round=<n> blockers=<n>`";
const H6 = "every row of `contract/tests.md` runs before a fast gate opens; a row added later (e.g. from review) is written red first, then built.";
const C5 = "adding `scope=full reason=no-subset` when step 3 ran the full test command.";

const CONTRACT_REL = ['playbook', 'contract.md'];

// How many times `sentence` occurs in the collapsed text.
const countOf = (text, sentence) => oneLine(nonEmpty(text, 'file text')).split(oneLine(sentence)).length - 1;

// The literal (whitespace collapsed) occurs inside the anchor at least once.
function includesLiteral(anchor, literal, where) {
  const hay = oneLine(nonEmpty(anchor, where));
  assert.ok(hay.includes(oneLine(literal)), `${where} must contain: ${literal}`);
}

test('row 1: contract.md step 4 states S4 verbatim, and S4 occurs exactly once in the file', () => {
  const text = payload(...CONTRACT_REL);
  assertSentence(step(text, 4), S4, 'contract.md step 4');
  assert.equal(countOf(text, S4), 1, 'contract.md must state S4 exactly once in the file');
});

test('row 2: contract.md step 4 contains "Fix findings." and "one round is usually enough" is absent from the file', () => {
  const text = payload(...CONTRACT_REL);
  includesLiteral(step(text, 4), 'Fix findings.', 'contract.md step 4');
  assertAbsent(text, 'one round is usually enough', 'contract.md',
    'the one-round wording contradicts the blocker re-review rule');
});

test('row 3: contract.md step 5 contains N5 verbatim, and N5 occurs exactly once in the file', () => {
  const text = payload(...CONTRACT_REL);
  includesLiteral(step(text, 5), N5, 'contract.md step 5');
  assert.equal(countOf(text, N5), 1, 'contract.md must carry N5 exactly once in the file');
});

test('row 4: contract.md step 5 states S5 verbatim as one sentence', () => {
  assertSentence(step(payload(...CONTRACT_REL), 5), S5, 'contract.md step 5');
});

test('row 5: contract.md step 5 still contains C5 exactly once (pinned in scoped-test-commands too)', () => {
  const anchor = nonEmpty(step(payload(...CONTRACT_REL), 5), 'contract.md step 5');
  const hay = oneLine(anchor);
  const want = oneLine(C5);
  assert.notEqual(hay.indexOf(want), -1, `contract.md step 5 must state verbatim: "${C5}"`);
  assert.equal(hay.lastIndexOf(want), hay.indexOf(want), `contract.md step 5 states "${C5}" more than once`);
});

test('row 6: sdlc/harness.md carries no re-review rule, and its contract-rows rule survives', () => {
  const harness = fs.readFileSync(path.join(PKG_ROOT, 'sdlc', 'harness.md'), 'utf8');
  for (const lit of ['re-review', 'attack round', 'blockers']) {
    assertAbsent(harness, lit, 'sdlc/harness.md', 'the rule lives in the playbook only');
  }
  includesLiteral(harness, H6, 'sdlc/harness.md');
});

test('row 7: init --tool claude installs sdlc/.playbook/contract.md that states S4 and S4C and contains N5', (t) => {
  const dir = makeTempProject(t);
  const res = runCli(dir, ['init', '--tool', 'claude']);
  assert.equal(res.status, 0, res.stderr);
  const installed = fs.readFileSync(path.join(dir, 'sdlc', '.playbook', 'contract.md'), 'utf8');
  assertSentence(installed, S4, 'installed sdlc/.playbook/contract.md');
  assertSentence(installed, S4C, 'installed sdlc/.playbook/contract.md');
  includesLiteral(installed, N5, 'installed sdlc/.playbook/contract.md');
});

test('row 8: contract.md step 4 states S4C verbatim, and S4C occurs exactly once in the file', () => {
  const text = payload(...CONTRACT_REL);
  assertSentence(step(text, 4), S4C, 'contract.md step 4');
  assert.equal(countOf(text, S4C), 1, 'contract.md must state S4C exactly once in the file');
});
