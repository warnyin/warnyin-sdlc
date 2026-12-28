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

### Requirement: The flow works on GitHub and on GitLab
The system SHALL pick the tool by the host of `origin`: `gh` when it is signed in there, else `glab` when it
is, with a merge request in place of the pull request, else a reviewed local branch.

#### Scenario: a self-managed GitLab
- WHEN `origin` is on a company host where `glab` is signed in
- THEN the change ends in a merge request there, with one thread per finding

#### Scenario: no signed-in tool
- WHEN neither tool is signed in for that host
- THEN the plan says so and names the missing login, and nothing is pushed

### Requirement: Init offers the ponytail plugin and never requires it
The system SHALL have `/sdlc:init` ask, in Claude Code only, whether to install and enable the third-party
ponytail plugin, skipping the question when the project or local settings turn it off, when the project
takes it from another source, or when the project turns it on and this machine has it. Only the answer `yes`, trimmed and case-folded, SHALL write or install
anything, and no value already in the settings SHALL be replaced.

#### Scenario: the human accepts
- WHEN the answer is `yes`
- THEN the settings are merged, the plugin is installed for this project, and the human is told to restart

#### Scenario: the project enables it but this machine does not have it
- WHEN a teammate runs `/sdlc:init` in a clone whose settings turn ponytail on
- THEN they are asked whether to install it, instead of the question being skipped

#### Scenario: the install fails
- WHEN either install command fails
- THEN its error and both commands are shown, the human is told to restart only once the plugin is installed,
  and init continues

#### Scenario: the human declines or does not answer
- WHEN the answer is anything but `yes`
- THEN nothing is written or installed for ponytail and init continues

#### Scenario: the settings file cannot be parsed
- WHEN `.claude/settings.json` is not valid JSON
- THEN it is left untouched, the question is skipped, nothing is installed and the human is told
