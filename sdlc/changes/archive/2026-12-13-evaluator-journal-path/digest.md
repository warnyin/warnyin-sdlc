# Digest: evaluator-journal-path (standard, #23)

- Shipped: `verify.md`, `review.md` and `sdlc-evaluator.md` each name the change's journal by path:
  `sdlc/.state/journal/<id>.ndjson`, plus `sdlc/changes/<id>/journal.ndjson` when that file exists, and never the
  project-wide `sdlc/.state/journal.ndjson`. CHANGELOG Unreleased entry added.
- Spec merged: verify-gates, MODIFIED "The evaluator judges a fixed evidence bundle". It gains the path rule and two
  scenarios (the evaluator reads the journal; review decides whether the panel runs).
- Assumptions: the paths were read from `lib/journal.mjs`, and test row 4 pins them. Review.md was first scoped out,
  then added (see the contract line below).
- Contract: 8 rows, 2 attack rounds, 2 blockers raised in round 1, none in round 2 (`round=2 blockers=2` = total).
- Verify: the fast gate ran the full `npm test` once and passed on the first try (999 tests, 994 pass, 0 fail, 5 skipped).
  The final gate reused that run (`reused=yes`), so the full suite ran once, in the fast gate, and was not repeated.
- Review: no signal (standard tier, 7 files, no lenses), so it was skipped (`skipped=no-signal`). No panel saw the code.
- Self-produced: every verify note is `mode=solo`, so the agent ran and judged its own tests. The contract attack
  came from `sdlc-quality`.
- Learner proposal awaiting the human (not applied; it adds doctrine): when a change edits every file that names a
  concept, grep the concept (e.g. "journal") as well as the agent name, and pin each hit. Evidence: the first grep
  was on `evaluator`, and it missed review.md.
- Cost: not journaled per change. Freed / waiting: none.
