---
id: init-ponytail-offer
tier: standard
status: verified
---
# Change: /sdlc:init offers the ponytail plugin, off unless the human says yes
<!-- cap:100 · standard tier. Delta sections ARE the spec change — merged mechanically at ship, never re-narrated. -->

## Why (≤5 lines)
A project that installs sdlc has no way to learn that ponytail works beside it, or that ponytail's rules
should stay out of the contract and review subagents. Requiring it would break installs that cannot take a
third-party plugin. Outcome: the init interview asks once, and a yes leaves a working, scoped setup.

## Assumptions
- Tier standard by `harness.md § Tier triage`: playbook prose, no prune/guard/merge surface. The human asked for this
  question in this session, so the third-party choice stays theirs and each user's yes is their own.
- `init` and `update` keep the three settings keys. Verified by running both on a temp project whose
  `.claude/settings.json` held them; contract row 4 pins it.
- The matcher scopes subagents only. Verified against ponytail 5.4.0's `hooks/ponytail-subagent.js`: `sdlc-builder` gets
  its rules, `sdlc-security` and `sdlc-contractor` get none. The main session still gets them, hence the constitution rule.
- [UNVERIFIED] a machine that never had ponytail installs it from the project settings alone. The playbook and
  README therefore give the two `/plugin` commands as well.
- The playbook carries the settings itself: README.md is not copied into a target project (`payload/` is what lands).
- The settings are merged at the yes, before the constitution is approved in step 5: the yes is its own consent, and a
  reworked constitution does not withdraw it.
- Out of scope: a question for projects already past `/sdlc:init` (CHANGELOG and README tell them), other tools'
  ponytail installs, and any CLI install command.

## Delta: minimal-build

### ADDED Requirement: Init offers the ponytail plugin and never requires it
The system SHALL have `/sdlc:init` ask, in Claude Code only, whether to enable the third-party ponytail plugin for
the project, skipping the question when `.claude/settings.json` already names the plugin. The answer SHALL be read trimmed and case-folded
against `yes` and `no`, and only `yes` SHALL write anything: the marketplace, the plugin and a subagent matcher limited to `sdlc-builder`, merged into the
existing settings without replacing a value already there, plus a constitution rule that keeps contract rows, tests and guards. `init.md` SHALL carry it,
and `README.md` SHALL show the same settings and rule.

#### Scenario: the human says yes
- WHEN the answer is `yes`
- THEN the settings are merged with every existing key kept, and the constitution gains the rule

#### Scenario: the human declines or does not answer
- WHEN the answer is anything but `yes`
- THEN nothing is written for ponytail and init continues

#### Scenario: the settings file cannot be parsed
- WHEN `.claude/settings.json` is not valid JSON
- THEN it is left untouched and the human is told

#### Scenario: the framework is refreshed later
- WHEN `update` runs on a project with those settings
- THEN the settings are still there

## Tasks
- [x] T1 init.md: step 2b [tier:balanced]
- [x] T2 README section and CHANGELOG Unreleased entry [tier:cheap]
