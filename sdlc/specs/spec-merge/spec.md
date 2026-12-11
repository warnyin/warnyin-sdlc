# Spec: spec-merge

## Purpose
What a delta merge is allowed to change about a living spec without saying so, and
what it must report before the change folder is out of reach.

## Requirements

### Requirement: A MODIFIED body never drops a promise silently
The system SHALL report every scenario that a MODIFIED requirement's replacement body
removes or rewrites relative to the requirement it replaces, before the merge is
written, and SHALL still perform the merge — the report is a warning, not a refusal.

#### Scenario: the scenario name is gone
- WHEN a MODIFIED body omits a scenario the living spec's requirement still carries
- THEN the dropped scenario is named, the merge lands, and the command exits successfully

#### Scenario: the name survives but the promise shrank
- WHEN a MODIFIED body keeps a scenario name but drops WHEN/THEN clauses the spec stated
- THEN each unmatched clause is quoted back, the merge lands, and the command exits successfully

#### Scenario: nothing was lost
- WHEN a MODIFIED body carries every scenario and clause of the requirement it replaces
- THEN nothing is reported, however the text was re-indented, re-ordered or re-cased

#### Scenario: seen before the folder is out of reach
- WHEN a change with such a MODIFIED is validated
- THEN the same report appears as a warning and validation still passes

### Requirement: archive writes only inside the project
The system SHALL, in `archive`, check every path it will write, move or copy into a tracked file —
each merged spec, each promoted rubric, the stamped change.md, `contract/evals.md`, the change's
`journal.ndjson`, the archive destination and the live journal — with the installer's containment
rule (no link, dangling or not, in any segment) before the first write, and SHALL refuse the whole
ship, naming the path and saying nothing was merged, when any of them fails it.

#### Scenario: a linked specs folder
- WHEN `sdlc/specs` is a symlink to a folder outside the project and a change is archived
- THEN archive exits non-zero naming `sdlc/specs`, and nothing outside or inside the project changed

#### Scenario: a dangling archive folder link
- WHEN `sdlc/changes/archive` is a link to a folder that does not exist
- THEN archive refuses before any spec is merged, creates nothing at the link's target, and the change folder stays where it was

### Requirement: A Delta capability is one plain name
The system SHALL accept a `## Delta: <capability>` only when the capability is one segment of
letters, digits, `.`, `_` or `-` starting with a letter or digit, and `validate` and `archive` SHALL
refuse any other before reading or writing a spec for it.

#### Scenario: a capability that climbs out of specs/
- WHEN a change declares `## Delta: ../../x`
- THEN validate reports it is not a capability name and archive writes nothing anywhere

### Requirement: The template placeholder is named as such
The system SHALL report a `## Delta: <…>` capability as the template placeholder to replace with
the capability's name, in `validate` and `archive`, and still refuse it.

#### Scenario: an unedited template
- WHEN a change still has `## Delta: <capability>`
- THEN validate says it is the template placeholder and names what to put there

### Requirement: archive warns when the review saw no code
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

### Requirement: archive warns when no contract preceded the build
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