# Spec: pr-flow

## Purpose
How `/sdlc:new` takes one task from a request to a reviewed pull request.

## Requirements

### Requirement: Code starts only after the human's go
The system SHALL reply with the plan, the assumptions, the open questions and the risks, and SHALL wait for
the human's go before it writes code, pushes a branch or opens a pull request.

#### Scenario: a new task
- WHEN the human types `/sdlc:new Add rate limiting`
- THEN the first reply is a plan and no file, branch or PR exists yet

### Requirement: Tests and specs travel with the code
The system SHALL carry the test of a behavior change, and the edit of the capability's spec, in the same
pull request as the code.

#### Scenario: observable behavior changes
- WHEN a task changes what a capability does
- THEN its PR holds the code, a test that fails without it, and the edit to that capability's `spec.md`

### Requirement: Someone else reviews, for at most three rounds
The system SHALL have a new agent that did not write the code review each round, SHALL answer every
finding with a fix or a reason, and SHALL stop and ask the human when findings are open after round three.

#### Scenario: a finding is wrong
- WHEN a finding does not hold
- THEN the reply shows the case that proves it, and later rounds are told it was decided

### Requirement: The agent never merges
The system SHALL leave the merge to the human.

#### Scenario: a clean review
- WHEN a round returns no findings
- THEN the PR is reported and left open

### Requirement: Init offers the ponytail plugin and never requires it
The system SHALL have `/sdlc:init` ask, in Claude Code only, whether to enable the third-party ponytail
plugin, skipping the question when `.claude/settings.json` already names it. Only the answer `yes`, trimmed
and case-folded, SHALL write anything, and no value already in the settings SHALL be replaced.

#### Scenario: the human declines or does not answer
- WHEN the answer is anything but `yes`
- THEN nothing is written for ponytail and init continues

#### Scenario: the settings file cannot be parsed
- WHEN `.claude/settings.json` is not valid JSON
- THEN it is left untouched and the human is told
