// Validator core: rules, steering, harness and living specs. Shared by the CLI and the installed
// hooks, so `node:*` and sibling modules only.

import fs from 'node:fs';
import path from 'node:path';
import { parseFrontmatter } from './frontmatter.mjs';
import { CAPS, countEffectiveLines } from './caps.mjs';
import { escapeEntry } from './text.mjs';

const INCLUSION_MODES = ['always', 'paths', 'manual', 'agent'];

// What 1.0.0 removed. A user-owned file that still names one sends the agent to a step that is
// gone, and `update` never edits those files, so it is reported instead.
const REMOVED = /\/sdlc:(?:new|design|contract|build|verify|review|ship|autopilot|auto|groom|converge|next|observe)\b|\bjournal\.mjs\b|\bnew → \[design\]|\bwarnyin(?:-|\/)sdlc (?:archive|status|observe|artifact|overlap|skills)\b/;

const issue = (level, where, msg) => ({ level, where, msg });

function removedReferences(text, where) {
  return text.split(/\r?\n/).flatMap((line, i) => {
    const hit = line.match(REMOVED);
    return hit ? [issue('warn', where, `line ${i + 1} names "${hit[0]}", removed in 1.0.0 — fix it with /sdlc:steer`)] : [];
  });
}

function validateSteering(file, raw) {
  const where = `steering/${file}`;
  const { data } = parseFrontmatter(raw);
  const lines = countEffectiveLines(raw);
  const mode = data.inclusion ?? 'manual';
  const issues = removedReferences(raw, where);
  if (lines > CAPS.steeringFile) issues.push(issue('error', where, `${lines} lines (cap ${CAPS.steeringFile})`));
  if (!INCLUSION_MODES.includes(mode)) {
    issues.push(issue('error', where, `inclusion "${mode}" must be ${INCLUSION_MODES.join('|')}`));
  }
  if (mode === 'paths' && !Array.isArray(data.pathMatch)) {
    issues.push(issue('error', where, 'inclusion: paths requires pathMatch: ["glob", ...]'));
  }
  return { issues, alwaysLines: mode === 'always' ? lines : 0 };
}

function validateSpecs(specsDir) {
  if (!fs.existsSync(specsDir)) return [];
  return fs.readdirSync(specsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap(({ name }) => {
    const specPath = path.join(specsDir, name, 'spec.md');
    if (!fs.existsSync(specPath)) return [];
    const lines = countEffectiveLines(fs.readFileSync(specPath, 'utf8'));
    return lines > CAPS.spec
      ? [issue('warn', `specs/${name}`, `spec.md is ${lines} lines (soft cap ${CAPS.spec}) — consider splitting the capability`)]
      : [];
  });
}

export function validateContext(sdlcRoot) {
  const issues = [];
  let alwaysLines = 0;

  const constitutionPath = path.join(sdlcRoot, 'context', 'constitution.md');
  if (fs.existsSync(constitutionPath)) {
    const raw = fs.readFileSync(constitutionPath, 'utf8');
    alwaysLines = countEffectiveLines(raw);
    if (alwaysLines > CAPS.constitution) {
      issues.push(issue('error', 'context', `constitution.md is ${alwaysLines} lines (cap ${CAPS.constitution})`));
    }
    issues.push(...removedReferences(raw, 'context/constitution.md'));
  } else {
    issues.push(issue('warn', 'context', 'constitution.md is missing (run /sdlc:init)'));
  }

  const steeringDir = path.join(sdlcRoot, 'context', 'steering');
  if (fs.existsSync(steeringDir)) {
    for (const file of fs.readdirSync(steeringDir).filter((f) => f.endsWith('.md')).sort()) {
      const result = validateSteering(file, fs.readFileSync(path.join(steeringDir, file), 'utf8'));
      issues.push(...result.issues);
      alwaysLines += result.alwaysLines;
    }
  }
  if (alwaysLines > CAPS.alwaysBudget) {
    issues.push(issue('error', 'context',
      `always-loaded budget is ${alwaysLines} lines (cap ${CAPS.alwaysBudget}) — demote steering or distill the constitution`));
  }

  const harnessPath = path.join(sdlcRoot, 'harness.md');
  if (fs.existsSync(harnessPath)) {
    const raw = fs.readFileSync(harnessPath, 'utf8');
    const lines = countEffectiveLines(raw);
    if (lines > CAPS.harness) issues.push(issue('error', 'harness', `harness.md is ${lines} lines (cap ${CAPS.harness})`));
    issues.push(...removedReferences(raw, 'harness.md'));
  }

  return [...issues, ...validateSpecs(path.join(sdlcRoot, 'specs'))];
}

// Issues quote file and folder names, so every one is printed escaped, here, once.
export function formatIssues(issues) {
  return issues
    .map((i) => `${i.level === 'error' ? '✖' : '⚠'} [${escapeEntry(i.where)}] ${escapeEntry(i.msg)}`)
    .join('\n');
}
