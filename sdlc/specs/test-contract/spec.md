# Spec: test-contract

## Purpose
How the tests generated from a change's contract are kept honest: red for the row's own reason,
bounded to the text they claim to read, and pinned to the tokens the row requires.

## Requirements

### Requirement: Generated tests bound a text section by lines, not an end anchor
The system SHALL tell the contractor to cut a section of a text file by splitting it into lines
and stopping at the next heading or step, never with an end anchor that in multiline mode ends
at the first line, and to check that each red test fails for its own row's reason.
`sdlc-contractor.md` SHALL state it.

#### Scenario: a row asserts on one section of a markdown file
- WHEN the contractor writes the test for it
- THEN `sdlc-contractor.md` has it split lines to bound the section and read the failure message

### Requirement: Generated tests assert the row's literal tokens
The system SHALL tell the contractor to assert the literal tokens, order and polarity a row
requires rather than wide gap patterns between loose words, so prose that misses the row cannot
pass. `sdlc-contractor.md` SHALL state it.

#### Scenario: a row requires a finding to be an improvement, never a blocker
- WHEN the contractor writes the assertion
- THEN `sdlc-contractor.md` has it pin those words and their polarity, not any text containing both

### Requirement: A prose rule is pinned as an exact sentence
The system SHALL tell whoever writes a contract test that a row pinning a rule stated in prose (a
playbook, agent file, template or changelog) asserts the rule as one exact sentence — whitespace
collapsed, inside a non-empty anchor — and pins known contradicting wording absent as literal text,
never a regex over the rule's meaning. `sdlc-contractor.md` (who writes the tests) and
`contract-writing/SKILL.md` (how a contract is written) SHALL each state it, in the same sentence.

#### Scenario: a row pins "a touched line below the bar fails the round"
- WHEN the contractor writes the test
- THEN it asserts that sentence verbatim in its anchor, so "does not fail the round" turns it red

### Requirement: A never-happens guard is pinned by an allowlist
The system SHALL have `sdlc-contractor.md` and `contract-writing/SKILL.md` each state, in one
identical sentence, that a row pinning that something never happens asserts the allowlist of what
may happen, not a denylist of what must not. The SKILL's anti-pattern SHALL name the evaluator's
input instead of "diff + task log", as a full sentence.

#### Scenario: "the validator never opens an artifact"
- WHEN the row is written
- THEN it asserts the only fs calls allowed, so an unlisted call turns it red

### Requirement: A contract row covers every member and every input class
`payload/playbook/contract.md` step 1 SHALL require that a row pinning a character class, a range
or a closed set sweeps every member, never a sample, and that a formula or status mapping in a
Delta gets one row per input class, the fallback class and the rounding rule included.

#### Scenario: a mapping with a fallback
- WHEN a Delta maps statuses to a figure with a fallback for unknown statuses
- THEN contract.md tells the author to write a row for each status and one for the fallback

### Requirement: A contract attack that raised a blocker is re-run once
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