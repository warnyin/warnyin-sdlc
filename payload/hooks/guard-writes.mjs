#!/usr/bin/env node
// PreToolUse hook — denies direct edits to:
//   sdlc/context/constitution.md (existing) outside an open steer gate
//   sdlc/.state/**                          always (machine-owned)
// and any sdlc/ path that resolves through a symlink. `gate.mjs open-steer` opens the gate.

import fs from 'node:fs';
import process from 'node:process';
import path from 'node:path';
import {
  resolveRoots, readStdinJson, readPhase, toPosixRel, lexicalPosixRel,
} from './_shared.mjs';

const { sdlcRoot, projectRoot } = resolveRoots(import.meta.url);

function deny(reason) {
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  }));
}

// Evaluate the lock rules against ONE view of the path. Returns true when a
// deny was emitted. Rules must hold for BOTH the lexical (claimed) and the
// realpath-resolved view — a symlink must never weaken a lock.
function guard(rel, phase) {
  if (rel.startsWith('sdlc/.state/')) {
    deny(`"${rel}" is machine-owned (hooks/CLI write it) — never edit it by hand.`);
    return true;
  }
  if (rel === 'sdlc/context/constitution.md' && fs.existsSync(path.join(projectRoot, rel))) {
    if (phase?.phase === 'steer') return false;
    deny(
      'The constitution is always-loaded context — edits go through /sdlc:steer '
      + '(`node sdlc/.hooks/gate.mjs open-steer` opens the gate).',
    );
    return true;
  }
  return false;
}

async function main() {
  const input = await readStdinJson();
  const filePath = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
  if (!filePath || !fs.existsSync(sdlcRoot)) return;

  const abs = path.resolve(projectRoot, filePath);
  const relLexical = lexicalPosixRel(projectRoot, abs);
  const relReal = toPosixRel(projectRoot, abs);

  // A path that CLAIMS to live under sdlc/ but resolves elsewhere (or out of
  // the project) went through a symlink — deny conservatively; a symlink must
  // never disable the write-lock.
  if (relLexical?.startsWith('sdlc/') && relReal !== relLexical) {
    deny(`"${relLexical}" resolves through a symlink to "${relReal ?? 'outside the project'}" — refusing to touch it.`);
    return;
  }

  const phase = readPhase(sdlcRoot);
  for (const rel of new Set([relLexical, relReal].filter(Boolean))) {
    if (rel.startsWith('sdlc/') && guard(rel, phase)) return;
  }
}

main().catch(() => process.exit(0)); // fail open
