#!/usr/bin/env node
// @warnyin/sdlc CLI — OpenSpec-style installer + lifecycle mechanics.
// Zero-dependency, Node >= 20, cross-platform. Exported functions are pure
// where possible so tests can exercise them; `main()` is guarded.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter } from '../lib/frontmatter.mjs';
import { parseConfig } from '../lib/config.mjs';
import { mergeHookSettings, removeHookSettings } from '../lib/settings-merge.mjs';
import { parseManifest, renderManifest, computeStale, containedIn, hasSymlinkSegment, PRUNE_BLAST_CAP } from '../lib/manifest.mjs';
import { validateContext, formatIssues } from '../lib/validate.mjs';
import { writeFileContained, pathIsContained } from '../lib/safe-path.mjs';
import { escapeEntry } from '../lib/text.mjs';
import { detectTools, toolName } from './detect.mjs';
import { colorEnabled, createStyle, symbolsFor, summarizeInstall, startHints } from './ui.mjs';
import { multiSelect } from './multiselect.mjs';
import { sliceChangelog } from './changelog.mjs';
import { parseVersion, compareVersions } from '../lib/version.mjs';

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAYLOAD = path.join(PKG_ROOT, 'payload');
const MARKER = '<!-- sdlc:start -->';
const MARKER_END = '<!-- sdlc:end -->';
const OWN_PACKAGE_NAME = '@warnyin/sdlc';

export const TOOLS = Object.freeze([
  'claude', 'cursor', 'windsurf', 'copilot', 'cline', 'gemini', 'agents-md', 'kimi',
]);

// ---------- small pure helpers ----------

export function normalizeEol(content) {
  return content.replace(/\r\n/g, '\n');
}

export function toPosix(p) {
  return p.split(path.sep).join('/');
}

export function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

export function parseArgs(argv) {
  const args = { _: [], tool: null, toolProvided: false, strict: false, force: false, help: false, version: false, since: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tool' || a === '--tools') {
      args.toolProvided = true;
      args.tool = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    }
    else if (a === '--since') args.since = (argv[++i] ?? '').trim() || null;
    else if (a === '--strict') args.strict = true;
    else if (a === '--force') args.force = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else if (a === '--version' || a === '-v') args.version = true;
    else if (a.startsWith('--')) console.warn(`unknown flag ${a} (ignored)`);
    else args._.push(a);
  }
  return args;
}

// ---------- payload-owned file installation (ownership semantics) ----------
// install mode: missing → write · byte-equal → claim · different → user's, keep.
// update mode:  additionally, disk == old manifest hash (ours, unmodified) → refresh.

// Text quoted from a project, printed line by line through escapeEntry, so a file name cannot
// repaint the terminal or reorder what it says.
function shownLines(text) {
  return String(text).split('\n').map((line) => escapeEntry(line)).join('\n');
}

// Every installer write into a project goes through here. The project is not ours: git carries
// symlinks, so any segment of a path — the file, a dangling link, a linked folder — can point
// anywhere on the machine. lib/safe-path.mjs is the one implementation of that rule; the folder is
// created only after the whole path is known to be contained. It writes exactly what it is given:
// payload text arrives normalized, and a user's own file (a marker append, the config tools line)
// keeps its line endings. Returns null when written, else why not — a link on the path, or a file
// or folder the person made read-only — so the caller keeps the path, says so, and the run (and
// the manifest written at its end) still completes.
function writeInProject(projectRoot, dest, content) {
  if (!pathIsContained(projectRoot, dest)) return 'symlink in path';
  try {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    return writeFileContained(projectRoot, dest, content) ? null : 'symlink in path';
  } catch (err) {
    if (err.code === 'EACCES' || err.code === 'EPERM') return 'not writable';
    throw err;
  }
}

// A user's own file that we rewrite in part. Null when its bytes are not UTF-8: decoding and writing
// it back would change text that is not ours.
const NOT_UTF8 = 'not UTF-8';
function readUserText(file) {
  const raw = fs.readFileSync(file);
  const text = raw.toString('utf8');
  return Buffer.from(text, 'utf8').equals(raw) ? text : null;
}

const KEPT = (why, rel) => `kept (${why}, not written): ${toPosix(rel)}`;
const LINKED = (rel) => KEPT('symlink in path', rel);

// The ledger of every shipped payload hash (bin/shipped-hashes.json, built at release by
// .github/scripts/shipped-hashes.mjs). WARNYIN_SDLC_SHIPPED_HASHES points tests at a fixture.
// Anything unreadable fails closed: no reclaim, one warning, and the update carries on.
const SHA256 = /^[0-9a-f]{64}$/;

function loadShippedHashes() {
  const file = process.env.WARNYIN_SDLC_SHIPPED_HASHES
    || fileURLToPath(new URL('./shipped-hashes.json', import.meta.url));
  let ledger;
  try {
    ledger = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    return { error: `ledger unreadable (${err.code ?? err.name})` };
  }
  const entries = ledger?.paths;
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return { error: 'ledger has no paths map' };
  const paths = new Map();
  for (const [rel, hashes] of Object.entries(entries)) {
    if (!Array.isArray(hashes) || !hashes.every((h) => typeof h === 'string' && SHA256.test(h))) {
      return { error: `ledger entry for ${rel} is not a list of sha256 hashes` };
    }
    paths.set(rel, new Set(hashes));
  }
  return { paths };
}

function tally(ctx, outcome) {
  if (ctx.stats) ctx.stats[outcome] = (ctx.stats[outcome] ?? 0) + 1;
  return outcome;
}

export function installFile(projectRoot, destRel, content, ctx) {
  const relPosix = toPosix(destRel);
  // Whatever happens below, this version ships the path, so prune must never see it as stale.
  ctx.current?.add(relPosix);
  const dest = path.join(projectRoot, destRel);
  const next = normalizeEol(content);
  const nextHash = sha256(next);

  // A symlink anywhere on the path — the file itself, a dangling link, or a linked folder such as
  // `sdlc/.hooks` — would turn any write below into a write outside the file it names. The project
  // and its manifest are untrusted input, so nothing is written there: the path is kept, and its
  // recorded ownership with it. Each write below re-checks at open time (writeInProject).
  const linked = (warning = LINKED(relPosix)) => {
    const owned = ctx.oldManifest?.get(relPosix);
    if (owned) ctx.manifest.set(relPosix, owned);
    ctx.warnings.push(warning);
    return tally(ctx, 'kept');
  };
  // A file (or folder) the person made read-only is kept like a linked one: one warning, its
  // recorded ownership kept, and the rest of the run — the manifest above all — still completes.
  const put = () => {
    const why = writeInProject(projectRoot, dest, next);
    return why ? KEPT(why, relPosix) : null;
  };
  if (!pathIsContained(projectRoot, dest)) return linked();
  if (!fs.existsSync(dest)) {
    const refused = put();
    if (refused) return linked(refused);
    ctx.manifest.set(relPosix, nextHash);
    return tally(ctx, 'written');
  }
  const current = normalizeEol(fs.readFileSync(dest, 'utf8'));
  const currentHash = sha256(current);
  if (currentHash === nextHash) {
    ctx.manifest.set(relPosix, nextHash);
    return tally(ctx, 'current');
  }
  if (ctx.mode === 'update' && ctx.oldManifest?.get(relPosix) === currentHash) {
    const refused = put();
    if (refused) return linked(refused);
    ctx.manifest.set(relPosix, nextHash);
    return tally(ctx, 'updated');
  }
  // #11: an older updater dropped the manifest entry of every file it kept, so an untouched file
  // read as user-modified forever. Content equal to what a release installed at this very path
  // proves nobody edited it. (Symlinked paths never get this far: see the guard at the top.)
  if (ctx.mode === 'update' && ctx.shipped?.get(relPosix)?.has(currentHash)) {
    const refused = put();
    if (refused) return linked(refused);
    ctx.manifest.set(relPosix, nextHash);
    ctx.warnings.push(`reclaimed (unmodified, shipped by an older version): ${relPosix}`);
    return tally(ctx, 'reclaimed');
  }
  // Keeping the content must not forget the ownership. Dropping the entry made
  // the next run see a file we had never installed, which permanently disarmed
  // update's refresh branch (disk hash === old manifest hash) — the file froze
  // at its old payload version and every later run relabelled it user-modified.
  // The recorded hash stays the one we last wrote, so prune's "disk must match
  // the manifest" guard still refuses to touch a file the user really did edit.
  const owned = ctx.oldManifest?.get(relPosix);
  if (owned) ctx.manifest.set(relPosix, owned);
  // Matching the recorded hash proves nobody touched it — `install` simply does
  // not refresh. Calling that "user-modified" sent people hunting for an edit
  // they never made.
  ctx.warnings.push(owned === currentHash
    ? `kept (ours, older version — run \`npx @warnyin/sdlc update\` to refresh): ${relPosix}`
    : `kept (user-modified): ${relPosix}`
      + (relPosix.startsWith('sdlc/.hooks/') ? ' — an old hook file may not load with the new ones; delete it and re-run update to get ours' : ''));
  return tally(ctx, 'kept');
}

// The order a tree's entries are written in. An update stopped part way (a killed process, a
// full disk) leaves whatever was written so far, and a hook runs on the next tool call: so a
// module goes in before every sibling that imports it, and a half-written update never has
// code importing a module that is not there yet. Names decide ties; a cycle falls back to them.
export function installOrder(srcDir) {
  const names = fs.readdirSync(srcDir).sort();
  const imports = new Map();
  for (const name of names) {
    if (!name.endsWith('.mjs')) continue;
    const text = fs.readFileSync(path.join(srcDir, name), 'utf8');
    // `from './x.mjs'` (import and re-export), side-effect `import './x.mjs'`, `import('./x.mjs')`.
    const forms = /(?:\bfrom|\bimport)\s*\(?\s*['"]\.\/([^'"/]+\.mjs)['"]/g;
    imports.set(name, [...text.matchAll(forms)].map((m) => m[1]).filter((n) => names.includes(n)));
  }
  const order = [];
  const visiting = new Set();
  const visit = (name) => {
    if (order.includes(name) || visiting.has(name)) return;
    visiting.add(name);
    for (const dep of imports.get(name) ?? []) visit(dep);
    visiting.delete(name);
    order.push(name);
  };
  for (const name of names) visit(name);
  return order;
}

function copyTree(srcDir, destDirRel, projectRoot, ctx) {
  if (!fs.existsSync(srcDir)) return;
  for (const name of installOrder(srcDir)) {
    const src = path.join(srcDir, name);
    const destRel = path.join(destDirRel, name);
    if (fs.lstatSync(src).isDirectory()) copyTree(src, destRel, projectRoot, ctx);
    else installFile(projectRoot, destRel, fs.readFileSync(src, 'utf8'), ctx);
  }
}

function payloadText(rel) {
  return normalizeEol(fs.readFileSync(path.join(PAYLOAD, rel), 'utf8'));
}

// ---------- adapters ----------

function renderAdapter(templateRel) {
  return payloadText(templateRel).replace('{{RULES_CARD}}', payloadText('playbook/rules-card.md').trim());
}

// The Claude stage stubs are the one source for which stages exist and what each is called.
// Kimi's skills are RENDERED from them, never kept as a second copy: two hand-maintained
// registries drift, which is exactly how `.kimi-code/AGENTS.md` once escaped the prune allowlist.
export function kimiStageStubs() {
  const rel = 'adapters/claude/commands/sdlc';
  const dir = path.join(PAYLOAD, rel);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((file) => {
    const stage = file.replace(/\.md$/, '');
    const { data, body } = parseFrontmatter(payloadText(`${rel}/${file}`));
    // Follow the stub to its playbook rather than rebuilding the path by convention, so a stub
    // that ever points somewhere else takes Kimi with it.
    const playbook = body.match(/sdlc\/\.playbook\/[A-Za-z0-9_-]+\.md/)?.[0] ?? `sdlc/.playbook/${stage}.md`;
    // Kimi requires a non-empty description; a stub that somehow lacks one still has to
    // produce a loadable skill rather than `description: ""`.
    const description = (data.description ?? '').trim() || `Run the ${stage} stage`;
    return { stage, description, playbook, hint: data['argument-hint'] ?? '' };
  });
}

// Kimi parses this frontmatter as real YAML, and three stage descriptions carry a colon
// ("agent panel: architect / security / ..."), so the value is always quoted.
const yamlQuote = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\s*\n\s*/g, ' ')}"`;

export function renderKimiSkill(stage, description, playbook, hint = '') {
  const lines = [
    '---',
    `name: sdlc-${stage}`,
    `description: ${yamlQuote(description)}`,
    // A stage runs because a person asked for it — `new` pushes and opens a pull request, so
    // the model must not be able to fire one on its own. Mirrors a Claude slash command.
    'disableModelInvocation: true',
    '---',
    `Read \`${playbook}\` and execute it now. Arguments: $ARGUMENTS`,
  ];
  if (hint) lines.push(`Expected arguments: ${hint}`);
  return lines.join('\n') + '\n';
}

// Marker adapters live inside user-owned files: our block is appended once, and `update` replaces
// it only when it is byte for byte what a release wrote. Everything outside the markers, and a
// block somebody edited, is the user's.
function installMarkerBlock(projectRoot, destRel, content, ctx) {
  const dest = path.join(projectRoot, destRel);
  const block = normalizeEol(content);
  if (!pathIsContained(projectRoot, dest)) return void ctx.warnings.push(LINKED(destRel));
  const write = (text) => {
    const why = writeInProject(projectRoot, dest, text);
    if (why) ctx.warnings.push(KEPT(why, destRel));
  };
  if (!fs.existsSync(dest)) return write(block);

  const current = readUserText(dest);
  if (current === null) return void ctx.warnings.push(KEPT(NOT_UTF8, destRel));
  // Our block takes the user's line endings, so a CRLF file stays all CRLF.
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  const start = current.indexOf(MARKER);
  if (start === -1) {
    return write(current + (current.endsWith('\n') ? eol : eol + eol) + block.replace(/\n/g, eol));
  }
  if (ctx.mode !== 'update') return;
  const end = current.indexOf(MARKER_END, start);
  const ours = end === -1 ? '' : current.slice(start, end + MARKER_END.length);
  const found = normalizeEol(ours);
  if (found === block.trimEnd()) return;
  if (ctx.shipped?.get(toPosix(destRel))?.has(sha256(`${found}\n`))) {
    return write(current.slice(0, start) + block.trimEnd().replace(/\n/g, eol) + current.slice(start + ours.length));
  }
  ctx.warnings.push(`kept (edited sdlc block, still the old rules): ${toPosix(destRel)} — delete it from ${MARKER} to ${MARKER_END}, then re-run update`);
}

function hasOurHooks(projectRoot) {
  const file = path.join(projectRoot, '.claude', 'settings.json');
  return pathIsContained(projectRoot, file) && fs.existsSync(file) && fs.readFileSync(file, 'utf8').includes('sdlc/.hooks/');
}

// `edit` is mergeHookSettings to install our entries, removeHookSettings to take them out.
export function installClaudeHooks(projectRoot, ctx, edit = mergeHookSettings) {
  const rel = path.join('.claude', 'settings.json');
  const settingsPath = path.join(projectRoot, rel);
  // Neither read nor written through a link: the merge would carry the link target's content.
  if (!pathIsContained(projectRoot, settingsPath)) {
    ctx?.warnings.push(LINKED(rel));
    return false;
  }
  let current = {};
  if (fs.existsSync(settingsPath)) {
    const text = readUserText(settingsPath);
    if (text === null) {
      ctx?.warnings.push(KEPT(NOT_UTF8, rel));
      return false;
    }
    try {
      current = JSON.parse(text);
    } catch {
      throw new Error('.claude/settings.json is not valid JSON — fix it, then re-run init');
    }
  }
  const why = writeInProject(projectRoot, settingsPath, JSON.stringify(edit(current), null, 2) + '\n');
  if (why) ctx?.warnings.push(KEPT(why, rel));
  return !why;
}

const MARKER_ADAPTERS = [
  ['copilot', path.join('.github', 'copilot-instructions.md'), 'adapters/copilot.md'],
  ['cline', '.clinerules', 'adapters/cline.md'],
  ['gemini', 'GEMINI.md', 'adapters/gemini.md'],
  ['agents-md', 'AGENTS.md', 'adapters/agents-md.md'],
];

function installToolAdapters(projectRoot, tools, ctx) {
  if (tools.includes('claude')) {
    copyTree(path.join(PAYLOAD, 'adapters/claude/commands'), path.join('.claude', 'commands'), projectRoot, ctx);
    copyTree(path.join(PAYLOAD, 'adapters/claude/agents'), path.join('.claude', 'agents'), projectRoot, ctx);
    installClaudeHooks(projectRoot, ctx);
  } else if (ctx.mode === 'update' && hasOurHooks(projectRoot)) {
    installClaudeHooks(projectRoot, ctx, removeHookSettings);
  }
  if (tools.includes('cursor')) {
    installFile(projectRoot, path.join('.cursor', 'rules', 'sdlc.mdc'), renderAdapter('adapters/cursor.mdc'), ctx);
  }
  if (tools.includes('windsurf')) {
    installFile(projectRoot, path.join('.windsurf', 'rules', 'sdlc.md'), renderAdapter('adapters/windsurf.md'), ctx);
  }
  for (const [tool, destRel, template] of MARKER_ADAPTERS) {
    // Deselecting a tool leaves our block in the user's file, so `update` keeps that block current too.
    const dest = path.join(projectRoot, destRel);
    const present = ctx.mode === 'update' && pathIsContained(projectRoot, dest) && fs.existsSync(dest)
      && fs.readFileSync(dest, 'utf8').includes(MARKER);
    if (tools.includes(tool) || present) installMarkerBlock(projectRoot, destRel, renderAdapter(template), ctx);
  }
  if (tools.includes('kimi')) {
    installFile(projectRoot, path.join('.kimi-code', 'AGENTS.md'), renderAdapter('adapters/kimi.md'), ctx);
    for (const { stage, description, playbook, hint } of kimiStageStubs()) {
      installFile(
        projectRoot,
        path.join('.kimi-code', 'skills', `sdlc-${stage}`, 'SKILL.md'),
        renderKimiSkill(stage, description, playbook, hint),
        ctx,
      );
    }
  }
}

// ---------- scaffold ----------

function scaffoldSdlc(projectRoot, tools, ctx) {
  const sdlcRoot = path.join(projectRoot, 'sdlc');
  for (const dir of ['context/steering', 'specs', '.state']) {
    const abs = path.join(sdlcRoot, dir);
    if (!pathIsContained(projectRoot, abs)) {
      ctx.warnings.push(LINKED(path.relative(projectRoot, abs)));
      continue;
    }
    try {
      fs.mkdirSync(abs, { recursive: true });
    } catch (err) {
      if (err.code !== 'EACCES' && err.code !== 'EPERM') throw err;
      ctx.warnings.push(KEPT('not writable', path.relative(projectRoot, abs)));
    }
  }

  // Seeds are user-owned from birth: created once, never manifested/overwritten.
  const seed = (rel, templateName, transform = (s) => s) => {
    const dest = path.join(sdlcRoot, rel);
    if (fs.existsSync(dest)) return;
    const why = writeInProject(projectRoot, dest, transform(payloadText(`templates/${templateName}`)));
    if (why) ctx.warnings.push(KEPT(why, path.relative(projectRoot, dest)));
  };
  seed('config.yaml', 'config.yaml', (s) => s.replace('tools: []', `tools: [${tools.join(', ')}]`));
  seed('context/constitution.md', 'constitution.md');
  seed('harness.md', 'harness.md');

  // Payload-owned trees (manifested, refreshed by `update`).
  copyTree(path.join(PAYLOAD, 'playbook'), path.join('sdlc', '.playbook'), projectRoot, ctx);
  copyTree(path.join(PAYLOAD, 'templates'), path.join('sdlc', '.playbook', 'templates'), projectRoot, ctx);
  // lib/ first: the hooks import it, and a hook runs on the next tool call (see installOrder).
  copyTree(path.join(PKG_ROOT, 'lib'), path.join('sdlc', '.hooks', 'lib'), projectRoot, ctx);
  copyTree(path.join(PAYLOAD, 'hooks'), path.join('sdlc', '.hooks'), projectRoot, ctx);
  recordPayloadVersion(projectRoot, ctx);
}

// The hooks carry no package.json; the update notice compares against this. It is a record
// the CLI writes, not a user file, so it is rewritten every run instead of going through
// installFile's keep-if-different rule — otherwise a hand edit, or a clone whose gitignored
// manifest is missing, would freeze it and the notice would repeat after every update.
function recordPayloadVersion(projectRoot, ctx) {
  const rel = path.join('sdlc', '.hooks', 'version.json');
  ctx.current?.add(toPosix(rel));
  const content = `${JSON.stringify({ version: pkgVersion() })}\n`;
  // Same rule as installFile: never write through a link on the path.
  const why = writeInProject(projectRoot, path.join(projectRoot, rel), content);
  if (why) {
    const owned = ctx.oldManifest?.get(toPosix(rel));
    if (owned) ctx.manifest.set(toPosix(rel), owned);
    ctx.warnings.push(KEPT(why, rel));
    return;
  }
  ctx.manifest.set(toPosix(rel), sha256(content));
}

export function writeManifestFile(projectRoot, manifest, ctx) {
  const rel = path.join('sdlc', '.state', 'manifest');
  const why = writeInProject(projectRoot, path.join(projectRoot, rel), renderManifest(manifest));
  if (why) {
    // The ownership record could not be saved: the next update will see this run's files as
    // unrecorded. Said plainly, not as one more "kept" line.
    ctx?.warnings.push(`manifest NOT saved (${why}): ${toPosix(rel)} — fix it and re-run update`);
    return false;
  }
  return true;
}

export function readManifestFile(projectRoot) {
  const p = path.join(projectRoot, 'sdlc', '.state', 'manifest');
  return fs.existsSync(p) ? parseManifest(fs.readFileSync(p, 'utf8')) : new Map();
}

export function ensureGitignore(projectRoot, ctx) {
  const giPath = path.join(projectRoot, '.gitignore');
  const entry = 'sdlc/.state/';
  if (!pathIsContained(projectRoot, giPath)) {
    ctx?.warnings.push(LINKED('.gitignore'));
    return;
  }
  let current = fs.existsSync(giPath) ? readUserText(giPath) : '';
  if (current === null) {
    ctx?.warnings.push(KEPT(NOT_UTF8, '.gitignore'));
    return;
  }
  if (current.split(/\r?\n/).some((l) => l.trim() === entry)) return;
  const eol = current.includes('\r\n') ? '\r\n' : '\n';
  if (current && !current.endsWith('\n')) current += eol;
  const why = writeInProject(projectRoot, giPath, current + entry + eol);
  if (why) ctx?.warnings.push(KEPT(why, '.gitignore'));
}

// ---------- init ----------

// `all` / `none` are reserved words, never combinable with a list — mixing
// them would leave the caller guessing which one won.
export function resolveToolList(picked) {
  const reserved = picked.filter((t) => t === 'all' || t === 'none');
  if (reserved.length && picked.length > 1) {
    throw new Error(`"${reserved[0]}" cannot be combined with other tools`);
  }
  if (picked[0] === 'all') return [...TOOLS];
  if (picked[0] === 'none') return [];
  if (!picked.length) throw new Error(`--tool requires a value: all, none, or any of ${TOOLS.join(', ')}`);
  const bad = picked.filter((t) => !TOOLS.includes(t));
  if (bad.length) throw new Error(`unknown tool(s): ${bad.join(', ')} — valid: ${TOOLS.join(', ')}, all, none`);
  return [...new Set(picked)];
}

export async function resolveTools(args, {
  interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY),
  projectRoot = process.cwd(),
  style = createStyle(false),
} = {}) {
  if (args.toolProvided) return resolveToolList(args.tool ?? []);
  if (!interactive) return ['claude'];

  const detected = detectTools(projectRoot);
  if (detected.length) {
    console.log(style.dim(`Detected in this project: ${detected.map(toolName).join(', ')} (pre-selected)`));
  }
  const choices = TOOLS.map((tool) => ({
    value: tool,
    name: toolName(tool),
    note: detected.includes(tool) ? 'detected' : '',
    // First-time setup with nothing detected still needs a sane default.
    preSelected: detected.length ? detected.includes(tool) : tool === 'claude',
  }));
  const picked = await multiSelect({ choices, style, symbols: symbolsFor() });
  if (picked === null) throw new Error('cancelled — nothing was installed');
  return picked;
}

function printInitSummary(tools, ctx, style, symbols, { configExisted, toolsAdded }) {
  const s = summarizeInstall(ctx.manifest.keys(), tools);
  const stats = ctx.stats;
  const line = (text) => console.log(`  ${text}`);

  console.log('');
  console.log(`  ${style.green(symbols.tick)} ${style.bold('SDLC Setup Complete')}`);
  console.log('');
  line(`Tools: ${tools.length ? tools.map(toolName).join(', ') : style.dim('none (framework only)')}`);
  if (s.commands || s.agents) line(`${s.commands} commands and ${s.agents} agent in .claude/`);
  for (const a of s.adapters.filter((a) => a.tool !== 'claude')) {
    line(`Rules for ${toolName(a.tool)}: ${a.path}`);
  }
  if (s.kimiSkills) line(`${s.kimiSkills} skills in .kimi-code/skills/ — start with \`/skill:sdlc-new\``);
  line(`${s.hooks} hooks in sdlc/.hooks/`);
  line(`Playbook: sdlc/.playbook/ (${s.playbook} files + ${s.templates} templates)`);
  const configNote = toolsAdded?.length
    ? ` (recorded ${toolsAdded.map(toolName).join(', ')})`
    : configExisted ? ' (kept)' : '';
  line(`Config: sdlc/config.yaml${configNote}`);
  line(style.dim(`Files: ${stats.written} written · ${stats.current} unchanged · ${stats.updated} refreshed · ${stats.kept} kept (yours)`));
  console.log('');
  console.log(`  ${style.bold('Getting started:')}`);
  startHints(tools).forEach((hint, i) => line(`  ${i + 1}. ${hint}`));
  console.log('');
}

export async function cmdInit(projectRoot, args) {
  const style = createStyle(colorEnabled());
  const symbols = symbolsFor();
  const tools = await resolveTools(args, { projectRoot, style });
  const configPath = path.join(projectRoot, 'sdlc', 'config.yaml');
  const configExisted = fs.existsSync(configPath);

  // config.yaml is a seed — written once, never rewritten wholesale. But its `tools:` line
  // is the one field this command promises to keep current ("filled by `warnyin-sdlc init`"
  // in the template), so a second init adding a tool must not leave it stale: union what's
  // already recorded with what this run installs, never removing an entry (init has no prune
  // capability, and this doesn't give it one — only `update --tool <list>` can shrink the set).
  let toolsAdded = [];
  const warnings = [];
  if (configExisted) {
    const recorded = parseConfig(fs.readFileSync(configPath, 'utf8')).tools;
    const newlySelected = tools.filter((t) => !recorded.includes(t));
    // Only claim "recorded" in the summary when a write actually happened — a config
    // predating the `tools:` key makes persistToolsLine a no-op, and the message must not
    // say otherwise.
    if (newlySelected.length && persistToolsLine(configPath, [...recorded, ...newlySelected], { projectRoot, warnings })) {
      toolsAdded = newlySelected;
    }
  }

  const ctx = {
    mode: 'install',
    manifest: new Map(),
    oldManifest: readManifestFile(projectRoot),
    warnings,
    stats: { written: 0, current: 0, updated: 0, kept: 0 },
  };
  scaffoldSdlc(projectRoot, tools, ctx);
  installToolAdapters(projectRoot, tools, ctx);
  // Carry forward every entry this run did not rewrite. `init` installs only the tools it was
  // given, so writing `ctx.manifest` alone would disown the files of every OTHER tool already
  // installed here — they stay on disk, but `update` then sees files it has no record of,
  // refuses to refresh them (its refresh branch needs disk hash === recorded hash), freezes
  // them at their old payload version and reports them as user-modified. Same failure
  // `installFile` documents fixing per-file, reached instead by never visiting the entry.
  // The merge happens HERE, not by seeding `ctx.manifest`: that Map is also what the install
  // summary counts, and it must keep describing only what this run installed. `cmdUpdate`
  // deliberately does NOT do this — its wholesale replace is what tells prune a tool is gone.
  writeManifestFile(projectRoot, new Map([...ctx.oldManifest, ...ctx.manifest]), ctx);
  ensureGitignore(projectRoot, ctx);
  for (const w of ctx.warnings) console.warn(`  ${style.yellow(symbols.warn)} ${w}`);
  printInitSummary(tools, ctx, style, symbols, { configExisted, toolsAdded });
  return { tools };
}

// ---------- update + prune ----------

// `npm run setup:dogfood` is this very command, run from the tree it is updating — that is how
// the framework rebuilds its own mirrors and it must keep working. What must not happen is a
// PUBLISHED copy updating the source repo: that replaces the `payload/` under development with
// the shipped one, silently. So the test is identity AND provenance, never the name alone.
export function refuseSelfUpdate(projectRoot, pkgRoot) {
  let name;
  try {
    name = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'))?.name;
  } catch {
    return null; // no package.json, or unreadable: an ordinary project
  }
  if (name !== OWN_PACKAGE_NAME) return null;
  try {
    if (fs.realpathSync.native(projectRoot) === fs.realpathSync.native(pkgRoot)) return null;
  } catch {
    return null;
  }
  return `this project is ${OWN_PACKAGE_NAME} itself — updating it from a published copy would`
    + ' fill its mirrors from the published payload instead of this tree\'s own `payload/`.'
    + ' Run `npm run setup:dogfood` instead.';
}

// `--force` is the one way past the blast cap, and past it a stale manifest can delete an
// unbounded number of files. An `npx` spawned through an agent's shell is seen by neither the
// hooks nor the validator, so doctrine was the only thing standing here — and doctrine binds
// nothing. A terminal is the cheapest SIGNAL that a person is present, not proof: a harness that
// runs its shell in a pty satisfies it, and anyone can set the override. What it reliably stops
// is an agent emitting a bare `--force` by mistake. Same interactivity test as the init picker.
export function forceNeedsAPerson(args, env = process.env, stdin = process.stdin, stdout = process.stdout) {
  if (!args.force) return null;
  if (env.WARNYIN_SDLC_FORCE === '1' || (stdin?.isTTY && stdout?.isTTY)) return null;
  return '--force crosses the prune blast cap, so it needs a person at the terminal.'
    + ' Run it yourself, or set WARNYIN_SDLC_FORCE=1 if this really is automation that meant it.';
}

// Rewrites just the `tools:` line of `config.yaml` in place, leaving every other line
// untouched — a no-op when the file carries no `tools:` line at all (a config predating the
// key; matched, not fixed). Shared by `cmdInit` and `cmdUpdate` so the two paths can't drift.
// Reproduces the existing behavior exactly, trailing inline comment included: the line is
// replaced wholesale, so a hand-added comment after `tools: [...]` does not survive a rewrite.
// Returns whether it actually wrote — callers that report "recorded X" to the user must not
// claim it when this was a no-op (no `tools:` line to rewrite).
export function persistToolsLine(configPath, tools, { projectRoot = path.dirname(path.dirname(configPath)), warnings } = {}) {
  // config.yaml sits at <project>/sdlc/config.yaml; a link there is never read for rewriting,
  // and the refusal is reported like every other one.
  if (!pathIsContained(projectRoot, configPath)) {
    warnings?.push(LINKED(path.relative(projectRoot, configPath)));
    return false;
  }
  const raw = readUserText(configPath);
  if (raw === null) {
    warnings?.push(KEPT(NOT_UTF8, path.relative(projectRoot, configPath)));
    return false;
  }
  if (!/^tools:/m.test(raw)) return false;
  // A replacer FUNCTION, not a string: `recorded` (unioned in by cmdInit) is free text read
  // back from the project's own config.yaml, not validated against the TOOLS registry the way
  // CLI-sourced tool names are — a string replacement would let `$&`/`$'`/`` $` `` in a
  // hand-edited or corrupted config get interpreted as replacement patterns instead of literal
  // text, silently duplicating or mangling the surrounding file.
  const why = writeInProject(projectRoot, configPath, raw.replace(/^tools:.*$/m, () => `tools: [${tools.join(', ')}]`));
  if (why) warnings?.push(KEPT(why, path.relative(projectRoot, configPath)));
  return !why;
}

export function cmdUpdate(projectRoot, args) {
  const refusal = refuseSelfUpdate(projectRoot, PKG_ROOT);
  if (refusal) throw new Error(refusal);
  const forced = forceNeedsAPerson(args);
  if (forced) throw new Error(forced);

  const sdlcRoot = path.join(projectRoot, 'sdlc');
  requireSdlc(sdlcRoot);
  const configRaw = fs.readFileSync(path.join(sdlcRoot, 'config.yaml'), 'utf8');
  const config = parseConfig(configRaw);
  // An explicit `tools: []` (from `init --tool none`) is a decision, not a gap:
  // only a config that never declared the key at all falls back to claude.
  const tools = args.toolProvided
    ? resolveToolList(args.tool ?? [])
    : (/^tools:/m.test(configRaw) ? config.tools : ['claude']);

  // Persist an explicit --tool override so declared and installed state never
  // diverge (otherwise pruning tool-specific files leaves config.yaml stale).
  const warnings = [];
  if (args.toolProvided) {
    persistToolsLine(path.join(sdlcRoot, 'config.yaml'), tools, { projectRoot, warnings });
  }

  // Read before scaffolding: recordPayloadVersion overwrites version.json with our own.
  const wasAt = installedVersion(projectRoot);

  const oldManifest = readManifestFile(projectRoot);
  const ctx = { mode: 'update', manifest: new Map(), current: new Set(), oldManifest, warnings, stats: {} };
  const shipped = loadShippedHashes();
  if (shipped.error) ctx.warnings.push(`reclaim skipped: ${shipped.error}`);
  else ctx.shipped = shipped.paths;
  scaffoldSdlc(projectRoot, tools, ctx);
  installToolAdapters(projectRoot, tools, ctx);
  // Re-assert it: a project whose .gitignore lost the entry would show our state as untracked noise.
  ensureGitignore(projectRoot, ctx);

  // Prune: old-manifest entries no longer in the payload, guarded six ways.
  const { stale, rejected, unproven, overCap } = computeStale(oldManifest, ctx.current, ctx.shipped);
  for (const r of rejected) ctx.warnings.push(`prune rejected: ${r.path} (${r.reason})`);
  let pruned = 0;
  if (overCap && !args.force) {
    ctx.warnings.push(`prune skipped: ${unproven} stale files no release accounts for exceed the blast cap (${PRUNE_BLAST_CAP}) — re-run with --force after reviewing`);
  } else {
    const realRoot = fs.realpathSync.native(projectRoot);
    const nominalRoot = path.resolve(projectRoot);
    for (const { path: relPath, hashes } of stale) {
      const abs = path.join(projectRoot, relPath);
      if (!fs.existsSync(abs)) continue;
      if (hasSymlinkSegment(nominalRoot, abs)) {
        ctx.warnings.push(`prune rejected: ${relPath} (symlink in path)`);
        continue;
      }
      const diskHash = sha256(normalizeEol(fs.readFileSync(abs, 'utf8')));
      if (!hashes.has(diskHash)) { ctx.warnings.push(`prune kept (modified): ${relPath}`); continue; }
      const realAbs = fs.realpathSync.native(abs);
      if (!containedIn(realRoot, realAbs)) { ctx.warnings.push(`prune rejected: ${relPath} (escapes project)`); continue; }
      try {
        fs.rmSync(abs);
      } catch (err) {
        if (err.code !== 'EACCES' && err.code !== 'EPERM') throw err;
        // Still ours and still on disk: keep its record so a later run can prune it.
        ctx.manifest.set(relPath, diskHash);
        ctx.warnings.push(`prune kept (not writable): ${relPath}`);
        continue;
      }
      pruned++;
      let dir = path.dirname(abs);
      while (containedIn(realRoot, dir)) {
        try { fs.rmdirSync(dir); } catch { break; }
        dir = path.dirname(dir);
      }
    }
  }

  writeManifestFile(projectRoot, ctx.manifest, ctx);
  for (const w of ctx.warnings) console.warn(shownLines(`  ${w}`));
  reportLeftovers(sdlcRoot);
  const written = (ctx.stats.written ?? 0) + (ctx.stats.updated ?? 0);
  const kept = ctx.stats.kept ?? 0;
  const reclaimed = ctx.stats.reclaimed ?? 0;
  console.log(`updated for: ${tools.join(', ')} · payload files: ${ctx.manifest.size}`
    + ` · written: ${written}${reclaimed ? ` · ${reclaimed} reclaimed` : ''} · kept: ${kept} · pruned: ${pruned}`);
  reportVersionMove(wasAt);
  return { pruned, written, kept, reclaimed, warnings: ctx.warnings };
}

// What this update deliberately left alone: user-owned rules that still describe a removed command,
// and change folders of the flow 1.0.0 replaced. Said here, because nothing else reads them now.
function reportLeftovers(sdlcRoot) {
  const stale = validateContext(sdlcRoot).filter((i) => i.msg.includes('removed in 1.0.0'));
  if (stale.length) console.warn(formatIssues(stale));
  const changesDir = path.join(sdlcRoot, 'changes');
  if (!fs.existsSync(changesDir)) return;
  const open = fs.readdirSync(changesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.toLowerCase() !== 'archive').map((d) => d.name);
  if (!open.length) return;
  console.warn(shownLines(`⚠ ${open.length} open change(s) in sdlc/changes/ (${open.join(', ')}) — kept, but the 1.0.0 flow does not read them.`
    + ' Continue each with /sdlc:new, or merge a finished Delta with `npx @warnyin/sdlc@0.33.1 archive <id>`.'));
}

// An update that moves the project backwards is still an update — it just must never look
// like a gain. `recordPayloadVersion` has already written our version by the time we get here,
// so a silent downgrade would only surface the next time something went wrong.
function reportVersionMove(wasAt) {
  const now = pkgVersion();
  if (!parseVersion(wasAt) || compareVersions(wasAt, now) === 0) return;
  if (compareVersions(wasAt, now) > 0) {
    console.log(`note: this project was at ${wasAt}; ${now} is older — it has been moved back.`);
    return;
  }
  console.log(`\nwhat this brought in (${wasAt} → ${now}):\n`);
  console.log(sliceChangelog(readOwnChangelog(), { since: wasAt, upTo: now }));
}

// ---------- changelog ----------

// What this project believes it is running. Missing, unreadable or malformed all mean the
// same thing — we do not know — and `sliceChangelog` answers that with the invoked version's
// own entry rather than inventing a range.
export function installedVersion(projectRoot) {
  try {
    const raw = fs.readFileSync(path.join(projectRoot, 'sdlc', '.hooks', 'version.json'), 'utf8');
    return JSON.parse(raw)?.version ?? undefined;
  } catch {
    return undefined;
  }
}

function readOwnChangelog() {
  try { return fs.readFileSync(path.join(PKG_ROOT, 'CHANGELOG.md'), 'utf8'); } catch { return null; }
}

// Read-only by construction: it touches the package it was invoked as, never the project.
export function cmdChangelog(projectRoot, args = {}) {
  const since = args.since ?? installedVersion(projectRoot);
  console.log(sliceChangelog(readOwnChangelog(), { since, upTo: pkgVersion() }));
}

// ---------- shared ----------

function requireSdlc(sdlcRoot) {
  if (!fs.existsSync(sdlcRoot)) {
    throw new Error('No sdlc/ directory here — run `npx @warnyin/sdlc init` first.');
  }
}

function runValidate(projectRoot, args) {
  const validator = path.join(PKG_ROOT, 'scripts', 'validate.mjs');
  const spawnArgs = [validator, ...(args.strict ? ['--strict'] : []), '--root', projectRoot];
  const res = spawnSync(process.execPath, spawnArgs, { stdio: 'inherit' });
  process.exitCode = res.status ?? 0;
}

// Read from our own package.json: an npx install leaves nothing readable in the
// target project, and a report whose version is `unknown` cannot be triaged.
function pkgVersion() {
  return JSON.parse(fs.readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8')).version;
}

const HELP = `@warnyin/sdlc — one task, one reviewed pull request

usage: warnyin-sdlc <command> [options]

  init [--tool all|none|a,b]      scaffold sdlc/ + adapters + hooks (interactive picker when omitted)
  update [--tool ...] [--force]     refresh payload-owned files, prune stale ones (guarded)
                                    --force needs a terminal, or WARNYIN_SDLC_FORCE=1
  changelog [--since X.Y.Z]         what this package changes above a version (writes nothing)
  validate [--strict]               check rules, steering, harness and spec size (--strict: warnings fail)
  version | --version | -v          print the installed framework version
  help                              this text
`;

const REMOVED_COMMANDS = ['status', 'observe', 'archive', 'artifact', 'overlap', 'skills'];

export async function main(argv = process.argv.slice(2), projectRoot = process.cwd()) {
  const args = parseArgs(argv);
  const cmd = args._[0];
  try {
    // before the help branch: `--version` carries no command, and `!cmd` would
    // otherwise print help instead of the version.
    if (args.version || cmd === 'version') { console.log(pkgVersion()); return; }
    if (args.help || !cmd || cmd === 'help') { console.log(HELP); return; }
    if (cmd === 'init') await cmdInit(projectRoot, args);
    else if (cmd === 'update') cmdUpdate(projectRoot, args);
    else if (cmd === 'changelog') cmdChangelog(projectRoot, args);
    else if (cmd === 'validate') runValidate(projectRoot, args);
    else if (REMOVED_COMMANDS.includes(cmd)) {
      throw new Error(`"${cmd}" was removed in 1.0.0 — for a change opened before it, run \`npx @warnyin/sdlc@0.33.1 ${cmd}\``);
    }
    else { console.error(`unknown command: ${cmd}`); console.log(HELP); process.exitCode = 2; }
  } catch (err) {
    // A refusal can quote a file name; it is printed escaped.
    console.error(shownLines(err.message ?? err));
    process.exitCode = 1;
  }
}

// npx invokes the bin via a node_modules/.bin symlink, so argv[1] must be
// realpath-resolved before comparing with import.meta.url (which the ESM
// loader already resolves) — otherwise main() silently never runs.
function isEntrypoint() {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync.native(path.resolve(process.argv[1])) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isEntrypoint()) {
  main();
}
