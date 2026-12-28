// /sdlc:init step 2b offers the ponytail plugin; the README shows the same settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeTempProject, runCli, PKG_ROOT } from './helpers.mjs';
import { payload, step, assertRule, assertSentence, nonEmpty, oneLine } from './rule-pins.mjs';

const Q = 'Claude Code only: ask whether to download, install and enable ponytail, a third-party plugin that pushes for smaller diffs; it is optional and sdlc works fully without it.';
const LOOK = 'Look at `ponytail@ponytail` in `.claude/settings.json` first:';
const OFF = 'Off there or in `.claude/settings.local.json`: skip the question and run nothing, because installing turns it back on.';
const SRC = 'The `ponytail` marketplace there has another source: skip the question, install nothing and tell the human which source it names.';
const X = 'If the command fails, say that you could not check, and ask.';
const ON = 'On there: run `claude plugin list --json`.';
const K = 'Skip the question when it lists `ponytail@ponytail` with no `projectPath`, or with this project\'s.';
const A = 'Otherwise say that the project enables it but this machine does not have it, and ask.';
const N = 'Offer two options, `yes` and `no`, and read the answer trimmed and case-folded: anything but `yes` writes and installs nothing for ponytail.';
const M = 'On yes, merge these keys into `.claude/settings.json`, keeping every key and value already there:';
const V = 'If one of them already has another value, keep that value and tell the human.';
const P = 'The file is not valid JSON: leave it untouched, skip the question, install nothing and tell the human.';
const C = 'After a yes, step 3 also adds this rule to the constitution:';
const I = 'Then install it from the project root:';
const F = 'If either fails, show its error, give the human both commands to run, and continue.';
const T = 'Tell the human to restart the session once the plugin is installed; a restart alone does not install it.';
const S = 'Without `claude` in the shell, give `/plugin marketplace add DietrichGebert/ponytail`, then `/plugin install ponytail@ponytail`, to type in the session.';
const R = 'Minimal-code guidance SHALL NOT drop a test or a guard.';
const COMMANDS = ['claude plugin marketplace add DietrichGebert/ponytail', 'claude plugin install ponytail@ponytail --scope project'];

const SETTINGS = {
  extraKnownMarketplaces: { ponytail: { source: { source: 'github', repo: 'DietrichGebert/ponytail' } } },
  enabledPlugins: { 'ponytail@ponytail': true },
  env: { PONYTAIL_SUBAGENT_MATCHER: '^(?!sdlc-reviewer$)' },
};

const step2b = () => nonEmpty(step(payload('playbook', 'init.md'), '2b'), 'init.md step 2b');

function readmeSection() {
  const text = fs.readFileSync(path.join(PKG_ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
  return nonEmpty(text.split('### Optional: use it with ponytail\n')[1]?.split(/^## /m)[0], 'README ponytail section');
}

function onlyJsonBlock(text, where) {
  const blocks = [...text.matchAll(/```json\r?\n([\s\S]*?)```/g)];
  assert.equal(blocks.length, 1, `${where} must hold exactly one JSON block`);
  return JSON.parse(blocks[0][1]);
}

const readSettings = (dir) => fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');

test('row 1: init.md step 2b asks, writes and installs only on yes, and keeps existing settings', () => {
  for (const rule of [Q, LOOK, P, OFF, SRC, ON, K, X, A, N, M, V, `${C} \`${R}\``, `${I} \`${COMMANDS[0]}\`, then \`${COMMANDS[1]}\`.`, F, S, T]) {
    assertRule(step2b(), rule, 'init.md step 2b');
  }
});

test('row 2: init.md step 2b carries exactly the three settings', () => {
  assert.deepEqual(onlyJsonBlock(step2b(), 'init.md step 2b'), SETTINGS);
});

test('row 3: the matcher reaches builders but never our reviewer', () => {
  // `i` because ponytail compiles the matcher that way.
  const matcher = new RegExp(onlyJsonBlock(step2b(), 'init.md step 2b').env.PONYTAIL_SUBAGENT_MATCHER, 'i');
  const agents = fs.readdirSync(path.join(PKG_ROOT, 'payload', 'adapters', 'claude', 'agents')).map((f) => path.basename(f, '.md'));
  assert.deepEqual(agents, ['sdlc-reviewer']);
  assert.equal(matcher.test('sdlc-reviewer'), false);
  assert.equal(matcher.test('general-purpose'), true);
});

test('row 4: init and update keep the ponytail settings and unrelated keys', (t) => {
  const dir = makeTempProject(t);
  const mine = {
    extraKnownMarketplaces: { ...SETTINGS.extraKnownMarketplaces, other: { source: { source: 'github', repo: 'a/b' } } },
    enabledPlugins: { ...SETTINGS.enabledPlugins, 'x@other': false },
    env: { ...SETTINGS.env, MINE: '1' },
  };
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify(mine));
  for (const args of [['init', '--tool', 'claude'], ['update']]) {
    const r = runCli(dir, args);
    assert.equal(r.status, 0, r.stderr);
    const { hooks, ...kept } = JSON.parse(readSettings(dir));
    assert.ok(hooks.SessionStart, `${args[0]} must merge our hooks`);
    assert.deepEqual(kept, mine, `after ${args[0]}`);
  }
});

test('row 5: README gives the same settings, rule and commands', () => {
  assert.deepEqual(onlyJsonBlock(readmeSection(), 'README'), SETTINGS);
  const text = oneLine(readmeSection());
  for (const s of [`add this rule to \`sdlc/context/constitution.md\`: \`${R}\``, ...COMMANDS.map((c) => `\`${c}\``)]) {
    assert.ok(text.includes(s), `README must give ${s}`);
  }
});

test('row 6: a plain init enables nothing and installs the question', (t) => {
  const dir = makeTempProject(t);
  const r = runCli(dir, ['init', '--tool', 'claude']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(!readSettings(dir).includes('ponytail'));
  const installed = step(fs.readFileSync(path.join(dir, 'sdlc', '.playbook', 'init.md'), 'utf8'), '2b');
  for (const s of [Q, N]) assertSentence(installed, s, 'installed init.md step 2b');
});
