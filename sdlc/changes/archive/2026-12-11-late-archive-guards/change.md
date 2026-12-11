---
id: late-archive-guards
tier: standard
status: shipped
---
# Change: Late archives say when a review saw nothing, a contract came late, or a Delta went stale
<!-- cap:100 · standard tier. Delta sections ARE the spec change — merged mechanically at ship, never re-narrated. -->

## Why (≤5 lines)
Issue #19: six changes archived weeks after release. Four carried `review blockers=0 closed=human` on a snapshot whose
diff against HEAD was empty, so no panel saw code, yet the digest reads as reviewed. Two Deltas had drifted from main
and would have merged stale text into living specs. Two standard changes had no contract before build; a tests.md
written at ship hid that. Outcome: archive says (1) and (3) out loud, and ship's digest names all three.

## Assumptions
- Tier standard, by the human's choice: archive only gains warnings; merge semantics and refusals are unchanged.
- Human's choices: (1) a `files=<n>` field on review notes + an archive warning; (3) warn when no `contract` event
  precedes the first `build` event; (2) is ship.md prose only — archive cannot know "main" deterministically.
- `journal.mjs note` stores any `k=v` as a string field (read `payload/hooks/journal.mjs` lines 90–97), so
  `files=<n>` needs no hook change.
- Archive's existing `readChangeJournal` call sits AFTER the spec writes (`bin/cli.mjs` ~1062, read), so the guards
  read the journal again in phase 1, before the merge loop. `mergeByTime` orders by `ts` string, not file order, and
  puts a missing `ts` first (read `lib/journal.mjs` 94–106) — so order is judged by parsed `ts`, failing closed.
- A note with a key given twice is stored once (`journal.mjs note` assigns into one object); archive sees one value.
- `review.md`'s two note command lines gain `files=<n>`, so pins R5 (`digest-followups`) and S14
  (`gate-rules-second-pass`) are updated with them in this change.
- A review note without `files` predates this rule; it warns too (fail closed), with its own wording, because the
  issue's own case is exactly such a note.
- Tier needs no folding in archive: `validate --strict` already refuses any tier outside exactly `vibe|standard|deep`
  (`lib/validate.mjs` line 66; run: tier `x`, ` Vibe ` and a missing tier each refused with "tier must be one of").
- The contract warning applies only where validate requires a contract (tier not `vibe`, `lib/validate.mjs` line 121).
- The "Superseded at ship" line goes in `## Assumptions`, not in the Delta, so it never merges into a living spec.
- Existing ship.md/review.md pins (`autopilot.test.mjs` row 21, `anti-loop-rules`, `assumptions-are-claims`,
  `gate-moving-target`) must stay green. [UNVERIFIED] until contract reads each pinned sentence.

## Delta: spec-merge

### ADDED Requirement: archive warns when the review saw no code
`archive` SHALL, before writing anything, read the change's journal (legacy and live streams, merged by time, event
names trimmed and case-folded) and warn when its last `review` event with no `skipped` key has no `files` field
(saying the note does not say what the panel saw) or a `files` value that, as a trimmed string, is not `^[1-9][0-9]*$`
(saying no review panel saw its code); a JSON number is read as its decimal string, any other type warns. The warning
names the change, SHALL NOT refuse the ship, and is counted in `⚠ <n> late-archive warning(s) above — name each in the digest`.

#### Scenario: an empty-diff closure
- WHEN the last review note is `review blockers=0 mode=solo closed=human files=0`
- THEN archive prints a warning that no panel saw the change's code, merges, and exits 0

#### Scenario: a note from before the field
- WHEN the last review note carries no `files` field
- THEN archive warns that the note does not say what the panel saw, and still ships

#### Scenario: a real review
- WHEN the last review note carries `files=7`, even after an earlier `files=0` or a later `skipped=` note
- THEN archive prints no review warning

### ADDED Requirement: archive warns when no contract preceded the build
`archive` SHALL, before writing anything, warn for a change whose tier is not `vibe` unless a `contract` event has a parseable `ts` strictly earlier than every `build`
event's, a `build` without a parseable `ts` counting as earliest; a journal with no `contract` event warns, with or
without a `build`. The warning names the change, is counted with the review warning, and SHALL NOT refuse the ship.

#### Scenario: a contract written at ship
- WHEN the journal holds `build` then `contract` and contract/tests.md exists
- THEN archive warns that the contract came after the build, and ships

#### Scenario: a journal with no contract event
- WHEN the journal has no `contract` event at all
- THEN archive warns that no contract was recorded before the build, and ships

#### Scenario: contract first, or a vibe change
- WHEN `contract` precedes the first `build`, or the change is tier `vibe`
- THEN archive prints no contract warning

## Delta: review-panel

### ADDED Requirement: A review note says how many files the panel saw
`payload/playbook/review.md` SHALL write `files=<n>` in both step 4 review note command lines, and SHALL state that it is
the number of paths in the change's diff handed to the panel, and that when `git diff HEAD <tree>` is empty because the change's
code is already committed, the panel gets the diff of the change's own commits instead and `files` counts those.

#### Scenario: code already committed
- WHEN review runs on a change whose code was committed before the snapshot
- THEN the panel gets the change's commits' diff, and the note's `files` counts its paths, never 0 for that reason

## Delta: flow-journal

### ADDED Requirement: The digest says when no panel saw the code
`payload/playbook/ship.md` SHALL state that a review note with `files=0` or without `files`, `closed=human` included,
is not review evidence, and that the digest SHALL say no panel saw the change's code.

#### Scenario: an empty-diff human closure
- WHEN archive warns that the review saw no code
- THEN the digest says no panel reviewed the change's code, instead of naming it reviewed

### ADDED Requirement: A stale Delta is corrected before archive
`payload/playbook/ship.md` SHALL state that before archive each Delta is read against the living spec it merges into
and the current code, that a part a later change replaced or the owner removed is corrected in change.md with a line
`Superseded at ship (<YYYY-MM-DD>): <requirement> — <what changed and why>` under `## Assumptions`, and that the digest
names each such line.

#### Scenario: a behaviour replaced since release
- WHEN a Delta requirement describes behaviour a later shipped change replaced
- THEN the Delta is corrected, a dated `Superseded at ship` line records it, and the digest names it

### ADDED Requirement: A late contract is named, never hidden
`payload/playbook/ship.md` SHALL state that a change archive warns about for its contract is archived only with a digest
line naming the gap, and that a contract/tests.md written at ship starts with a line saying it was written at ship,
after the build.

#### Scenario: tests.md written at ship
- WHEN a change reaches ship without a contract and one is written then
- THEN tests.md's first line says it was written at ship after the build, and the digest names the gap

## Tasks
- [x] T1 archive: review `files` warning + contract-order warning in phase 1, counted in the summary (`bin/cli.mjs`) [tier:balanced]
- [x] T2 review.md: `files=<n>` on every non-skip note; committed code → diff of the change's commits [P] [tier:cheap]
- [x] T3 ship.md: no-panel digest line, stale-Delta check with `Superseded at ship`, late-contract digest + tests.md header [P] [tier:cheap]
- [x] T4 tests: archive warnings in `tests/archive-regressions.test.mjs`; prose pins as exact sentences [tier:balanced]
