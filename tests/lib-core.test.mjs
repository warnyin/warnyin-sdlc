import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrontmatter } from '../lib/frontmatter.mjs';
import { countEffectiveLines } from '../lib/caps.mjs';
import { escapeEntry, isSafeSegment } from '../lib/text.mjs';
import { computeStale, PRUNE_BLAST_CAP } from '../lib/manifest.mjs';

// ---------- frontmatter ----------

test('parseFrontmatter: strings, numbers, booleans, inline arrays', () => {
  const { data, body } = parseFrontmatter([
    '---',
    'id: add-2fa',
    'tier: standard',
    'auto: true',
    'retries: 3',
    'pathMatch: ["src/db/**", "migrations/**"]',
    '---',
    'body line',
  ].join('\n'));
  assert.equal(data.id, 'add-2fa');
  assert.equal(data.tier, 'standard');
  assert.equal(data.auto, true);
  assert.equal(data.retries, 3);
  assert.deepEqual(data.pathMatch, ['src/db/**', 'migrations/**']);
  assert.equal(body, 'body line');
});

test('parseFrontmatter: dash lists and no-frontmatter passthrough', () => {
  const { data } = parseFrontmatter('---\ntools:\n  - a\n  - b\n---\n');
  assert.deepEqual(data.tools, ['a', 'b']);

  const plain = parseFrontmatter('# Just markdown\n');
  assert.deepEqual(plain.data, {});
  assert.equal(plain.body, '# Just markdown\n');
});

test('parseFrontmatter: unterminated fence is treated as body', () => {
  const { data, body } = parseFrontmatter('---\nid: x\nno closing fence');
  assert.deepEqual(data, {});
  assert.match(body, /no closing fence/);
});

// ---------- caps ----------

test('countEffectiveLines: skips frontmatter, blanks, and single-line comments', () => {
  const text = [
    '---',
    'id: x',
    '---',
    '# Title',
    '',
    '<!-- cap:40 · annotation -->',
    'real line',
    '  ',
    'another real line',
  ].join('\n');
  assert.equal(countEffectiveLines(text), 3); // Title + 2 real lines
});

// ---------- text ----------

test('escapeEntry: control and bidi characters become visible, and length is capped', () => {
  assert.equal(escapeEntry('a\u001b[2Kb\u202ec'), 'a\\u{1b}[2Kb\\u{202e}c');
  assert.equal(escapeEntry('x'.repeat(5), 3), 'xxx…');
});

test('isSafeSegment: one plain path segment, nothing else', () => {
  for (const ok of ['sess-1', '0b1c.2']) assert.equal(isSafeSegment(ok), true, ok);
  for (const bad of ['', '.', '..', 'a/b', 'a\\b', 'a:b', 'a.', 'a ', 'con', 'NUL.txt', 'a\0b', 'x'.repeat(101), null, 7]) {
    assert.equal(isSafeSegment(bad), false, String(bad));
  }
});

// ---------- prune candidates ----------

test('computeStale: only files no release accounts for count toward the blast cap', () => {
  const h = 'a'.repeat(64);
  const many = Array.from({ length: PRUNE_BLAST_CAP + 1 }, (_, i) => `sdlc/.playbook/old-${i}.md`);
  const manifest = new Map(many.map((p) => [p, h]));
  assert.equal(computeStale(manifest, new Set()).overCap, true, 'a manifest alone is untrusted');
  const shipped = new Map(many.map((p) => [p, new Set([h])]));
  const proven = computeStale(manifest, new Set(), shipped);
  assert.equal(proven.overCap, false);
  assert.equal(proven.stale.length, many.length);
  const wrong = new Map(many.map((p) => [p, new Set(['b'.repeat(64)])]));
  assert.equal(computeStale(manifest, new Set(), wrong).overCap, true, 'a path is not proof, a hash is');
  const seeds = new Map([['sdlc/specs/a/spec.md', new Set([h])], ['AGENTS.md', new Set([h])]]);
  assert.deepEqual(computeStale(new Map(), new Set(), seeds).stale, [], 'the ledger cannot widen the scope');
});
