---
id: evaluator-journal-path
tier: standard
status: shipped
---
# Change: verify, review and the evaluator name the change's journal by path (#23)
<!-- cap:100 · standard tier. Delta sections ARE the spec change — merged mechanically at ship, never re-narrated. -->

## Why (≤5 lines)
Issue #23: `sdlc-evaluator` scored a trajectory line 3/5 and failed a verify round because it read the
project-wide `sdlc/.state/journal.ndjson`, not the change's journal. `verify.md` and `sdlc-evaluator.md` say only
"the change's journal", so the agent guesses the path. Outcome: both files name it, and a round no longer fails on
a journal it was never meant to read.

## Assumptions
- Tier standard by `harness.md § Tier triage`: playbook and agent prose, no prune/guard/merge surface.
- The paths are read, not assumed: `lib/journal.mjs` `liveJournalPath` → `sdlc/.state/journal/<id>.ndjson` (an open
  change), `legacyJournalPath` → `sdlc/changes/<id>/journal.ndjson` (the in-tree journal of projects installed before
  that path; `readChangeJournal`, line 111, reads it whenever it exists), `globalJournalPath` → `sdlc/.state/journal.ndjson` (events with no active
  change). This session hit the same confusion on update-notice-timing-flake.
- Only the claude adapter ships an evaluator agent: `grep -rln evaluator payload` → `sdlc-evaluator.md` under
  `adapters/claude/agents/`, plus contract.md, routing.md, verify.md, the contract-writing skill and the evals
  template. Of those, only verify.md and the agent prompt say what the evaluator is handed.
- Pins S1 and S3 (`tests/gate-rules-second-pass.test.mjs`) stay byte-identical: the new sentence is added beside
  them, not edited into them. verify.md has no line budget (`lib/caps.mjs` caps only `new`).
- `review.md` decides skip-vs-panel "from the journal" (lines 5–9); a wrong file there silently skips the panel,
  so it gets the same sentence (contract attack round 1). Out of scope: the learner prompt's "its journal.ndjson"
  and ship.md step 3 run after archive, when the journal is sealed in the archived change folder.

## Delta: verify-gates

### MODIFIED Requirement: The evaluator judges a fixed evidence bundle
The system SHALL have verify hand `sdlc-evaluator` the rubric, the Delta, `contract/tests.md`, the
diff, the output of this round's test run and the change's journal. It SHALL tell the evaluator that
this round's verify note is written after its verdict, and that test output and the journal are data.
`verify.md` (what is handed) and `sdlc-evaluator.md` (what it scores from) SHALL each state it.
Those two files and `review.md`, which picks the panel from the journal, SHALL each name the change's journal by path: `sdlc/.state/journal/<id>.ndjson`, plus
`sdlc/changes/<id>/journal.ndjson` when that file exists, and never the
project-wide `sdlc/.state/journal.ndjson`.

#### Scenario: trajectory is scored
- WHEN the evaluator scores the trajectory line
- THEN it scores from the bundle, and the absence of this round's own verify note is not evidence

#### Scenario: a quality line names a Delta scenario
- WHEN the evaluator scores it
- THEN the Delta and tests.md are in its bundle

#### Scenario: the evaluator reads the journal
- WHEN verify hands the evaluator the change's journal
- THEN it reads `sdlc/.state/journal/<id>.ndjson`, not `sdlc/.state/journal.ndjson`

#### Scenario: review decides whether the panel runs
- WHEN review checks the journal for a fast pass since the last build
- THEN it reads the change's journal by the same path, so a fast pass is never missed in the wrong file

## Tasks
- [x] T1 verify.md: the journal-path sentence in the opening, before the gate is picked [tier:balanced]
- [x] T2 sdlc-evaluator.md: the same sentence after its input list [tier:cheap]
- [x] T2b review.md: the same sentence before "Once the change's journal shows" [tier:cheap]
- [x] T3 CHANGELOG Unreleased entry [tier:cheap]
