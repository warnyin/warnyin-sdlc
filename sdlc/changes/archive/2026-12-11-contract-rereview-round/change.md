---
id: contract-rereview-round
tier: standard
status: shipped
---
# Change: A contract whose attack raised blockers gets one re-review round before build
<!-- cap:100 · standard tier. Delta sections ARE the spec change — merged mechanically at ship, never re-narrated. -->

## Why (≤5 lines)
The learner on late-archive-guards (#19): its contract attack raised 6 blockers, they were fixed, and no second round
checked the fixes before build. `contract.md` step 4 says only "one round is usually enough, two max", and the
`contract` note keeps no trace of how many rounds ran or what they found. The rule was put in this repo's
`sdlc/harness.md` (c14f217), so only this repo follows it. Outcome: every installed project carries it.

## Assumptions
- Tier standard by `harness.md § Tier triage`: playbook doctrine changes (not vibe), no prune/guard/merge surface.
- The human's choices: run the full pipeline, and remove the line from `sdlc/harness.md` once contract.md carries
  it. After `npm run setup:dogfood`, this repo reads the rule from its installed `sdlc/.playbook/contract.md`.
- `journal.mjs note` stores any `k=v` as a string field (read for #19, `payload/hooks/journal.mjs` 90–97), so
  `round=` and `blockers=` need no hook change. No code reads them from a `contract` event: run `grep -rn "blockers"
  lib bin` returns nothing; of `grep -rnw "round" lib bin`, the only field read is `lib/observe.mjs:49` in
  `replacedPasses`, which returns at line 51 for any event that is not `verify`; other hits are comments or `Math.round`.
- `round` counts attack rounds run before build (1 or 2); `blockers` totals the blockers they raised, so a clean
  first round records `round=1 blockers=0`. An attack that verify reopens later (`verify.md` 52, 98) runs after the
  note is written and is not counted.
- Pin C5 (`tests/scoped-test-commands.test.mjs`) is the tail of step 5's note line; the line keeps that tail, so
  C5 stays as is.
- Out of scope: what happens when the second round still raises a blocker (step 4 already caps rounds at two; no
  escalation decided here); whether round 2 is a "repeated panel" in `sdlc-quality.md`'s sense; re-running step 3's
  red check on rows the round-2 fix adds. None is in the learner's proposal.

## Delta: test-contract

### ADDED Requirement: A contract attack that raised a blocker is re-run once
`payload/playbook/contract.md` step 4 SHALL state that when an attack round raised a blocker, the fixed contract
gets one more attack round by `sdlc-quality` before build, two rounds max; that a round raising no blocker sends the
contract on to step 5; and step 5's `contract` note SHALL carry `round=<n>`, the attack rounds run before build, and
`blockers=<n>`, the blockers they raised in total.

#### Scenario: the first attack raises blockers
- WHEN `sdlc-quality` raises a blocker and the contract is fixed
- THEN a second attack round runs before build, and the note says `round=2 blockers=<n>`

#### Scenario: the first attack is clean
- WHEN `sdlc-quality` raises no blocker
- THEN no second round runs, and the note says `round=1 blockers=0`

## Tasks
- [x] T1 contract.md step 4 re-review sentence; step 5 note line + field definition [tier:balanced]
- [x] T2 remove the rule from `sdlc/harness.md`; CHANGELOG Unreleased entry [tier:cheap]
