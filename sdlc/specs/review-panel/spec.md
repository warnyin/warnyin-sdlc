# Spec: review-panel

## Purpose
<!-- one or two lines; commands grep this header first (progressive disclosure) -->

## Requirements

### Requirement: A blocker names its defect class and every instance of it
The system SHALL require each review blocker to name the defect class it belongs to, the
search that enumerated that class over the whole tree, and every instance the search found —
not only the one a reviewer tripped on. The doctrine SHALL state this in `review.md` (where
tools without subagents run the panel) and in each of `sdlc-architect.md`, `sdlc-security.md`,
`sdlc-quality.md` and `sdlc-ops.md` (the Claude reviewers' output format).

#### Scenario: a reviewer reports a blocker
- WHEN a panel reviewer returns a blocker
- THEN its line carries the defect class, the sweep it ran over the whole tree, and every hit

#### Scenario: a blocker arrives without its sweep
- WHEN the main loop merges a blocker that names only one instance
- THEN `review.md` has the main loop run the sweep before the fix task is written

### Requirement: A fix task closes a class, proven by re-running its sweep
The system SHALL turn blockers into one fix task per defect class, carrying the sweep and its
hits, and SHALL treat that task as done only when the sweep re-run over the whole tree finds no
instance left, with that command and its result recorded on the task. The doctrine SHALL state
this in `review.md` (where the task is written) and in `build.md` (where it is ticked).

#### Scenario: two blockers share a class
- WHEN the panel returns two blockers of the same defect class
- THEN `review.md` writes one fix task for the class, not one per instance

#### Scenario: a class fix is ticked
- WHEN a builder ticks a fix task that carries a sweep
- THEN `build.md` requires the sweep re-run first and its command and result noted on the task

### Requirement: A repeated panel reviews the fix, not the change again
The system SHALL, when review runs again after a review that recorded blockers, brief every
reviewer with the previous blockers and the fix diff: a blocker may be raised only where a
previous blocker is not closed, the fix diff causes a defect, or the defect is a security,
data-loss or contract one wherever it is; any other finding is an improvement for the digest.
`review.md` SHALL state it.

#### Scenario: a repeated panel finds an old issue
- WHEN a reviewer in a repeated panel finds a non-security defect in code the fix diff did not touch
- THEN it is recorded as an improvement, and the panel can still record zero blockers

#### Scenario: a repeated panel finds a late security defect
- WHEN a reviewer in a repeated panel finds a security, data-loss or contract defect anywhere
- THEN it is a blocker

### Requirement: Every reviewer applies the repeated-panel scope itself
The system SHALL have each panel reviewer state that in a repeated panel — one briefed with previous
blockers and a fix diff — it raises a blocker only for a previous blocker not closed, a defect the
fix diff causes, or a security, data-loss or contract defect wherever it is, and reports anything
else as an improvement. `sdlc-architect.md`, `sdlc-security.md`, `sdlc-quality.md` and `sdlc-ops.md`
SHALL each state it, carrying `review.md`'s rule clause verbatim ("a blocker is raised only for …;
anything else is an improvement") behind one shared lead-in addressed to the reviewer.

#### Scenario: a reviewer in a repeated panel finds an old non-security issue
- WHEN it is in code the fix diff did not touch
- THEN the reviewer reports it as an improvement, from its own agent file

### Requirement: A repeated panel never narrows the security review
The system SHALL have `sdlc-security.md` state that a repeated panel never narrows what it checks.

#### Scenario: a late-found vulnerability in untouched code
- WHEN the security reviewer in a repeated panel finds it
- THEN it reports a blocker

### Requirement: Reviewers get the change's own diff and record
The system SHALL have `review.md` state five rules. Each reviewer is handed the change's own
diff, never a bare `git diff HEAD` while another change is uncommitted. Only review writes a
`review` note, its skip note included. A repeated panel's fix diff runs from the previous review note. A blocker
closed without a code change or a re-run, by the human's call, is closed in change.md with
its reason, and the note carries `closed=human`. A lens reviewer in a repeated panel gets the
same brief and the same blocker rule.

#### Scenario: two changes are uncommitted
- WHEN review runs for one of them
- THEN its panel sees only that change's files

#### Scenario: the human closes a blocker by committing another change first
- WHEN no code changes and no panel re-runs
- THEN the note is `review blockers=0 mode=solo closed=human`, with the reason in change.md, and
  `ship.md` has the digest name that blocker and its reason

### Requirement: Over-build that breaks a pin is a contract defect
The system SHALL have `sdlc-quality.md` state that a finding that is both over-build and a broken
behavior a contract row or Delta scenario pins is reported as a contract defect, not as over-build,
so "over-build findings are never blockers" still holds.

#### Scenario: a speculative branch changes a pinned output
- WHEN quality reviews it
- THEN it is a blocker as a contract defect, not an over-build improvement

### Requirement: Review names how the diffs are built
The system SHALL have `review.md` state five things. The change's diff comes from a scratch-index
snapshot taken after every other open change is committed; every path goes to the reviewers, and
a file that must not has to be untracked and matched by `.gitignore`. Every review note but the skip note carries the snapshot
as `base=<tree>`, and a repeated panel's fix diff runs from it, or is the whole diff once git
pruned it. A human's closing reason starts `closed=human:`. Lens reviewers get the effect rule.

#### Scenario: a new file was created after the last panel
- WHEN the repeated panel's fix diff is built
- THEN the untracked file appears in it, and the user's index is unchanged

### Requirement: A deferred class lists every hit
`payload/playbook/review.md` step 3 SHALL require that a defect class deferred to a later change is
recorded with its sweep's hits unfiltered — no name or variable filter — and that an instance found
later is recorded as a miss of that deferral.

#### Scenario: a deferral found incomplete
- WHEN a later review finds an instance the deferral did not list
- THEN it is recorded as a miss, not as new work

### Requirement: A repeated panel calls only the reviewers it needs
`payload/playbook/review.md` SHALL state that a repeated panel runs `sdlc-security`, every lens reviewer, and every other reviewer that raised a blocker last round or whose domain the fix diff touches, that it runs when unsure, and that a deep change's repeated panel runs all four. The sentence "the four core reviewers still run", the `mode=panel` words "the four and each lens" and the solo words "through those four lenses" SHALL be reworded to name the reviewers the step calls.

#### Scenario: the quality reviewer raised the only blocker
- WHEN review runs again on a standard change and the fix diff is a prose edit in one playbook file
- THEN `sdlc-security` and `sdlc-quality` run, and `sdlc-architect` and `sdlc-ops` are skipped

#### Scenario: unsure, or a deep change
- WHEN the main loop cannot tell whether a fix touches a reviewer's domain, or the change is deep
- THEN that reviewer runs, or all four run

### Requirement: A first standard panel is sized by its signals
`payload/playbook/review.md` SHALL state that a first panel on tier standard runs `sdlc-security` and `sdlc-quality`, adds `sdlc-architect` when change.md holds more than one `## Delta:` section or the diff changes more than 10 files, and adds `sdlc-ops` when the diff touches or may touch config, migrations or deploy files or the change has a `runbook.md`; tier deep runs all four.

#### Scenario: a one-capability standard change with 4 files
- WHEN the first panel runs
- THEN only `sdlc-security` and `sdlc-quality` run

#### Scenario: a deep change
- WHEN the first panel runs
- THEN all four core reviewers run

### Requirement: A review note says how many files the panel saw
`payload/playbook/review.md` SHALL write `files=<n>` in both step 4 review note command lines, and SHALL state that it is
the number of paths in the change's diff handed to the panel, and that when `git diff HEAD <tree>` is empty because the change's
code is already committed, the panel gets the diff of the change's own commits instead and `files` counts those.

#### Scenario: code already committed
- WHEN review runs on a change whose code was committed before the snapshot
- THEN the panel gets the change's commits' diff, and the note's `files` counts its paths, never 0 for that reason