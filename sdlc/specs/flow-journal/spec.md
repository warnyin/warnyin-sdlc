# Spec: flow-journal

## Purpose
What the journal records about how a change was judged, so a reader can tell an
independent verdict from the author's own long after the session ended.

## Requirements

### Requirement: A verify or review record states how it was produced
The system SHALL record, on every verify and review outcome, whether the judgment
came from independent reviewers or from the main loop that did the work.

#### Scenario: independent reviewers ran
- WHEN a review panel or evaluator runs as separate agents
- THEN the recorded outcome is marked as independently produced

#### Scenario: reviewers unavailable
- WHEN the panel cannot run and the main loop judges its own work instead
- THEN the recorded outcome is marked as self-produced, and the run still proceeds

### Requirement: The digest names self-produced judgments
The system SHALL state in a change's digest when any verify or review outcome was
self-produced, so the reader weighs it accordingly.

#### Scenario: a change judged without a panel
- WHEN a shipped change carries at least one self-produced verify or review outcome
- THEN its digest says so explicitly rather than reporting only pass/fail

### Requirement: A session never modifies a version-controlled file on its own
The system SHALL append telemetry only to locations excluded from version control, so
that opening or running a session leaves the tracked working tree unchanged.

#### Scenario: a session records events against an open change
- WHEN a session appends telemetry while a change is open
- THEN no version-controlled file is modified

#### Scenario: two people work the same change on separate clones
- WHEN each of them appends telemetry against the same open change
- THEN neither one's appended events reach a version-controlled file, and merging their
  branches raises no conflict originating in telemetry

### Requirement: A shipped change carries its telemetry into the archive
The system SHALL place a change's complete recorded telemetry in the archived change
folder when the change ships.

#### Scenario: a change is archived
- WHEN a change ships
- THEN its archived folder holds every event recorded for that change, in recorded order

#### Scenario: a change carries telemetry from both the old and the current location
- WHEN telemetry exists for a change at the earlier in-tree location as well as the
  out-of-tree one
- THEN the archived folder holds both sets in recorded order, and no telemetry file is
  left behind at the in-tree location

### Requirement: Reporting reads an open change's telemetry from where it is written
The system SHALL count an open change's out-of-tree telemetry in what it reports about
that change.

#### Scenario: a report covers a change that has not shipped
- WHEN a report is produced for an open change
- THEN the events recorded out of tree for that change are counted, not reported as absent

### Requirement: observe reads closures, corrections and reruns
The system SHALL have observe count, per change, the review notes carrying `closed=human`, and
show them as `human-closed×N`. It SHALL count `correction` events and show them as `corrected×N`.
A verify note carrying `rerun=yes` SHALL replace the earlier pass of its gate and round only when
a `correction` for them sits between, and SHALL never replace a fail. An open change SHALL be
flagged when it has fewer non-empty `closed=human:` lines in change.md than `closed=human` notes.

#### Scenario: a pass journaled early, corrected, then re-run
- WHEN round 3 has a pass, a `correction`, and a `rerun=yes` pass
- THEN observe counts round 3 once and shows `corrected×1`

#### Scenario: a rerun after a fail, or with no correction
- WHEN round 3 failed, or no `correction` sits between the pass and the rerun
- THEN both notes count, and a failed round keeps first-pass false

#### Scenario: a human closes a blocker without writing why
- WHEN the journal has `review … closed=human` and change.md has no `closed=human:` reason
- THEN observe flags the change

### Requirement: The digest says when no panel saw the code
`payload/playbook/ship.md` SHALL state that a review note with `files=0` or without `files`, `closed=human` included,
is not review evidence, and that the digest SHALL say no panel saw the change's code.

#### Scenario: an empty-diff human closure
- WHEN archive warns that the review saw no code
- THEN the digest says no panel reviewed the change's code, instead of naming it reviewed

### Requirement: A stale Delta is corrected before archive
`payload/playbook/ship.md` SHALL state that before archive each Delta is read against the living spec it merges into
and the current code, that a part a later change replaced or the owner removed is corrected in change.md with a line
`Superseded at ship (<YYYY-MM-DD>): <requirement> — <what changed and why>` under `## Assumptions`, and that the digest
names each such line.

#### Scenario: a behaviour replaced since release
- WHEN a Delta requirement describes behaviour a later shipped change replaced
- THEN the Delta is corrected, a dated `Superseded at ship` line records it, and the digest names it

### Requirement: A late contract is named, never hidden
`payload/playbook/ship.md` SHALL state that a change archive warns about for its contract is archived only with a digest
line naming the gap, and that a contract/tests.md written at ship starts with a line saying it was written at ship,
after the build.

#### Scenario: tests.md written at ship
- WHEN a change reaches ship without a contract and one is written then
- THEN tests.md's first line says it was written at ship after the build, and the digest names the gap