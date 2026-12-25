#!/usr/bin/env node
// Opens and closes the constitution's write gate:
//   node sdlc/.hooks/gate.mjs open-steer   unlock constitution edits (TTL 30m)
//   node sdlc/.hooks/gate.mjs close        close it

import process from 'node:process';
import { resolveRoots, writePhase, clearPhase } from './_shared.mjs';

const { sdlcRoot } = resolveRoots(import.meta.url);
const [cmd] = process.argv.slice(2);

try {
  if (cmd === 'open-steer') {
    console.log(`steer gate open until ${writePhase(sdlcRoot, { phase: 'steer' }).expires}`);
  } else if (cmd === 'close') {
    clearPhase(sdlcRoot);
    console.log('gate closed');
  } else {
    console.error('usage: gate.mjs open-steer|close');
    process.exitCode = 2;
  }
} catch (err) {
  // Run by hand, not by the harness: a gate that did not move must not look as if it did.
  console.error(`gate unchanged: ${err.message}`);
  process.exitCode = 1;
}
