// Contract rows 17-22 for late-archive-guards: sdlc/changes/late-archive-guards/contract/tests.md.
// Payload prose is pinned as exact sentences through tests/rule-pins.mjs: whitespace collapsed,
// inside a non-empty anchor, bounded on both sides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PKG_ROOT } from './helpers.mjs';
import { oneLine, payload, nonEmpty, step, assertRule } from './rule-pins.mjs';

// Exact sentences from contract/tests.md.
const P1 = "`files=<n>` is the number of paths in the change's diff handed to the panel; when `git diff HEAD <tree>` is empty because the change's code is already committed, the panel gets the diff of the change's own commits instead, and `files` counts those paths.";
const S1 = "A review note with `files=0` or without `files` is not review evidence, `closed=human` included, and the digest SHALL say no panel saw the change's code.";
const S2 = "Before archive, read each Delta against the living spec it merges into and the current code; a part a later change replaced or the owner removed is corrected in change.md, with a line `Superseded at ship (<YYYY-MM-DD>): <requirement> — <what changed and why>` under `## Assumptions`, and the digest names each such line.";
const S3 = "When archive warns that no contract preceded the build, the digest SHALL carry a line naming the gap, and a contract/tests.md written at ship starts with a line saying it was written at ship, after the build.";

// Command lines of review.md step 4, with files=<n> before base=<tree>.
const R5_PANEL = '`node sdlc/.hooks/journal.mjs note review blockers=<n> mode=<panel|solo> files=<n> base=<tree>`.';
const R5_CLOSED = '`node sdlc/.hooks/journal.mjs note review blockers=0 mode=solo closed=human files=<n> base=<tree>`.';

// The sentence occurs exactly once in the collapsed anchor.
function pinOnce(anchor, sentence, where) {
  const text = oneLine(nonEmpty(anchor, where));
  const want = oneLine(sentence);
  const first = text.indexOf(want);
  assert.notEqual(first, -1, `${where} must state verbatim: "${sentence}"`);
  assert.equal(text.lastIndexOf(want), first, `${where} states "${sentence}" more than once`);
}

// Exactly once, and bounded where it stands.
function pin(anchor, sentence, where) {
  pinOnce(anchor, sentence, where);
  assertRule(anchor, sentence, where);
}

// Every file under payload/, of any kind, as absolute paths.
function filesUnder(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) filesUnder(p, out);
    else out.push(p);
  }
  return out;
}

// Whitespace-collapsed occurrences of a sentence across all of payload/.
function occurrencesInPayload(sentence) {
  const want = oneLine(sentence);
  const root = path.join(PKG_ROOT, 'payload');
  return filesUnder(root).reduce((n, f) => n + (oneLine(fs.readFileSync(f, 'utf8')).split(want).length - 1), 0);
}

const review = () => payload('playbook/review.md');
const ship = () => payload('playbook/ship.md');

test('row 17: review.md step 4 states P1 once, and review.md states it nowhere else', () => {
  const text = review();
  pin(step(text, 4), P1, 'review.md step 4');
  pinOnce(text, P1, 'review.md');
});

test('row 18: review.md step 4 carries the panel command line with files=<n> before base=<tree>', () => {
  const anchor = nonEmpty(step(review(), 4), 'review.md step 4');
  assert.ok(oneLine(anchor).includes(oneLine(R5_PANEL)), `review.md step 4 must carry the command line: ${R5_PANEL}`);
});

test('row 18: review.md step 4 carries the closed command line with files=<n> before base=<tree>', () => {
  const anchor = nonEmpty(step(review(), 4), 'review.md step 4');
  assert.ok(oneLine(anchor).includes(oneLine(R5_CLOSED)), `review.md step 4 must carry the command line: ${R5_CLOSED}`);
});

test('row 19: ship.md step 4 states S1 once', () => {
  pin(step(ship(), 4), S1, 'ship.md step 4');
});

test('row 20: ship.md has a step 1b. between steps 1 and 2', () => {
  const lines = ship().split(/\r?\n/);
  const at = (prefix) => lines.findIndex((l) => l.startsWith(prefix));
  const one = at('1. ');
  const oneB = at('1b. ');
  const two = at('2. ');
  assert.notEqual(oneB, -1, 'ship.md has no step 1b.');
  assert.ok(one !== -1 && one < oneB && oneB < two, `step 1b. must sit between step 1. (line ${one}) and step 2. (line ${two}); found at line ${oneB}`);
});

test('row 20: ship.md step 1b states S2 once', () => {
  pin(step(ship(), '1b'), S2, 'ship.md step 1b');
});

test('row 21: ship.md step 4 states S3 once', () => {
  pin(step(ship(), 4), S3, 'ship.md step 4');
});

test('row 22: each of P1, S1, S2, S3 occurs exactly once across all of payload/', () => {
  for (const [name, sentence] of [['P1', P1], ['S1', S1], ['S2', S2], ['S3', S3]]) {
    assert.equal(occurrencesInPayload(sentence), 1, `${name} must occur exactly once across payload/`);
  }
});
