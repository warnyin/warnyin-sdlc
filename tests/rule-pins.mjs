// Shared helper for rule pins: a payload rule is asserted as one EXACT sentence, whitespace
// collapsed, inside a non-empty anchor, bounded on both sides. Not a test file (no `.test.` in the
// name).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PKG_ROOT } from './helpers.mjs';

export const oneLine = (s) => s.replace(/\s+/g, ' ').trim();

const payloadDir = path.join(PKG_ROOT, 'payload');
export const payload = (...rel) => fs.readFileSync(path.join(payloadDir, ...rel), 'utf8');

// Every anchor is asserted non-empty before any rule is looked for in it.
export function nonEmpty(s, what) {
  assert.ok(typeof s === 'string' && s.trim().length > 0, `anchor missing or empty: ${what}`);
  return s;
}

// A numbered step runs from its "N. " line to the next top-level step line — wrapped lines included.
export function step(text, n) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`${n}. `));
  if (start === -1) return '';
  const rel = lines.slice(start + 1).findIndex((l) => /^\d+[a-z]?\.\s/.test(l));
  return lines.slice(start, rel === -1 ? undefined : start + 1 + rel).join('\n');
}

// A list marker counts as a start only where it opens its line; it is marked before whitespace is
// collapsed. A colon, semicolon or mid-line dash is not a start: "Never: <rule>", "Never; <rule>"
// and "Never - <rule>" would invert it.
const LIST_MARK = '\u0001';
const SENTENCE_BEFORE = new Set(['.', '!', '?', LIST_MARK]);
const collapse = (anchor) => oneLine(anchor.replace(/^[ \t]*[-*][ \t]+/gm, `${LIST_MARK} `));
const FULL_SENTENCE = /^[A-Z][\s\S]*[.!?]$/;

// One occurrence of `want` (already collapsed) at index i is bounded when the nearest non-space
// char before it is absent or one of SENTENCE_BEFORE, and after it comes the anchor end or whitespace.
function isBounded(text, want, i) {
  const end = i + want.length;
  let j = i - 1;
  while (j >= 0 && /\s/.test(text[j])) j -= 1;
  if (j >= 0 && !SENTENCE_BEFORE.has(text[j])) return false;
  return end === text.length || /\s/.test(text[end]);
}

// The sentence must appear verbatim (whitespace collapsed) in the anchor, bounded on both sides.
// Passes when at least one occurrence is bounded.
export function assertSentence(anchor, sentence, where) {
  const text = collapse(nonEmpty(anchor, where));
  const want = oneLine(sentence);
  assert.ok(FULL_SENTENCE.test(want),
    `a pin must be a full sentence (capital first letter, final . ! or ?), got: "${sentence}"`);
  let found = false;
  for (let i = text.indexOf(want); i !== -1; i = text.indexOf(want, i + 1)) {
    found = true;
    if (isBounded(text, want, i)) return;
  }
  assert.fail(found
    ? `${where} carries "${sentence}" only unbounded (negated, qualified or spliced); it must state it as one exact sentence`
    : `${where} must state verbatim: "${sentence}"`);
}

// A clause lives inside a sentence, so it may also start after a colon or semicolon; a letter or
// word before it ("not <clause>") still breaks the pin. Its end is not checked.
const CLAUSE_BEFORE = new Set([...SENTENCE_BEFORE, ';', ':']);

function clauseStarts(text, i) {
  let j = i - 1;
  while (j >= 0 && /\s/.test(text[j])) j -= 1;
  return j < 0 || CLAUSE_BEFORE.has(text[j]);
}

// A pinned rule: a full sentence is matched bounded on both sides (assertSentence); a clause that
// is not a full sentence is matched verbatim and bounded at its start.
export function assertRule(anchor, rule, where) {
  const want = oneLine(rule);
  if (FULL_SENTENCE.test(want)) return assertSentence(anchor, rule, where);
  const text = collapse(nonEmpty(anchor, where));
  let found = false;
  for (let i = text.indexOf(want); i !== -1; i = text.indexOf(want, i + 1)) {
    found = true;
    if (clauseStarts(text, i)) return;
  }
  assert.fail(found
    ? `${where} carries "${rule}" only after a word that can change its meaning; it must start a clause`
    : `${where} must state verbatim: "${rule}"`);
}
